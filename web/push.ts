import { api } from "./api.ts";

export type PushState = "on" | "off" | "blocked" | "needs_install" | "unsupported";

const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isInstalled = () => matchMedia("(display-mode: standalone)").matches;

const bytes = (base64url: string) =>
  Uint8Array.from(atob(base64url.replaceAll("-", "+").replaceAll("_", "/")), (ch) => ch.charCodeAt(0));

const subscription = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();

export async function pushState(): Promise<PushState> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return isIos() && !isInstalled() ? "needs_install" : "unsupported";
  }
  if (Notification.permission === "denied") return "blocked";
  return Notification.permission === "granted" && (await subscription()) ? "on" : "off";
}

/** Must be called from a tap: browsers only show the permission question then. */
export async function turnOnPush(): Promise<PushState> {
  if ((await Notification.requestPermission()) !== "granted") return pushState();
  await navigator.serviceWorker.register("/sw.js");
  const { pushManager } = await navigator.serviceWorker.ready;
  const { publicKey } = await api.pushKey();
  const created = await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(publicKey) });
  try {
    await api.subscribe(created.toJSON());
  } catch (err) {
    await created.unsubscribe();
    throw err;
  }
  return "on";
}

export async function turnOffPush(): Promise<PushState> {
  const current = "serviceWorker" in navigator ? await subscription() : null;
  if (current) {
    await api.unsubscribe(current.endpoint);
    await current.unsubscribe();
  }
  return "off";
}
