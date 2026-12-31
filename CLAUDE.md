# Workout Challenge

App name chosen 29 Dec; it doesn't use "Hevy" (endorsement rule).

Peer-to-peer workout challenges on top of the Hevy API. Built for **Hevy Labs** (hackathon).
Entries close **16 Jan 2027, 23:59 PST** (17 Jan 15:59 SGT). Submission needs: a live link judges can use, the repo, 3 screenshots.

## Product in one paragraph
A **sender** builds a workout challenge (Hevy built-in exercises + targets + due date) and sends it to a friend. The **recipient** gets it in Hevy, does it in the Hevy app as usual, and both people are notified with a per-exercise result. Our app is the transport and the notification layer. It never replaces Hevy's workout logger.

**Non-goals:** no workout logger, no social feed, no global leaderboards, no cross-user analytics.

## Product shape
- **Our own app, not a plugin inside Hevy.** Hevy has no plugin surface. Users connect with OAuth and can disconnect in Hevy under "Apps and AI plugins".
- Ship a **web app installable as a PWA**, so judges can use it from a link with no app store.
- Hevy has **no API** for push notifications, messages, or starting a live workout. We send all notifications ourselves.
- `POST /v1/workouts` only saves an already-finished workout. We don't use it.

## How a challenge reaches the recipient: the challenge slot
Changed 29 Dec: there is **one** path. "Path C" (pinned notes for people without a free routine) was built, then dropped by the owner as too fiddly and imprecise. Don't bring it back.
- On first use, create a folder `🎯 Challenges` and **one** routine (the "slot") in it. Every later challenge is loaded into that same routine with `PUT /v1/routines/{id}`, so it only ever uses 1 routine.
- Title: `🎯 Alex: Leg Day Dare · due Sun 28 Dec 15:30`. Notes: the challenge message + targets.
- Matching: `workout.routine_id == users.slot_routine_id`. The completed challenge is whichever was loaded (from `slot_loads`) at `workout.start_time`. Exact; no fuzzy matching.
- **No free routine** (free account at 4/4, `403 routine-limit-exceeded`): the challenge stays `queued`, its clock doesn't start, and `users.delivery_error = 'full'`. The recipient is asked to delete a routine they don't need or upgrade to Hevy Pro, then taps "Check again". The sender sees that a free routine is needed. The accept screen warns about this up front, from the routine count and Pro status.
- Before each `PUT`, `GET` the slot: if it's gone (404), recreate it.
- **Never overwrite or move a routine the user made.**
- Idle state when nothing is queued: keep the last exercises (Hevy rejects an empty routine) with a `✅ Done · …` or "No active challenge" title.

## Queue: one challenge at a time per recipient
- Each recipient has **one active challenge**. Later ones wait in a queue, ordered by shortest time limit (a waiting challenge has no due date yet), then by created time. The recipient can move one to the front ("Do this next") or decline.
- When the active one completes, expires or is declined, the next one is loaded into the slot automatically and both people are notified.
- A challenge's due-date clock runs from when it **becomes active**, not when it was sent. Show the sender the queue position.

