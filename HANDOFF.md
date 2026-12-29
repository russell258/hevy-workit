# Handoff from the claude.ai planning chat (20–25 Dec 2026)

Claude Code can't read the planning conversation, so this file carries its context.
**CLAUDE.md is the source of truth for what to build.** This file explains *why*, lists open questions, and tracks setup status.

## Where we are (updated 29 Dec 2026, session 2)
**Phase 0 is done: GO.** All checks (a)–(g) answered; results and exact API shapes are in CLAUDE.md under Phase 0. **Phase 1 code is done and deployed** at `https://hevy-workit-production.up.railway.app` (we stay on the Railway domain; no custom domain needed). **Phase 2 (OAuth) is done**: real login and two real token refreshes confirmed on localhost (29 Dec). **Phase 3 (webhook) code is done**: a locally signed event for a real workout went through the endpoint, queue and worker (29 Dec). Production login works, and a webhook sent by Hevy itself was received and stored (29 Dec), with no error recorded. **Phase 4 is in progress**: login page, exercise picker, challenge creation, time limit (days/hours/minutes), invite link + Web Share, accept + consent, stop-sharing, delivery-path decision, Path A slot and queue are done. **Phase 5 (completion for the slot) code is done**, tested with a fake Hevy; confirmed on the live app with a real workout, slot reuse and queue included (29 Dec). **Phase 6 was changed**: instead of pinned notes, a friend at 4/4 routines is asked to free one or go Pro, and the challenge waits. The dropped version is in a local git stash on the Mac. **Phase 7 (push + inbox, no email) code is done**; still to confirm with a real phone on the live app. **Phase 8a (privacy page, account deletion, disconnect check) and "Send to" (direct challenges to earlier friends) code is done.** Next: the owner checks the Hevy portal (name, permissions, privacy URL) and applies for review around 5 Jan; then Phase 8b (demo sender, onboarding, README, screenshots). The local and live apps have separate databases, so each makes its own slot routine; use `vibetrainer` on the live app only.

**Repo state**
- `src/`: the real app. `app.ts` (routes), `server.ts` (entry point), `config.ts` (env), `db/` (schema, client, migrate). `drizzle/` holds the generated migrations, `test/` the tests.
  - Phase 2: `crypto.ts` (token encryption), `hevy/oauth.ts`, `hevy/client.ts`, `auth/` (routes, signed-cookie sessions, `tokens.ts`). Always get a token with `tokens.getAccessToken(userId)`: it refreshes under a per-user lock and throws `ReconnectRequiredError` when the user must log in again.
  - Routes: `/auth/hevy/start`, `/auth/hevy/callback` (goes to `/`), `POST /auth/logout`, `/api/me`.
  - Phase 3: `hevy/webhook.ts` (signature check, store, enqueue), `queue.ts` (pg-boss; creates its own `pgboss` schema at startup), `hevy/processWorkoutEvent.ts` (worker). The worker fetches the workout, finishes the matching challenge and marks the event processed. Temporary failures retry up to 6 times; lost Hevy access is recorded and not retried.
  - Phase 4 so far: `challenges/metrics.ts` (which targets each exercise type allows, limits) and `challenges/format.ts` are shared with the web app. `challenges/catalog.ts` keeps Hevy's built-in exercises in memory for 24 h. `challenges/routes.ts` has `GET /api/exercises`, `GET/POST /api/challenges`. New challenges have status `pending` until someone accepts.
  - `challenges/invites.ts`: invite links (one per challenge, 14 days, first to accept takes it; the sender can renew an expired one), accept with consent, and `/api/sharing` for the recipient to change or stop sharing. **Any code that shows results to a sender must check `pairs.sharing_enabled` and `share_level`.** Login returns to the invite through `?next=/i/<token>` (only that path is allowed).
  - `delivery/deliver.ts`: `deliverNext(userId)` brings a user's Hevy account in line with their queue; it is safe to run again at any time, and only the `deliveries` queue worker calls it. **To move someone's queue on, change the challenge's status and call `enqueueDelivery(userId)`.** `sweep` runs every minute: marks overdue challenges `missed` and queues a delivery for anyone behind.
  - `delivery/slot.ts`: builds the routine and creates or updates the slot. A failed delivery sets `users.delivery_error` (`hevy` = can retry, `reconnect` = must log in, `full` = no free routine), which stops the sweep retrying it; the user's "Try again" or a new login clears it.
  - `matching/slot.ts`: finds the challenge that was in the slot when the workout started and finishes it. A `missed` challenge can still become completed if the workout started before the deadline. `matching/score.ts`: the scoring rules.
  - `challenges.result` keeps the recipient's real sets. `GET /api/challenges` strips them for the sender unless `share_level` is `detailed`.
  - `account/erase.ts`: deletes a user and every trace of them, including what friends could see. **Any new table or column with personal data must be covered there**; `test/account.test.ts` searches the whole database for leftovers. `account/upkeep.ts` runs daily at 03:00 UTC: finds people who disconnected in Hevy (deleted after 7 days) and drops workout ids after 30 days. **Keep `web/PrivacyPage.tsx` true when data handling changes.**
  - `challenges/friends.ts`: who can be sent a challenge directly (an earlier accepted challenge in either direction, and they still share with you; max 5 unanswered). The invite then has `for_user_id`, and only that person can accept it.
  - `notify/notify.ts`: `notify(db, challengeId, event)` writes to the inboxes; call it in the same transaction as the status change. `notify/push.ts`: `pushPending` sends whatever hasn't been pushed, after every delivery job and every minute. Push only accepts the known browser push services.
  - `web/public/`: service worker, manifest and icons. Any new public file must be added to the list in `src/web.ts`.
  - `web/`: the React app, built by Vite into `dist/web` and served by the same server (`src/web.ts`). Weights are stored in kg and shown in the user's units; distances are km/m only.
  - Not supported in challenges: the two stair-machine exercises (custom metric).
  - `npm run dev` (server + web build, both watching, on port 3000), `npm test`, `npm run typecheck`, `npm run build`, `npm start`.
  - Schema change: edit `src/db/schema.ts`, then `npm run db:generate -- --name <what>`. The server applies pending migrations at startup, locally and in production.
  - `railway.json`: builds, starts the server, health-checks `/health` (503 if Postgres is down).
  - Tests need no database: migrations run in PGlite (in-process Postgres).
