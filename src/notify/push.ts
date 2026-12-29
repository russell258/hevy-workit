import { and, eq, gt, inArray, isNull } from "drizzle-orm";
import webPush, { type PushKeys } from "./webPush.ts";
import type { Cipher } from "../crypto.ts";
import type { Db } from "../db/client.ts";
import { appSettings, notifications, pushSubscriptions } from "../db/schema.ts";

const KEYS = "vapid_keys";
const HOUR_MS = 60 * 60 * 1000;

/** The app makes its own push keys on first start, so there is nothing to configure. */
export async function loadPushKeys(db: Db, cipher: Cipher): Promise<PushKeys> {
  await db
    .insert(appSettings)
    .values({ key: KEYS, value: cipher.encrypt(JSON.stringify(webPush.generateKeys())) })
    .onConflictDoNothing();
  const [row] = await db.select().from(appSettings).where(eq(appSettings.key, KEYS));
  return JSON.parse(cipher.decrypt(row!.value));
}

// We send requests to these addresses, so only real browser push services are accepted.
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^jmt17\.google\.com$/,
  /\.push\.services\.mozilla\.com$/,
  /\.push\.apple\.com$/,
  /\.notify\.windows\.com$/,
];

export function isPushEndpoint(value: string): boolean {
  if (!URL.canParse(value)) return false;
  const { protocol, hostname, port, username } = new URL(value);
  return protocol === "https:" && !port && !username && PUSH_HOSTS.some((host) => host.test(hostname));
}

export type SendPush = typeof webPush.send;

/** Sends every notification not pushed yet. Each is tried once: the inbox has it anyway. */
export async function pushPending(db: Db, keys: PushKeys, subject: string, send: SendPush = webPush.send): Promise<void> {
  const pending = await db
    .update(notifications)
    .set({ pushedAt: new Date() })
    .where(and(isNull(notifications.pushedAt), gt(notifications.createdAt, new Date(Date.now() - HOUR_MS))))
    .returning();
  if (!pending.length) return;
  const devices = await db
    .select()
    .from(pushSubscriptions)
    .where(inArray(pushSubscriptions.userId, [...new Set(pending.map((n) => n.userId))]));

  await Promise.all(
    pending.flatMap((n) =>
      devices
        .filter((d) => d.userId === n.userId)
        .map(async (device) => {
          const status = await send(device, JSON.stringify({ title: n.title, body: n.body, tag: n.id }), keys, subject);
          if (status === 404 || status === 410) {
            await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, device.id));
          } else if (status >= 300) {
            console.error("Push failed with status", status, "from", new URL(device.endpoint).hostname);
          }
        }),
    ),
  );
}
