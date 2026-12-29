import { randomBytes } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { requireUser } from "../auth/requireUser.ts";
import type { Sessions } from "../auth/session.ts";
import type { Db } from "../db/client.ts";
import { challenges, invites, pairs, users } from "../db/schema.ts";
import type { Sharing } from "./metrics.ts";

const INVITE_DAYS = 14;

export const newInviteToken = () => ({
  token: randomBytes(16).toString("base64url"),
  expiresAt: new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000),
});

type InviteState = "open" | "own" | "accepted" | "taken" | "expired";

function inviteState(
  invite: { senderId: string; acceptedBy: string | null; acceptedAt: Date | null; expiresAt: Date },
  viewerId: string | null,
): InviteState {
  if (viewerId === invite.senderId) return "own";
  if (invite.acceptedAt) return viewerId && viewerId === invite.acceptedBy ? "accepted" : "taken";
  return invite.expiresAt.getTime() > Date.now() ? "open" : "expired";
}

function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const acceptSchema = z.object({
  sharing: z.enum(["summary", "detailed"]),
  keepSlots: z.boolean().default(false),
  timeZone: z.string().max(64).refine(isTimeZone).optional(),
});
const sharingSchema = z.object({ sharing: z.enum(["none", "summary", "detailed"]) });

type InviteDeps = { db: Db; sessions: Sessions; enqueueDelivery: (userId: string) => Promise<unknown> };

export function createInviteRoutes({ db, sessions, enqueueDelivery }: InviteDeps) {
  const app = new Hono();
  const auth = requireUser(db, sessions);
  const limit = bodyLimit({ maxSize: 1024 });

  const inviteFields = {
    id: invites.id,
    challengeId: invites.challengeId,
    senderId: challenges.senderId,
    acceptedBy: invites.acceptedBy,
    acceptedAt: invites.acceptedAt,
    expiresAt: invites.expiresAt,
  };

  // Anyone holding the link can see an open challenge before logging in.
  app.get("/api/invites/:token", async (c) => {
    const [row] = await db
      .select({
        ...inviteFields,
        sender: users.username,
        units: users.units,
        challenge: {
          title: challenges.title,
          message: challenges.message,
          spec: challenges.spec,
          dueInMinutes: challenges.dueInMinutes,
        },
      })
      .from(invites)
      .innerJoin(challenges, eq(challenges.id, invites.challengeId))
      .innerJoin(users, eq(users.id, challenges.senderId))
      .where(eq(invites.token, c.req.param("token")));
    c.header("Cache-Control", "no-store");
    if (!row) return c.json({ error: "This invite link doesn't work" }, 404);
    const state = inviteState(row, await sessions.userId(c));
    if (state === "taken" || state === "expired") return c.json({ state });
    return c.json({ state, sender: row.sender, units: row.units, challenge: row.challenge });
  });

  app.post("/api/invites/:token/accept", auth, limit, async (c) => {
    const parsed = acceptSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: "Choose what to share" }, 400);
    const me = c.var.user.id;

    const state = await db.transaction(async (tx) => {
      const [invite] = await tx
        .select(inviteFields)
        .from(invites)
        .innerJoin(challenges, eq(challenges.id, invites.challengeId))
        .where(eq(invites.token, c.req.param("token")))
        .for("update", { of: invites });
      if (!invite) return null;
      const current = inviteState(invite, me);
      if (current !== "open") return current;

      const consent = { shareLevel: parsed.data.sharing, sharingEnabled: true, consentedAt: new Date() };
      const [pair] = await tx
        .insert(pairs)
        .values({ senderId: invite.senderId, recipientId: me, ...consent })
        .onConflictDoUpdate({ target: [pairs.senderId, pairs.recipientId], set: consent })
        .returning({ id: pairs.id });
      await tx.update(invites).set({ acceptedBy: me, acceptedAt: new Date() }).where(eq(invites.id, invite.id));
      await tx
        .update(challenges)
        .set({ pairId: pair!.id, recipientId: me, status: "queued" })
        .where(eq(challenges.id, invite.challengeId));
      const { keepSlots, timeZone } = parsed.data;
      await tx
        .update(users)
        .set({ deliveryMode: keepSlots ? "no_slot" : "auto", ...(timeZone && { timeZone }) })
        .where(eq(users.id, me));
      return "accepted" as const;
    });

    if (state === "accepted") {
      await enqueueDelivery(me);
      return c.json({ state });
    }
    if (state === null) return c.json({ error: "This invite link doesn't work" }, 404);
    const errors = {
      own: "You can't accept your own challenge",
      taken: "Someone else has already accepted this challenge",
      expired: "This invite has expired. Ask for a new link.",
    };
    return c.json({ error: errors[state as keyof typeof errors] }, 409);
  });

  app.get("/api/sharing", auth, async (c) => {
    const rows = await db
      .select({
        pairId: pairs.id,
        sender: users.username,
        sharing: sql<Sharing>`case when ${pairs.sharingEnabled} then ${pairs.shareLevel}::text else 'none' end`,
      })
      .from(pairs)
      .innerJoin(users, eq(users.id, pairs.senderId))
      .where(eq(pairs.recipientId, c.var.user.id))
      .orderBy(users.username);
    return c.json({ sharing: rows });
  });

  app.post("/api/sharing/:pairId{[0-9a-f-]{36}}", auth, limit, async (c) => {
    const parsed = sharingSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: "Choose what to share" }, 400);
    const { sharing } = parsed.data;
    const change =
      sharing === "none"
        ? { sharingEnabled: false }
        : { sharingEnabled: true, shareLevel: sharing, consentedAt: new Date() };
    const updated = await db
      .update(pairs)
      .set(change)
      .where(and(eq(pairs.id, c.req.param("pairId")), eq(pairs.recipientId, c.var.user.id)))
      .returning({ id: pairs.id });
    return updated.length ? c.json({ sharing }) : c.json({ error: "Not found" }, 404);
  });

  return app;
}