## Notifications (no Telegram)
Each event goes to both channels. **No email** (owner's decision, 29 Dec: it needs a domain and another account; the Railway domain is enough for push).
1. **Web Push** from the PWA (VAPID, service worker). The app makes its own VAPID keys and keeps them encrypted in `app_settings`; losing them (or `ENCRYPTION_KEY`) means everyone must turn notifications on again. Android and desktop work directly. iPhone needs "Add to Home Screen" (iOS 16.4+); onboarding must guide that.
2. **In-app inbox** (`notifications` table).

| Event | Recipient | Sender |
|---|---|---|
| Challenged directly | ✅ | |
| Accepted (says if it's queued) | | ✅ |
| Active, now in Hevy | ✅ | |
| No free routine | ✅ | ✅ |
| Due soon (1 day ahead; a quarter of the time for shorter ones; none under 1 h) | ✅ | |
| Finished (targets hit) | ✅ | ✅ |
| Missed | ✅ | ✅ |
| Declined | | ✅ |

Each event is sent once per person and challenge. Senders get nothing after "stop sharing".

The first invite is sent by the sender over any messenger they already use (Web Share API / copy link). After a first accepted challenge, either person can send to the other directly ("Send to"); it still has to be accepted. No username search, so strangers can't send challenges. After that, everything goes through push and the inbox.

## Scoring
- A set counts when it reaches every target. Warm-up sets are ignored. Slack: 0.25 kg and 1% of distance, for unit rounding.
- Time alone is a minimum (plank); time with a distance is a limit (5 km in 25 min). For assisted exercises the weight is a maximum.
- Exercise: **hit** = enough counting sets, **partly** = done but not enough, **missed** = not done.
- Challenge: `completed` = every exercise hit, otherwise `partial`. Either one ends the challenge. A workout with none of its exercises is ignored.

## Sharing & consent (Developer Terms clause 5)
- By default the sender sees: status, completion date, and per exercise hit / partly hit / missed.
- The recipient can opt in to sharing their actual sets and weights.
- Show a consent screen at accept time naming the sender and what they'll see. Add a "stop sharing" toggle per pair.
- Showing results to the sender needs Hevy's approval (clause 5). The owner chose not to ask on Discord (30 Dec); describe it plainly in the review application and record the outcome here.

## Decisions already made
- **Auth:** OAuth only, never personal API keys.
- **Scopes** (set once, chosen to cover planned features so we don't have to re-request):
  - `read-workout`: fetch completed workouts; required for webhooks to fire
  - `modify-routine`: challenge slot + folder (includes read)
  - `modify-exercise`: only its read part is used, for the exercise picker. It was chosen for pinned notes (dropped), and Hevy doesn't let an app's scopes be changed. Never use the write part.
  - `read-profile`: Pro status and kg/lb units
  - **Not requested:** `modify-workout` (we never write workouts), body measurements (health data under GDPR Art. 9; nothing uses it).
- **Exercises:** built-in Hevy templates only (`is_custom == false`).
- **Matching:** by `routine_id` only. No fuzzy matching.
- **Demo mode:** a house "demo sender" (a user in our database, no Hevy account needed) sends a starter challenge to newly connected users, so a single judge can test the whole loop. Not to people who log in through a friend's link: they do that one first (30 Dec). It creates no pair, so nobody sees the result and it adds no friend.

## Stack (default)
- TypeScript, Node 20+, **Hono** HTTP server
- **Postgres** + Drizzle ORM (migrations checked in)
- **pg-boss** v10 (v11+ needs Node 22; Postgres-backed queue) for webhook processing, delivery, reminders, expiry and token refresh
- **React + Vite** PWA frontend served by the same server (manifest, service worker, Web Push)
- Deployed on **Railway** (or Fly.io): one service + Postgres, on a custom domain. `/webhooks/hevy` must return 200 with no redirects.

## Hevy API facts (verified against developers.hevy.com, Dec 2026)
- Base URL `https://api.hevyapp.com`. Authorize: `https://hevy.com/oauth/authorize?client_id&redirect_uri&state`. Token: `POST https://hevy.com/api/token` (form-encoded).
- The token response has `access_token` (1 h), `refresh_token`, `user_id`, `username`, `profile_pic`. **Each refresh token works once**: save the new one before using the new access token. Never refresh the same user in parallel (use a per-user `pg_advisory_xact_lock`). The refresh response (checked 29 Dec) has `access_token, token_type, expires_in: 3600, refresh_token, user_id`, but no `username` or `profile_pic`.
- Call the API with `Authorization: Bearer <access_token>`.
- Webhook body: `{"type":"workout.created","workoutId","userId"}`, with header `Hevy-Signature: sha256=<hex HMAC-SHA256(rawBody, CLIENT_SECRET)>`. Verify against the **raw body** with a timing-safe compare *before* parsing. It only fires for users who granted read-workout.
- Delivery: respond **200** within **5 s**; anything else is retried at 1, 5 and 15 min, so handling must be idempotent by workoutId. After the final failure Hevy removes the webhook URL. Redirects aren't followed.
- No webhook for edits or deletes. Use `GET /v1/workouts/events` if needed.
- Routines: `POST /v1/routines` and `PUT /v1/routines/{id}`, body `{routine:{title,folder_id,notes,exercises:[{exercise_template_id,superset_id,rest_seconds,pinned_notes,sets:[{type,weight_kg,reps,distance_meters,duration_seconds,custom_metric,rep_range}]}]}}`. Free accounts: **max 4 routines** (routines inside programs don't count) → `403 {"error":"routine-limit-exceeded"}`.
- Workouts have `routine_id`, `start_time`, `end_time`, `exercises`. `GET /v1/workouts/{id}` returns the workout **unwrapped** (unlike routines); a missing one is a 404 (checked 29 Dec).
- Pinned notes: `GET/POST /v1/pinned_notes`, `PUT/DELETE /v1/pinned_notes/{noteId}` (pinned to an exercise template).
- No DELETE for routines or workouts.
- Rate limits: 1,000 requests per 5 min per IP. Per account: `POST /v1/routines` 40 per 5 min, `PUT /v1/routines/{id}` 20 per 5 min, `POST /v1/routine_folders` 20 per 5 min, `POST /v1/pinned_notes` 100 per 5 min. A 429 has no Retry-After header.
- The pre-review OAuth app works for **10 accounts** only. Judges count until Hevy approves it.

## Developer Terms constraints (must follow)
- Clause 5: cross-user display needs approval + consent + a stop-sharing option (see above).
- Clause 6(d): no cross-user stats, benchmarks or analytics.
- Clause 7: request only the scopes the submitted features use (justify each in the review form). Respect disconnects.
- Clause 9: on disconnect or erasure, delete their Hevy data and **our slot contents where possible**.
- Publish `/privacy`. No Hevy logo; don't suggest Hevy endorses the app. The notice needs a lawful basis per purpose, user rights and the 16+ limit (clauses 7–8); data must go without undue delay after a disconnect (clause 9).

## Data model (first pass)
- `users` (id, hevy_user_id unique, username, is_pro, units, slot_routine_id?, slot_folder_id?, time_zone?, delivery_error?: hevy|reconnect|full, slot_needs_clearing, disconnected_at?, created_at)
- `oauth_tokens` (user_id PK, access_token_enc, refresh_token_enc, expires_at, scopes, updated_at). Encrypted with `ENCRYPTION_KEY`.
- `pairs` (id, sender_id, recipient_id, share_level: summary|detailed, sharing_enabled, consented_at, created_at)
- `invites` (id, challenge_id unique, token unique, for_user_id?, expires_at, accepted_by?, accepted_at?)
- `challenges` (id, sender_id, pair_id and recipient_id (set on accept; at most one active per recipient), title, message, spec jsonb, due_in_minutes (up to 30 days 23 h 59 min), due_at?, status: pending|queued|active|completed|partial|missed|declined|cancelled, queue_position, activated_at, completed_workout_id, completed_at, result jsonb)
- `slot_loads` (id, user_id, challenge_id, loaded_at, unloaded_at)
- `webhook_events` (workout_id + user_id unique, received_at, processed_at, error)
- `push_subscriptions` (id, user_id, endpoint unique, p256dh, auth). Delete on 404/410.
- `notifications` (id, user_id, challenge_id, kind, title, body, read_at, pushed_at, created_at; unique per user + challenge + kind)
- `app_settings` (key, value)

## Env vars (never commit; `.env.example` lists names only)
`DATABASE_URL, HEVY_CLIENT_ID, HEVY_CLIENT_SECRET, HEVY_REDIRECT_URI, APP_BASE_URL, SESSION_SECRET, ENCRYPTION_KEY`

## Build phases (in order; each ends testable)
0. **Spike (go/no-go):** a script does the OAuth flow for one account and saves real responses (tokens removed) to `fixtures/`. It checks:
   - (a) the 403 body on a free account with 4 routines
   - (b) `PUT` with different exercises keeps the same routine id
   - (c) whether a zero-exercise routine is accepted
   - (d) a workout started from the routine after a `PUT` carries that `routine_id`
   - (e) a pinned note created via the API shows in the Hevy app when the exercise is added to an empty workout
   - (f) whether a new pinned note replaces or stacks with an existing one
   - (g) `GET /v1/user/info` shows Pro status

   Update this file with the results.

   **Phase 0 result (25 Dec): GO. All of (a)–(g) answered; Path A and Path C both work. Raw responses in `fixtures/free4/` (real user, 4/4 routines) and `fixtures/free0/` (fresh test account).**
   - (d) ✅ A workout started from the slot after 3 `PUT`s carries `routine_id == slot id`. Its `title` is the routine title at start time, and only the sets the user ticked are saved (1 of 2 here), so scoring compares the saved sets against the targets.
   - OAuth works as documented. The authorize URL needs no `scope` param (scopes are set on the app). Token response also has `token_type`, `expires_in: 3600`.
   - (g) ✅ `GET /v1/user/info` → `{data:{id, username, name, url, weight_unit:"kg", distance_unit, is_pro:false}}`. Note the `data` wrapper.
   - Lists are paged: `{page, page_count, <items>}` (routines, routine_folders, workouts, exercise_templates, pinned_notes).
   - Workouts started from a routine carry its `routine_id`; ad-hoc workouts have `routine_id: null`. Encouraging for (d), but not yet tested after a `PUT`.
   - Exercise templates have `type`, `is_custom`, `equipment`, `primary_muscle_group`, `thumbnail_url`. 451 built-in ones (29 Dec; max 100 per page, 5 pages). Types: `weight_reps`, `reps_only`, `duration`, `bodyweight_weighted`, `bodyweight_assisted`, `distance_duration`, `short_distance_weight`, `floors_duration`, `steps_duration`.
   - (b) ✅ `PUT /v1/routines/{id}` with completely different exercises → 200, **same id**, routine count unchanged. PUT without `folder_id` keeps the routine in its folder.
   - (c) ❌ Zero exercises rejected: `PUT` with `exercises: []` → `400 {"error":"Array must contain at least 1 element(s)"}`. So the idle slot keeps the last challenge with a `✅ Done · …` title (the plan's fallback).
   - Folders: `POST /v1/routine_folders` body `{routine_folder:{title}}` → `201 {routine_folder:{id (number), index, title, updated_at, created_at}}`.
   - Routine responses (POST/PUT/GET by id) are wrapped as `{routine:{…}}` (an object, not an array).
   - (a) ✅ `POST /v1/routines` at 4/4 → `403 {"error":"routine-limit-exceeded","message":"Free accounts are limited to 4 routines. Upgrade to Hevy Pro (https://hevy.com/plans) to create more."}`.
   - Pinned notes come in **two kinds**: (1) **exercise-level** notes (Profile → Exercises in the app, or the API), and (2) **routine-exercise** notes (`routines[].exercises[].pinned_notes`, also mirrored in `notes`). `GET /v1/pinned_notes` lists **all of kind 1**, including ones the user made in the app, and none of kind 2.
   - Pinned note API: `POST /v1/pinned_notes` body `{pinned_note:{exercise_template_id, content}}` → `201 {id, exercise_template_id, content, created_at}` (unwrapped). `DELETE /v1/pinned_notes/{id}` → `204`.
   - (e) ✅ An API-created note shows in the app (pin icon under the exercise name) when the exercise is added to an **empty** workout.
   - (f) ✅ Notes **stack**: with the user's own note plus ours on the same template, the app shows both. Decided (25 Dec): always add ours next to theirs (Path C rule updated).
1. **Skeleton:** Hono server, `/health`, Postgres + migrations, deployed on the custom domain.
2. **OAuth:** `/auth/hevy/start` (signed state cookie) → `/auth/hevy/callback` → upsert user + encrypted tokens → session. Refresh helper with a per-user lock.
3. **Webhook:** raw body → HMAC → insert into `webhook_events` (on conflict do nothing) → enqueue → 200. Worker fetches the workout. Tests for the signature check and idempotency.
4. **Challenges:** exercise picker, create, invite link + Web Share, accept + consent, challenge slot, queue.
5. **Completion:** slot matching, per-exercise scoring, auto-load the next challenge.
6. **No free routine:** the challenge waits and the recipient is prompted to free a slot or go Pro.
7. **Notifications:** PWA manifest + service worker, push subscribe (iPhone Home Screen guide), inbox, due-tomorrow reminder.
8. **Demo sender + polish:** onboarding, dashboard, `/privacy`, disconnect + data deletion, screenshots, README with judge test steps.
9. **Submit:** apply for Hevy review around 5 Jan; Typeform by 15 Jan.

## Working rules for Claude
- **Working with the owner:** two machines. **macOS** (zsh, Docker available: `docker compose up -d --wait` for local Postgres) and **Windows** (no Docker; use **PowerShell** syntax and quote paths: the repo path has a space). Check the platform before giving commands. Work in **small, reviewable steps** and check in between them. Commit only when asked; **the owner does all pushes**. Branch: `main`.
- Start each session by reading HANDOFF.md ("Where we are").
- One phase at a time; stop for review at the end of each.
- Never print, log or commit secrets or tokens. Redact `Authorization` headers in logs.
- The webhook handler makes no Hevy API calls inside the request.
- Modules: `hevy/client.ts`, `hevy/oauth.ts`, `hevy/webhook.ts`, `challenges/*`, `delivery/*`, `matching/*`, `notify/*`.
- Tests for: HMAC, idempotent webhook insert, slot matching via `slot_loads`, scoring, queue advance.
- If a real Hevy response differs from these notes, trust the response, update this file and say so.
