import { eq, isNotNull, lt, and, sql } from "drizzle-orm";
import { lostAccess } from "../auth/tokens.ts";
import { users, webhookEvents } from "../db/schema.ts";
import type { HevyClient } from "../hevy/client.ts";
import { eraseUser, type EraseDeps } from "./erase.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
const KEEP_AFTER_DISCONNECT_MS = 7 * DAY_MS;
const KEEP_WORKOUT_IDS_MS = 30 * DAY_MS;

type UpkeepDeps = EraseDeps & { hevy: Pick<HevyClient, "getUserInfo"> };

/** Hevy doesn't tell us when someone disconnects, so we check, and delete their data a week later. */
export async function dailyUpkeep(deps: UpkeepDeps): Promise<void> {
  const { db, tokens, hevy } = deps;
  for (const { id } of await db.select({ id: users.id }).from(users)) {
    const byId = eq(users.id, id);
    try {
      const { username, isPro, weightUnit } = await hevy.getUserInfo(await tokens.getAccessToken(id));
      await db.update(users).set({ username, isPro, units: weightUnit, disconnectedAt: null }).where(byId);
    } catch (err) {
      if (lostAccess(err)) {
        await db.update(users).set({ disconnectedAt: sql`coalesce(${users.disconnectedAt}, now())` }).where(byId);
      }
    }
  }

  const gone = await db
    .select({ id: users.id })
    .from(users)
    .where(and(isNotNull(users.disconnectedAt), lt(users.disconnectedAt, new Date(Date.now() - KEEP_AFTER_DISCONNECT_MS))));
  for (const { id } of gone) await eraseUser(deps, id);

  await db.delete(webhookEvents).where(lt(webhookEvents.receivedAt, new Date(Date.now() - KEEP_WORKOUT_IDS_MS)));
}
