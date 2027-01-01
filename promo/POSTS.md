# Promotion drafts

Based on Hevy's [promotion guide](https://www.hevyapp.com/labs/promotion-guide/).

**Don't post publicly until Hevy approves the app.** Until then only 10 Hevy accounts can connect, and the judges need some
of those places.

- `film.mp4`: 86 s, 1920 × 1080, with sound. The whole story on two phones. For YouTube, X, LinkedIn, Reddit and Discord.
  Cover image: `film-cover.png`.
- `meme.mp4`: 33 s, 1080 × 1920, with sound. Our take on the "In this town… HUSS HUSS HUSS" meme (original by TikToker
  larpniverse; credit them in the caption). For TikTok, Reels and Shorts. Cover image: `meme-cover.png`.
- `trailer.mp4`: 15 s, 1080 × 1920, with sound. For Instagram Reels and TikTok. Cover image: `cover.png`.

The app screens are the real app with sample data. The chat and the routine with ticked sets in the film are our own drawings,
not Hevy's screens. The music was made for these videos (`music.mjs`). In the meme, the
characters are our own and the voice is computer-made (Kokoro, Apache-2.0 licence): nothing is taken from the original clip or
from Roblox.

**One sentence:** Workout Challenge lets you send a friend a workout challenge: they do it in Hevy, and you both see which
targets were hit.

## The meme (TikTok, Reels, Shorts)

> In this town, everyone goes out partying. Except me. HUSS HUSS HUSS 🏀
>
> So now I dare my friends to work out with me. Link in bio. Who are you daring first?
>
> Meme by larpniverse on TikTok. Voice is AI.
>
> @hevyapp #husshusshuss #inthistown #hevy #gymtok

## Instagram and TikTok, the trailer

> Your gym buddy says "tomorrow" again? Dare them. 😏
>
> I built Workout Challenge, which works with the Hevy workout tracker. Pick exercises, set targets and send a friend the
> link. They do it in Hevy, and you both see which targets they hit.
>
> Free, and a free Hevy account is enough. Link in bio. Who are you daring first?
>
> @hevyapp #hevy #gymbuddy #workoutchallenge #strengthtraining

Put the link in your bio first: links in captions can't be tapped.

## X

> My gym buddy's favourite workout is "tomorrow". So I built Workout Challenge with the Hevy API.
>
> Pick exercises, set targets, send a link. They do it in @hevyapp, and you both see what they hit.
>
> https://hevy-workit-production.up.railway.app

## LinkedIn

> Training with a friend keeps you going, until your schedules stop matching.
>
> So I built Workout Challenge for Hevy Labs. You send a friend a workout with targets and a time limit. It appears as a
> routine in their Hevy app, they train as usual, and you both see which targets were hit.
>
> What I learned: the best companion app adds as little as possible. People already log workouts in Hevy, so mine doesn't
> have a logger. It delivers the challenge and the result, and the friend chooses what gets shared.
>
> Try it: https://hevy-workit-production.up.railway.app
> I'd love your feedback.

## Reddit (r/Hevy, r/SideProject)

Read each community's self-promotion rules first.

**Title:** I built a way to challenge a friend to a workout in Hevy

> My friends and I train at different times, so I built a small web app for daring each other.
>
> You pick exercises, sets, reps and weights, then send a link. Your friend accepts, and it shows up as a routine in their
> Hevy app. When they finish the workout, you both see which targets were hit. They choose whether you also see the actual
> sets and weights.
>
> It's free and works with a free Hevy account, but it needs one of the 4 free routine slots. It reuses that one every time
> and never touches your own routines. I'm not affiliated with Hevy.
>
> https://hevy-workit-production.up.railway.app
>
> What would make you actually use this with your gym partner?

## Hevy Labs Discord

> Workout Challenge: dare a friend to a workout. You send a link, they do it in Hevy, you both see which targets they hit.
> You get a practice challenge when you connect, so you can try it alone. Feedback welcome!

Share the video here first. Until approval, leave out the link or give it only to a few testers.

## Changing the video

1. In the main folder: `npm run build`.
2. In this folder: `npm install`, `npx remotion browser ensure`, `npm run music`, `npm run capture` (records the app's screens),
   `npm run voice` (speaks the meme's script on this computer).
3. `npm run studio` to preview; `npm run render:film`, `render:meme` and `render` to export. Covers: `cover:film`, `cover:meme`
   and `cover`.

The text and timing are in `src/Film.tsx`, `src/Meme.tsx` and `src/Trailer.tsx`. The meme's words are in `voice.mjs`. It uses [Remotion](https://www.remotion.dev/docs/license), free for individuals.
