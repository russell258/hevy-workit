import { eq, lt, ne } from "drizzle-orm";
import { lostAccess } from "../auth/tokens.ts";
import { HOUSE_HEVY_ID } from "../challenges/starter.ts";
import { users, webhookEvents } from "../db/schema.ts";
import type { HevyClient } from "../hevy/client.ts";
import { eraseUser, type EraseDeps } from "./erase.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Under a day, so the next daily check counts as the second one, but a retry of the same check does not. */
const SECOND_CHECK_AFTER_MS = DAY_MS / 2;
const KEEP_WORKOUT_IDS_MS = 30 * DAY_MS;

type UpkeepDeps = EraseDeps & { hevy: Pick<HevyClient, "getUserInfo"> };

/**
 * Hevy doesn't tell us when someone disconnects, so we check. Their data is deleted when a second
 * daily check is refused too, so that one wrong answer from Hevy can't delete anyone.
 */
export async function dailyUpkeep(deps: UpkeepDeps): Promise<void> {
  const { db, tokens, hevy } = deps;
  const gone: string[] = [];
  for (const { id, disconnectedAt } of await db.select().from(users).where(ne(users.hevyUserId, HOUSE_HEVY_ID))) {
    const byId = eq(users.id, id);
    try {
      const { username, isPro, weightUnit } = await hevy.getUserInfo(await tokens.getAccessToken(id));
      await db.update(users).set({ username, isPro, units: weightUnit, disconnectedAt: null }).where(byId);
    } catch (err) {
      if (!lostAccess(err)) continue;
      if (!disconnectedAt) await db.update(users).set({ disconnectedAt: new Date() }).where(byId);
      else if (Date.now() - disconnectedAt.getTime() > SECOND_CHECK_AFTER_MS) gone.push(id);
    }
  }

  for (const id of gone) await eraseUser(deps, id);

  await db.delete(webhookEvents).where(lt(webhookEvents.receivedAt, new Date(Date.now() - KEEP_WORKOUT_IDS_MS)));
}
