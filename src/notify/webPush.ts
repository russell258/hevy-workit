import { WebPushError, generateVAPIDKeys, sendNotification } from "web-push";

export type PushKeys = { publicKey: string; privateKey: string };
type Device = { endpoint: string; p256dh: string; auth: string };

/** Returns the push service's HTTP status, or 599 if it couldn't be reached. */
async function send(device: Device, payload: string, keys: PushKeys, subject: string): Promise<number> {
  try {
    await sendNotification(
      { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
      payload,
      { vapidDetails: { subject, ...keys }, TTL: 24 * 60 * 60, timeout: 10_000 },
    );
    return 201;
  } catch (err) {
    return err instanceof WebPushError ? err.statusCode : 599;
  }
}

export default { send, generateKeys: generateVAPIDKeys };
