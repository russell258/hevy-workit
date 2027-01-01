# Hevy review application (draft)

Copy the parts the form asks for. Check every line marked **[CHECK]** first.

## Short description

Workout Challenge lets you send a friend a workout challenge. They get it as a routine in their Hevy app, do it there as
usual, and you both find out which targets were hit.

- App: https://hevy-workit-production.up.railway.app
- Privacy notice: https://hevy-workit-production.up.railway.app/privacy
- Source code and testing steps: https://github.com/russell258/hevy-workit
- Contact: mistermekdonalds@gmail.com
- Also entered in Hevy Labs.

## Intended use

Workout Challenge is an independent companion to Hevy for friends, couples and training partners.

1. A sender picks exercises from Hevy's built-in list, sets targets and a time limit, and shares a link.
2. The friend opens the link, connects Hevy, sees what the sender will be able to see, and accepts.
3. We load the challenge into one routine in the friend's Hevy account. They do it in the Hevy app.
4. When Hevy tells us the workout is finished, we compare it with the targets and tell both people.

It does not replace Hevy's workout logger, import workouts into another tracker, or sync a copy of someone's training. It
has no feed, leaderboard, advertising, analytics, or statistics across users. It uses no AI features.

## Approval we ask for: showing results to the friend who sent the challenge (clause 5)

This is the core of the app, so we'd like your explicit approval for it.

**What the sender sees**
- the friend's Hevy username
- how the challenge is going: accepted, its place in the queue, waiting because no routine is free, started, finished,
  missed or declined, with the deadline and finish time
- for each exercise: hit, partly hit or missed
- the sets, reps and weights for the challenge's exercises, only if the friend separately chooses to share them

The sender never sees other workouts, other exercises in the same workout, or the friend's routines.

**How the friend agrees**
- Before accepting, a screen names the sender and lists what they will see.
- Sharing actual sets and weights is a separate checkbox, off by default.
- No results are shared until the friend accepts. If they decline a challenge sent to them directly, the sender is told that.

**How the friend stops it**
- The home page lists everyone who can see their results. Each person can be set to "Hit or missed", "Plus sets and
  weights" or "Nothing". "Nothing" takes effect at once, also for earlier results in the app, and ends the sender's
  notifications. Notifications already sent stay in the sender's inbox.
- "Delete my data" removes everything, including what friends could see.

Anyone holding an invite link can see that challenge and its sender's username until it is accepted or expires after
14 days.

## Permissions

| Permission | Why we need it |
|---|---|
| Read workouts | To be told when a workout is finished and check it against the challenge. We save only the sets of the challenge's exercises. For any other workout we keep just its ID, for 30 days, so it isn't handled twice. |
| Read and modify routines | To create one "🎯 Challenges" folder and one routine, and load each challenge into that routine. We count the user's routines to see if there is room. We never change a routine they made. |
| Read and modify exercises | To read Hevy's built-in exercise list for the picker. **We only read.** We chose the modify permission for a pinned-notes feature that we dropped before launch, and the portal doesn't let us change it. We'd gladly switch to read-only if you can change it for us. |
| Read profile | For the username, kg or lb, and whether the account has Hevy Pro, which decides if there is room for a routine. |

We did not ask for permission to modify workouts or to read body measurements.

## Security

- Login uses OAuth only. We never ask for a password or a personal API key.
- Access and refresh tokens are encrypted in the database with AES-256-GCM. All traffic uses HTTPS.
- Webhook signatures are verified against the raw body before anything is processed.
- Session cookies are signed, HTTP-only and sent only over HTTPS.
- Tokens are not written to logs.

## Data practices

- **Retention:** challenge data is kept while the person uses the app. IDs of unrelated workouts go after 30 days.
- **Deletion on request:** "Delete my data" works at once. We also empty our routine, because the API can't delete it.
- **Disconnecting in Hevy:** we check every connection daily and delete the data when a second daily check confirms it,
  normally within two days. Waiting for a second check keeps one wrong answer from deleting an active account.
- **Providers:** Railway hosts the app and database. Browser push services (such as Apple, Google and Mozilla) deliver
  notifications, whose text is encrypted.
- **Backups:** **[CHECK: whether Railway backups are on, and how long they are kept]**
- The privacy notice gives the legal basis for each purpose, users' rights, a contact address and the 16+ age limit.

## How to test

One free Hevy account is enough. Every new user gets a small practice challenge from the app itself.

1. Open the app and connect Hevy.
2. Accept "Your first challenge": one set of 10, no equipment.
3. In Hevy, open the 🎯 Challenges folder, start the routine, tick off the set and finish.
4. Return to the app to see the result.

To see the sharing screen, create a challenge, open its link in a private window and connect a second account.