- `spike/`: throwaway Phase 0 scripts (TypeScript, run with `tsx`). Not app code; Phase 1 starts the real app in `src/`. The spike can stay for reference.
  - `lib.ts`: loads `.env`, redacts secrets, stores tokens in `.secrets/`, `api()` helper.
  - `login.ts`: OAuth login on `http://localhost:3000/auth/hevy/callback` → `.secrets/tokens-<label>.json`.
  - `snapshot.ts`: read-only GETs → `fixtures/<label>/`.
  - `check-a.ts` (routine limit), `notes.ts` (pinned notes list/create/cleanup), `slot.ts` (b/c/d).
  - Run as `npm run spike:<name> -- <label> [args]`; set `$env:SPIKE_NO_OPEN='1'` to stop login opening a browser tab.
- `fixtures/free0/`: committed (test account). `fixtures/free4/` and the two phone screenshots are **gitignored** (the owner's real account) and stay on the original machine only.
- Git: `main`, first commits made 25 Dec; the owner pushes.

**Local setup on the Mac (Docker)**
1. Start Docker Desktop, then `docker compose up -d --wait` (Postgres 17 on `localhost:5433`, set up in `compose.yaml`).
2. `.env`: `DATABASE_URL=postgres://hevy:hevy@localhost:5433/hevy`.
3. `npm install`, `npm run dev`, then open `http://localhost:3000/health`.
4. `spike/login.ts` opens the browser with `explorer.exe`, so on the Mac set `SPIKE_NO_OPEN=1` and paste the printed URL.

**Setting up a machine without Docker**
1. Clone, then `npm install`.
2. Recreate `.env` from `.env.example`. ⚠️ The Hevy client secret currently lives only in `.env` on the first machine: copy it to a password manager first.
3. `.secrets/` (tokens) doesn't transfer: re-run `npm run spike:login -- <label>` if you need the spike. Tokens last 1 h anyway.
4. Postgres without Docker: use **Railway's Postgres** (the same one prod will use, or a second "dev" database in the project) or a free Neon database, and put its URL in `DATABASE_URL`.

**Phase 1 plan (done 29 Dec, on the Railway domain)**
1. Owner: buy the domain; create a Railway account; create the GitHub repo and push `main`.
2. ✅ (27 Dec) Claude: `src/` Hono server with `/health`, Drizzle + Postgres config, first migration (`users`, `oauth_tokens`), `npm run dev`/`build`/`start` scripts, Railway config.
3. Owner + Claude: Railway project from the GitHub repo + Postgres plugin; set `DATABASE_URL` on the app service to `${{Postgres.DATABASE_URL}}` (Railway sets `PORT`), plus `HEVY_CLIENT_ID`, `HEVY_CLIENT_SECRET`, `HEVY_REDIRECT_URI`, `APP_BASE_URL`, `SESSION_SECRET` and `ENCRYPTION_KEY`: from Phase 2 on the server won't start without them. Generate new secrets for prod; custom domain `app.<domain>` (CNAME at the registrar); check `https://app.<domain>/health`.
4. Then in the Hevy developer portal add the prod redirect `https://app.<domain>/auth/hevy/callback`. `/webhooks/hevy` now exists (Phase 3), so set the webhook URL once the deployed `/health` works.

**Decisions made this session**
- Path C (pinned notes) was dropped on 29 Dec; see CLAUDE.md.
- App name in the Hevy portal: avoid "Hevy" in the name (endorsement rule); check what was actually entered before the review submission.

## Why the design looks the way it does
- **Our own PWA, not a Hevy plugin.** Hevy has no plugin surface. Users connect via OAuth (disconnect in Hevy → "Apps and AI plugins"). Native apps were rejected because App Store review and TestFlight for judges won't fit before 16 Jan.
- **No Hevy push or messaging API exists.** That's why we built our own notifications. Telegram was rejected (not everyone has it). The channels are Web Push + an in-app inbox. Email was dropped on 29 Dec to avoid a domain and another account.
- **No "start a live/empty workout" API.** `POST /v1/workouts` only saves finished workouts. The routine slot is how we pre-fill a workout.
- **Free accounts are capped at 4 routines** (the API returns 403 `routine-limit-exceeded`), and there's no DELETE for routines. So:
  - **Path A:** one reusable "challenge slot" routine, updated with `PUT` for each challenge. Costs 1 slot.
  - **Path C** (pinned notes for users at 4/4) was dropped on 29 Dec: they are asked to free a routine or go Pro.
  - Chosen automatically per recipient; the user can override.
- **Logging workouts inside our app (option D) was rejected.** It rebuilds Hevy's logger (a non-goal) and judges may see it as competing with Hevy.
- **Scopes are chosen generously** (`read-workout`, `modify-routine`, `modify-exercise`, `read-profile`) so a scope change doesn't force a re-review and re-consent. Left out: `modify-workout` (unused, alarming to users) and body measurements (GDPR health data).
- **One active challenge per recipient, the rest queued.** The due date counts from activation, so queued challenges don't expire unseen.
- **Fuzzy "fallback" matching was dropped.** We match exactly on `routine_id`.
- **Positioning:** friends, couples and gym partners. Not coaches, because that overlaps Hevy Coach, Hevy's own paid product.
- **Competition angle:**
  - Likely main category: Best Utility. Or Funniest Idea if it leans playful; decide before polishing.
  - Two-sided invites grow connected accounts (the Community Choice prize).
  - The submission should note that the routine limit is the only friction, and that if challenge routines didn't count (like program routines), the flow would be one tap for everyone.
  - The demo sender account exists so a single judge can test the full loop alone.

## Open questions (answer before or while building)
Questions 1 and 2 haven't been answered by Hevy. Owner's decision (29 Dec): build as if both are yes; still worth asking before the review submission.

1. Hevy Discord: is a sender seeing a completion summary (with recipient consent + a stop-sharing option) fine under Developer Terms clause 5?
2. ~~Hevy Discord: pinned notes~~ (no longer used).
3. Phase 0 checks (a)–(g) in CLAUDE.md, especially:
   - (b) PUT keeps the routine id
   - (d) a workout started after a PUT carries the routine_id
   - (e) pinned notes show during an ad-hoc workout
   - (f) whether pinned notes replace or stack with existing ones

   If (b) or (d) fails → rethink Path A. If (e) fails → Path C becomes "I'm starting" only.

   **✅ Answered 25 Dec: all pass except (c) (zero-exercise routines are rejected, so we use the planned "✅ Done" idle title). Notes stack. Details in CLAUDE.md Phase 0.**
4. Main award category: Utility or Funniest Idea?

## Setup status (tick as you go)
- [x] Railway project + Postgres + service on `https://hevy-workit-production.up.railway.app` (29 Dec)
- [x] Hevy OAuth app created (25 Dec); client id/secret in local `.env`
  - [x] Redirect (local, accepted): `http://localhost:3000/auth/hevy/callback`
  - [x] Redirect (prod): `https://hevy-workit-production.up.railway.app/auth/hevy/callback`
  - [x] Webhook: `https://hevy-workit-production.up.railway.app/webhooks/hevy` (repeated failures make Hevy remove the URL, so check it after any outage)
  - Privacy: `https://hevy-workit-production.up.railway.app/privacy`
- [ ] In the Hevy portal, change the exercise permission to read-only before the review
- [ ] Test accounts: sender / free <4 routines / free at 4 routines / demo sender (4 of 10 pre-review slots)
  - [x] free at 4/4: `duckie258` (the user's real account), connected 25 Dec
  - [x] free <4: `vibetrainer` (test account; now has the `🎯 Challenges` folder + 1 slot routine), connected 25 Dec
- [ ] Discord questions asked (answers recorded in CLAUDE.md)
- [ ] `.env` filled in locally (never committed)

## Key dates
- Mid-week of 5 Jan: apply for Hevy review
- 15 Jan: submit (deadline 16 Jan 23:59 PST = 17 Jan 15:59 SGT)
- 19 Jan 23:59 PST: Community Choice connection count
- 20 Jan: winners announced