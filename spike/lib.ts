// Shared helpers for the Phase 0 spike. Throwaway code: not the real app.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export const ROOT = join(import.meta.dirname, "..");
process.loadEnvFile(join(ROOT, ".env"));

export const API_BASE = "https://api.hevyapp.com";
export const AUTHORIZE_URL = "https://hevy.com/oauth/authorize";
export const TOKEN_URL = "https://hevy.com/api/token";

export function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name} in .env`);
  return value;
}

/** Account label from the first CLI arg, e.g. `npm run spike:login -- free4`. */
export function labelArg(): string {
  const label = process.argv[2] ?? "main";
  if (!/^[a-z0-9-]+$/i.test(label)) throw new Error("Label must be letters, digits or dashes");
  return label;
}

// ---- Redaction: nothing secret ever reaches fixtures/ or the console ----
const SENSITIVE_KEY = /token|secret|password|authorization/i;

export function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) =>
        SENSITIVE_KEY.test(k)
          ? [k, typeof v === "string" ? `<redacted ${v.length} chars>` : "<redacted>"]
          : [k, redact(v)],
      ),
    );
  }
  return value;
}

function writeJson(path: string, data: unknown) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(data, null, 2) + "\n");
}

export function saveFixture(label: string, name: string, data: unknown): string {
  const path = join(ROOT, "fixtures", label, `${name}.json`);
  writeJson(path, redact(data));
  return path;
}

// ---- Token storage (.secrets/ is gitignored) ----
type StoredToken = { access_token: string; obtained_at: string; expires_in?: number; [k: string]: unknown };

const tokenPath = (label: string) => join(ROOT, ".secrets", `tokens-${label}.json`);

export function saveToken(label: string, token: StoredToken) {
  writeJson(tokenPath(label), token);
}

export function loadToken(label: string): StoredToken {
  const path = tokenPath(label);
  if (!existsSync(path)) throw new Error(`No token for "${label}". Run: npm run spike:login -- ${label}`);
  const token = JSON.parse(readFileSync(path, "utf8")) as StoredToken;
  const ageSeconds = (Date.now() - Date.parse(token.obtained_at)) / 1000;
  const ttl = typeof token.expires_in === "number" ? token.expires_in : 3600;
  if (ageSeconds > ttl - 60) throw new Error(`Token for "${label}" has expired. Run: npm run spike:login -- ${label}`);
  return token;
}

// ---- API calls ----
export type ApiResult = { status: number; body: unknown };

export async function api(label: string, method: string, path: string, body?: unknown): Promise<ApiResult> {
  const { access_token } = loadToken(label);
  const res = await fetch(API_BASE + path, {
    method,
    headers: {
      Authorization: `Bearer ${access_token}`,
      Accept: "application/json",
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let parsed: unknown = text;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    // keep raw text
  }
  return { status: res.status, body: parsed };
}
