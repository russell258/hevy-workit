import type { Context } from "hono";
import { deleteCookie, getSignedCookie, setSignedCookie } from "hono/cookie";

const SESSION_COOKIE = "session";
const STATE_COOKIE = "oauth_state";
const SESSION_SECONDS = 30 * 24 * 60 * 60;
const STATE_SECONDS = 10 * 60;

export type Sessions = ReturnType<typeof createSessions>;

export function createSessions(secret: string, secure: boolean) {
  if (secret.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters");
  const base = { httpOnly: true, secure, sameSite: "Lax", path: "/" } as const;

  // The expiry is inside the signed value because a browser's Max-Age can't be trusted.
  // The cookie name is too, so one signed cookie can't be replayed as the other.
  const write = (c: Context, name: string, value: string, maxAge: number) =>
    setSignedCookie(c, name, `${name}|${value}|${Date.now() + maxAge * 1000}`, secret, { ...base, maxAge });

  async function read(c: Context, name: string): Promise<string | null> {
    const raw = await getSignedCookie(c, secret, name);
    if (!raw) return null;
    const [label, value, expires] = raw.split("|");
    return label === name && value && Number(expires) > Date.now() ? value : null;
  }

  return {
    start: (c: Context, userId: string) => write(c, SESSION_COOKIE, userId, SESSION_SECONDS),
    userId: (c: Context) => read(c, SESSION_COOKIE),
    end: (c: Context) => void deleteCookie(c, SESSION_COOKIE, base),
    setState: (c: Context, state: string, next: string) => write(c, STATE_COOKIE, `${state}~${next}`, STATE_SECONDS),
    async takeState(c: Context): Promise<{ state: string; next: string } | null> {
      const value = await read(c, STATE_COOKIE);
      deleteCookie(c, STATE_COOKIE, base);
      if (!value) return null;
      const [state = "", next = "/"] = value.split("~");
      return { state, next };
    },
  };
}
