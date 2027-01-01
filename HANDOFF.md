# Handoff from the claude.ai planning chat (20–25 Dec 2026)

Claude Code can't read the planning conversation, so this file carries its context.
**CLAUDE.md is the source of truth for what to build.** This file explains *why*, lists open questions, and tracks setup status.

## START HERE: next steps (updated 2 Jan 2027, end of session 3)
The app is live at `https://hevy-workit-production.up.railway.app` and Phases 1–8 are built. Everything up to `91f0c1c` is committed and pushed. **No code is left to write before the entry**, unless the live tests find something. What remains is the owner's to-do below.

**Confirmed by the owner on the live app:** login, webhook, challenge loads into Hevy, slot reuse, queue, scoring, and the free-routine prompt ("Check again", 30 Dec).
**Not confirmed on the live app yet:** push on a real phone (on iPhone also: does Hevy login return to the installed app?), "Send to", account deletion (use `vibetrainer`, do it last).

**What was done, and what's left:**
1. **Before the review application (around 5 Jan): bring privacy in line with the Developer Terms** (read 30 Dec, clauses 7–9).
   - ✅ Done 30 Dec, live: `/privacy` has the lawful bases, rights, 16+ limit, the exercise-permission note and the owner's email as contact (owner's choice). 16+ is also shown before login.
   - ✅ Done 30 Dec: after a disconnect, data is deleted at the second refused daily check (owner's choice), not after 7 days.
   - Requests for a copy of someone's data are answered by hand; there is no export button.
2. ✅ Done 30 Dec: the two small invite-page fixes. The sender's view names the logged-in account and offers "Log out"; the accept page says so when the routine check fails.
3. **Phase 8b, done.**
   - ✅ Demo sender and starter challenge (30 Dec, tested locally by the owner): `challenges/starter.ts`. A `users` row with `hevy_user_id = 'house'`, made on first use. Sent at login to anyone without any challenge history.
   - ✅ First-time guide (31 Dec): dims the page except the next thing to tap, from accepting the starter to sending a first challenge. `web/Spotlight.tsx` draws it, `web/tour.ts` remembers progress per account and device, and the steps are in `Home`, `InvitePage` and `NewChallengePage`. Elements are found by `data-tour`; keep those when changing the pages. Nobody who has already made a challenge sees it.
   - ✅ "How it works" on the invite page for people who aren't logged in (31 Dec).
   - To test on the live app: open an invite link from inside WhatsApp, Telegram and Instagram. Their built-in browsers may ask for the Hevy login again and usually can't do push. If that's a problem, add an "Open in your browser" hint.
   - ✅ `README.md` with testing steps for judges (31 Dec). Follow it once on the live app with a fresh account before submitting.
   - ✅ Screenshots for the entry (1 Jan, chosen by the owner): `screenshots/invite.png`, `create.png`, `result.png`. Real screens with sample data.
   - ✅ The accept page lists everything the sender sees, including username and progress (2 Jan). Keep it in step with `HEVY_REVIEW.md`.
   - ✅ History and delete (2 Jan, not live yet): finished challenges move to a collapsed "History" on the home page, results and missed ones after a day (`web/history.ts`). The sender can delete a challenge until someone accepts it. Finished ones can't be deleted, because the record is shared with the friend.
   - Not built, optional: cancel a challenge after it was accepted, resend, hide one from your own history.
4. **Promotion** (2 Jan): `promo/` has an 86 s film (landscape, two phones), a 33 s vertical meme, a 15 s vertical trailer, cover images and post drafts (`POSTS.md`). It's a separate Remotion project, not part of the app. **Don't post publicly before Hevy approves the app**: only 10 accounts can connect until then, and judges count.
5. **Phase 9.** Full run with fresh accounts, then the owner submits. Entries are judged as submitted, so later features don't count.

**Owner's to-do**
- [x] Hevy portal checked by the owner (30 Dec): there is **no privacy URL field**, and **permissions can't be changed** without making a new app. Decision: keep the app and its `modify-exercise` permission. Say in the review application that we only read the exercise list, that the write part was for a feature we dropped, and give the privacy link there. Add a line to `/privacy` too, because the consent screen says we can change exercises and pinned notes.
- [ ] Apply for review around 5 Jan, as early as possible because promotion waits for it. The text is in `HEVY_REVIEW.md`; one `[CHECK]` is left (Railway → Postgres → Backups: is a schedule on, and how long are copies kept?). State plainly that a sender sees a friend's results, what consent the friend gives, and how they stop it: clause 5 needs Hevy's approval for this. The owner chose not to ask on Discord (30 Dec), so the review is where it gets decided.
- [ ] Live tests listed above, on a real phone.
- [ ] After approval: post the trailer (`promo/POSTS.md`). Submit the entry by 15 Jan either way.
- [ ] Remove `vibetrainer` before 19 Jan 23:59 PST: duplicate accounts must not count towards Community Choice.

**Competition facts (from hevyapp.com/labs and /labs/rules, 30 Dec)**
- One main category per entry. **Owner's choice: Best Utility** (€1,000, runner-up €500), judged on reliability, quick setup, real time saved, and whether people would miss it.
- **Staff Favorite (€2,500) and Community Choice (€1,500) are automatic** for every finished entry. Staff Favorite: craft, ambition, clear fit with Hevy, finished enough to use daily. Community Choice: most connected Hevy accounts, counted 19 Jan 23:59 PST; without Hevy's approval we're capped at 10.
- Needs: working link, testing steps, repo, 3 screenshots; judges use their own Hevy accounts. Form: `https://form.typeform.com/to/CEbSAyiA`. Hevy Pro isn't needed to have an app during the competition, but the terms require it otherwise.

**Working tips from this session**
- The owner's `npm run dev` watches this folder and applies migrations to the local database on every change. Build and test in a scratch copy (`git archive HEAD`), then copy the finished work in.
- `drizzle-kit generate` fails without a terminal if one change both adds and drops columns on a table: generate twice (add, then drop).
- Reading `.env*` and using `curl` are blocked. Let the app load its own env, and use Node's `fetch`.
- The docs sites need a real browser (Playwright); plain fetches return an empty page.
- Tests: `npm test` needs no database. For real Postgres, copy the local database under another name and drop it afterwards.
- Commit only when the owner says so; the owner pushes.

## Where we are: detail by phase (updated 29 Dec 2026, session 2)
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
  - `account/erase.ts`: deletes a user and every trace of them, including what friends could see. **Any new table or column with personal data must be covered there**; `test/account.test.ts` searches the whole database for leftovers. `account/upkeep.ts` runs daily at 03:00 UTC: finds people who disconnected in Hevy (deleted at the second refused daily check) and drops workout ids after 30 days. **Keep `web/PrivacyPage.tsx` true when data handling changes.**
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
  - Main category: Best Utility (decided 30 Dec).
  - Two-sided invites grow connected accounts (the Community Choice prize).
  - The submission should note that the routine limit is the only friction, and that if challenge routines didn't count (like program routines), the flow would be one tap for everyone.
  - The demo sender account exists so a single judge can test the full loop alone.

## Open questions
None blocking. Answered: Phase 0 checks (CLAUDE.md), award category (Best Utility), Discord questions (owner chose not to ask; see START HERE).

## Setup status (tick as you go)
- [x] Railway project + Postgres + service on `https://hevy-workit-production.up.railway.app` (29 Dec)
- [x] Hevy OAuth app created (25 Dec); client id/secret in local `.env`
  - [x] Redirect (local, accepted): `http://localhost:3000/auth/hevy/callback`
  - [x] Redirect (prod): `https://hevy-workit-production.up.railway.app/auth/hevy/callback`
  - [x] Webhook: `https://hevy-workit-production.up.railway.app/webhooks/hevy` (repeated failures make Hevy remove the URL, so check it after any outage)
  - Privacy: `https://hevy-workit-production.up.railway.app/privacy`
- [x] Exercise permission stays `modify-exercise` (can't be changed; see START HERE)
- [x] Test accounts
  - [x] free at 4/4: `duckie258` (the user's real account), connected 25 Dec
  - [x] free <4: `vibetrainer` (test account; now has the `🎯 Challenges` folder + 1 slot routine), connected 25 Dec
- [x] `.env` filled in locally (never committed)

## Key dates
- Mid-week of 5 Jan: apply for Hevy review
- 15 Jan: submit (deadline 16 Jan 23:59 PST = 17 Jan 15:59 SGT)
- 19 Jan 23:59 PST: Community Choice connection count
- 20 Jan: winners announced