// Phase 0 step 1: OAuth login for one Hevy account.
// Usage: npm run spike:login -- <label>      (label e.g. free4, main)
// Opens the Hevy consent page, catches the redirect on localhost, exchanges the
// code for tokens, stores them in .secrets/ and a redacted copy in fixtures/.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { AUTHORIZE_URL, TOKEN_URL, env, labelArg, redact, saveFixture, saveToken } from "./lib.ts";

const label = labelArg();
const clientId = env("HEVY_CLIENT_ID");
const clientSecret = env("HEVY_CLIENT_SECRET");
const redirectUri = env("HEVY_REDIRECT_URI");
const redirect = new URL(redirectUri);
const state = randomBytes(16).toString("hex");

const authUrl = new URL(AUTHORIZE_URL);
authUrl.searchParams.set("client_id", clientId);
authUrl.searchParams.set("redirect_uri", redirectUri);
authUrl.searchParams.set("response_type", "code");
authUrl.searchParams.set("state", state);
if (process.env.SPIKE_SCOPES) authUrl.searchParams.set("scope", process.env.SPIKE_SCOPES);

function finish(code: number) {
  setTimeout(() => process.exit(code), 300); // let the browser response flush
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", redirect.origin);
  if (url.pathname !== redirect.pathname) {
    res.writeHead(404).end();
    return;
  }
  const reply = (status: number, msg: string) =>
    res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" }).end(msg);

  try {
    const params = Object.fromEntries(url.searchParams);
    if (params.state !== state) {
      reply(400, "State mismatch. Close this tab and run the login again.");
      throw new Error("State mismatch: aborting");
    }
    const { code, ...rest } = params;
    saveFixture(label, "oauth-callback-params", { ...rest, code: code ? `<redacted ${code.length} chars>` : null });
    if (!code) {
      reply(400, "No authorization code received. See the terminal.");
      throw new Error(`No code in callback: ${JSON.stringify(rest)}`);
    }

    const tokenRes = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        client_id: clientId,
        client_secret: clientSecret,
      }),
    });
    const text = await tokenRes.text();
    let body: any = text;
    try {
      body = JSON.parse(text);
    } catch {
      // keep raw text
    }
    saveFixture(label, "oauth-token-response", { status: tokenRes.status, body });

    if (!tokenRes.ok || typeof body?.access_token !== "string") {
      reply(500, `Token exchange failed (HTTP ${tokenRes.status}). See the terminal.`);
      throw new Error(`Token exchange failed: HTTP ${tokenRes.status} ${JSON.stringify(redact(body))}`);
    }

    saveToken(label, { ...body, obtained_at: new Date().toISOString() });
    reply(200, `Connected as ${body.username ?? "(unknown)"}. You can close this tab.`);
    console.log(`\n✔ Connected "${label}" as ${body.username} (user_id ${body.user_id})`);
    console.log(`  Token response fields: ${Object.keys(body).join(", ")}`);
    console.log(`  Next: npm run spike:snapshot -- ${label}`);
    finish(0);
  } catch (err) {
    console.error(`\n✘ ${(err as Error).message}`);
    finish(1);
  }
});

server.listen(Number(redirect.port || 80), "127.0.0.1", () => {
  console.log(`Waiting for Hevy to redirect to ${redirectUri} (label "${label}")`);
  console.log(`\nIf the browser doesn't open, or you need a different Hevy account,`);
  console.log(`paste this into a private/incognito window:\n\n${authUrl}\n`);
  if (!process.env.SPIKE_NO_OPEN) {
    spawn("explorer.exe", [authUrl.toString()], { detached: true, stdio: "ignore" }).unref();
  }
});

setTimeout(() => {
  console.error("\n✘ Timed out after 5 minutes with no redirect.");
  process.exit(1);
}, 5 * 60 * 1000).unref();
