# Workout Challenge

Dare a friend to do your workout. You pick the exercises and targets and send a link. Your friend gets the workout in
their Hevy app, does it there as usual, and you both find out how it went.

**Try it: <https://hevy-workit-production.up.railway.app>**

Built for Hevy Labs. This is an independent app, not made or endorsed by Hevy.

## Test it in five minutes

You need one Hevy account and the Hevy app on your phone. A free account is enough. You don't need a second person: the
app sends every new user a small practice challenge.

1. Open the link above and tap **Connect with Hevy**.
2. "Your first challenge" is waiting: one set of 10, no equipment. Tap **Accept…**, then **Accept**.
3. Wait a few seconds until the page says it's in Hevy.
4. In the Hevy app, open the **🎯 Challenges** folder under your routines and start the routine in it.
5. Tick off the set and finish the workout.
6. Go back to Workout Challenge. The challenge shows your result, and there is a message in your inbox.

A guide points at the next step along the way. You can skip it at any time.

**Using all 4 routines of a free Hevy account?** The challenge needs one. The app tells you before you accept, keeps the
challenge waiting, and has a **Check again** button for once you've made room.

### Then challenge someone

1. Tap **New challenge**, choose exercises, targets and a time limit, and save.
2. Tap **Send to a friend** or **Copy invite link**.
3. Your friend opens the link, connects Hevy, chooses what you may see, and accepts.
4. You see when they accept, when they finish, and which targets they hit.

To play both sides yourself, open the link in a private window and connect a second Hevy account.

### Also worth trying

- **Notifications:** turn them on from the home page once you've accepted a challenge. On an iPhone, add the app to your
  Home Screen first. The app shows how.
- **Several challenges:** they wait in a queue, and the next one loads into the same routine when the current one ends.
- **Sharing:** on the home page you can change what each friend sees, or stop sharing with them.
- **Deleting everything:** tap your username, then **Delete my data**. Hevy doesn't let apps delete a routine, so the app
  empties its own and you delete it in Hevy.

## How it works

- **One routine, reused.** The app adds a single routine to the friend's Hevy account and loads every challenge into it.
  It never changes routines they made.
- **Exact matching.** Hevy tells the app when a workout is finished. It counts only if it was started from that routine
  while the challenge was loaded and before the deadline.
- **Scoring.** A set counts when it reaches every target. Warm-up sets don't count. Each exercise is hit, partly hit or
  missed.
- **The clock is fair.** It starts when the challenge is in the friend's Hevy, not when it was sent.

It doesn't replace Hevy's workout logger, and it has no feed, leaderboards or statistics across users.

## Privacy

- Login is through Hevy's OAuth. The app never sees a password, and access keys are stored encrypted.
- A friend sees results only after the person doing the challenge agrees. Actual sets and weights are a separate choice.
- When someone disconnects in Hevy, their data is deleted after two daily checks confirm it.
- The app reads Hevy's exercise list for the picker. Its Hevy permission also covers changing exercises, which it never does.

The full notice is at [/privacy](https://hevy-workit-production.up.railway.app/privacy).

## Run it yourself

You need Node 20.19 or newer, Docker, and an OAuth app from [Hevy's developer portal](https://developers.hevy.com) with
the redirect `http://localhost:3000/auth/hevy/callback`.

```sh
docker compose up -d --wait   # Postgres on port 5433
npm install
cp .env.example .env          # then fill it in, see below
npm run dev                   # http://localhost:3000
```

| Variable | Value |
|---|---|
| `DATABASE_URL` | `postgres://hevy:hevy@localhost:5433/hevy` |
| `HEVY_CLIENT_ID`, `HEVY_CLIENT_SECRET` | From your Hevy OAuth app |
| `HEVY_REDIRECT_URI` | `http://localhost:3000/auth/hevy/callback` |
| `APP_BASE_URL` | `http://localhost:3000` |
| `SESSION_SECRET` | At least 32 random characters |
| `ENCRYPTION_KEY` | 32 random bytes in base64, e.g. from `openssl rand -base64 32` |

Database migrations run when the server starts. Hevy can't reach `localhost`, so finished workouts only arrive on a
deployed copy whose `/webhooks/hevy` address is set in the Hevy portal.

`npm test` runs the tests (no database needed), `npm run typecheck` checks the types, and `npm run build` makes the
production build.

**Built with** TypeScript, Hono, Postgres with Drizzle, pg-boss for background jobs, and React with Vite as an installable
web app.
