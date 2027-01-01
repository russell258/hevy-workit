import { useEffect, useState } from "react";
import { api, type Forecast, type Invite, type Me } from "./api.ts";
import { ChallengeDetails } from "./ChallengeDetails.tsx";
import { FreeSlotHelp } from "./FreeSlotHelp.tsx";
import { navigate } from "./router.ts";
import { Spotlight } from "./Spotlight.tsx";
import { useTour } from "./tour.ts";

type Props = { token: string; me: Me | null; onLogOut: () => void };

export function InvitePage({ token, me, onLogOut }: Props) {
  const [invite, setInvite] = useState<Invite>();
  const [detailed, setDetailed] = useState(false);
  const [forecast, setForecast] = useState<Forecast["forecast"] | "unknown">();
  const [stage, setStage] = useTour(me?.id);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setInvite(undefined);
    api.invite(token).then(setInvite, (err: Error) => setError(err.message));
  }, [token, me]);

  const canAccept = invite?.state === "open" && me !== null;
  useEffect(() => {
    setForecast(undefined);
    if (!canAccept) return;
    // Only a preview: if it fails, accepting still works and the app decides later.
    api.forecast().then((f) => setForecast(f.forecast), () => setForecast("unknown"));
  }, [canAccept]);

  async function accept() {
    setSaving(true);
    setError("");
    try {
      await api.acceptInvite(token, detailed ? "detailed" : "summary");
      navigate("/");
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  }

  const alert = error && <p className="error" role="alert">{error}</p>;
  const home = <div className="actions"><button className="button" onClick={() => navigate("/")}>Go to your challenges</button></div>;

  if (!invite) return <main className="page">{alert || <p className="muted">Loading…</p>}{alert && home}</main>;
  if (invite.state === "taken" || invite.state === "expired") {
    return (
      <main className="page">
        <h1>{invite.state === "taken" ? "This challenge is taken" : "This invite has expired"}</h1>
        <p>{invite.state === "taken" ? "Someone has already accepted it. Ask your friend to send you your own." : "Ask your friend to send you a new link."}</p>
        {home}
      </main>
    );
  }

  const { sender, starter, challenge } = invite;
  // Without a free routine there is something to read first.
  const guiding = starter && canAccept && stage === null && forecast !== undefined && forecast !== "full" && !error;
  return (
    <main className="page">
      {guiding && (
        <Spotlight
          step={{ target: "accept-starter", title: "Accept it", text: "We'll add it to your Hevy app as a routine. Your own routines stay as they are." }}
          onSkip={() => setStage("done")}
        />
      )}
      <h1>{invite.state === "own" ? "This is what your friend will see" : starter ? "Try it yourself first" : `${sender} challenged you`}</h1>
      <div className="card">
        <h2>{challenge.title}</h2>
        <ChallengeDetails challenge={challenge} units={me?.units ?? invite.units} />
      </div>

      {invite.state === "own" && (
        <section aria-labelledby="own">
          <h2 id="own">You made this challenge</h2>
          <p>You're logged in as <strong>{me?.username}</strong>, so you can't accept it yourself. Send the link to a friend.</p>
          <p className="muted small">
            Want to accept it with another Hevy account? Open the link in a private window, or log out here and connect that account.
          </p>
          <div className="actions">
            <button className="button" onClick={() => navigate("/")}>Go to your challenges</button>
            <button className="button" onClick={onLogOut}>Log out</button>
          </div>
        </section>
      )}
      {invite.state === "accepted" && <><p>You've accepted this challenge.</p>{home}</>}
      {invite.state === "open" && !me && (
        <section aria-labelledby="how">
          <h2 id="how">How it works</h2>
          <ol className="bullets">
            <li>Connect Hevy, the workout app. A free account is enough.</li>
            <li>Accept, and the challenge appears in Hevy as a routine. Do it there as usual.</li>
            <li>You and {sender} both see how it went.</li>
          </ol>
          <p>Connect your Hevy account to accept. You choose what {sender} sees before anything is shared. You must be 16 or older. <a href="/privacy">Privacy</a></p>
          <div className="actions">
            <a className="button primary" href={`/auth/hevy/start?next=${encodeURIComponent(`/i/${token}`)}`}>Connect with Hevy</a>
          </div>
        </section>
      )}
      {invite.state === "open" && me && (
        <section aria-labelledby="consent">
          {starter ? (
            <>
              <h2 id="consent">This one is for practice</h2>
              <p>Nobody else sees how it goes. When a friend challenges you, you choose here what they see.</p>
            </>
          ) : (
            <>
              <h2 id="consent">What {sender} will see</h2>
              <ul className="bullets">
                <li>Your Hevy username</li>
                <li>How it's going: waiting, needs a free routine, started, missed or declined</li>
                <li>Whether you finished, and when</li>
                <li>For each exercise: hit, partly hit or missed</li>
              </ul>
              <label className="check">
                <input type="checkbox" checked={detailed} onChange={(e) => setDetailed(e.target.checked)} />
                <span>Also share my actual sets and weights</span>
              </label>
              <p className="muted small">This covers challenges from {sender} only, not your other workouts. You can change it or stop sharing on your home page.</p>
            </>
          )}
          {forecast && (
            <>
              <h2>Where you'll find it</h2>
              {forecast === "full" ? (
                <FreeSlotHelp />
              ) : forecast === "unknown" ? (
                <p>
                  In Hevy, in a 🎯 Challenges folder. We couldn't check whether you have a free routine for it. You can still
                  accept: if there's no room, we'll tell you what to do and the clock won't start.
                </p>
              ) : (
                <p>
                  {forecast === "has_slot"
                    ? "In Hevy, in your 🎯 Challenges routine. We reuse the same one every time."
                    : "In Hevy, as one new routine in a 🎯 Challenges folder. We reuse that routine for every challenge and never touch your own."}
                </p>
              )}
            </>
          )}
          {alert}
          <div className="actions">
            <button className="button primary" data-tour="accept-starter" disabled={saving} onClick={accept}>{saving ? "Accepting…" : starter ? "Accept" : "Accept and share this"}</button>
            <button className="button" onClick={() => navigate("/")}>Not now</button>
          </div>
        </section>
      )}
    </main>
  );
}
