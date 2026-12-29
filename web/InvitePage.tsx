import { useEffect, useState } from "react";
import { api, type Forecast, type Invite, type Me } from "./api.ts";
import { ChallengeDetails } from "./ChallengeDetails.tsx";
import { navigate } from "./router.ts";

export function InvitePage({ token, me }: { token: string; me: Me | null }) {
  const [invite, setInvite] = useState<Invite>();
  const [detailed, setDetailed] = useState(false);
  const [forecast, setForecast] = useState<Forecast["forecast"]>();
  const [keepSlots, setKeepSlots] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setInvite(undefined);
    api.invite(token).then(setInvite, (err: Error) => setError(err.message));
  }, [token, me]);

  const canAccept = invite?.state === "open" && me !== null;
  useEffect(() => {
    if (!canAccept) return;
    // Only a preview: if it fails, accepting still works and the app decides later.
    api.forecast().then((f) => {
      setForecast(f.forecast);
      setKeepSlots(f.keepSlots);
    }, () => {});
  }, [canAccept]);

  async function accept() {
    setSaving(true);
    setError("");
    try {
      await api.acceptInvite(token, { sharing: detailed ? "detailed" : "summary", keepSlots });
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

  const { sender, challenge } = invite;
  return (
    <main className="page">
      <h1>{invite.state === "own" ? "This is what your friend will see" : `${sender} challenged you`}</h1>
      <div className="card">
        <h2>{challenge.title}</h2>
        <ChallengeDetails challenge={challenge} units={me?.units ?? invite.units} />
      </div>

      {invite.state === "own" && home}
      {invite.state === "accepted" && <><p>You've accepted this challenge.</p>{home}</>}
      {invite.state === "open" && !me && (
        <section>
          <p>Connect your Hevy account to accept. You choose what {sender} sees before anything is shared.</p>
          <div className="actions">
            <a className="button primary" href={`/auth/hevy/start?next=${encodeURIComponent(`/i/${token}`)}`}>Connect with Hevy</a>
          </div>
        </section>
      )}
      {invite.state === "open" && me && (
        <section aria-labelledby="consent">
          <h2 id="consent">What {sender} will see</h2>
          <ul className="bullets">
            <li>Whether you finished, and when</li>
            <li>For each exercise: hit, partly hit or missed</li>
          </ul>
          <label className="check">
            <input type="checkbox" checked={detailed} onChange={(e) => setDetailed(e.target.checked)} />
            <span>Also share my actual sets and weights</span>
          </label>
          <p className="muted small">This covers challenges from {sender} only, not your other workouts. You can change it or stop sharing on your home page.</p>
          {forecast && (
            <>
              <h2>Where you'll find it</h2>
              <p>
                {keepSlots
                  ? "The targets stay in this app. In Hevy, start an empty workout and add the exercises yourself."
                  : forecast === "has_slot"
                    ? "In Hevy, in your 🎯 Challenges routine. We reuse the same one every time."
                    : forecast === "room"
                      ? "In Hevy, as one new routine in a 🎯 Challenges folder. We reuse that routine for every challenge and never touch your own."
                      : "Your 4 free Hevy routines are used up, so the targets stay in this app. In Hevy, start an empty workout and add the exercises yourself."}
              </p>
              {!me!.isPro && forecast !== "full" && (
                <label className="check">
                  <input type="checkbox" checked={keepSlots} onChange={(e) => setKeepSlots(e.target.checked)} />
                  <span>Don't use one of my Hevy routines</span>
                </label>
              )}
            </>
          )}
          {alert}
          <div className="actions">
            <button className="button primary" disabled={saving} onClick={accept}>{saving ? "Accepting…" : "Accept and share this"}</button>
            <button className="button" onClick={() => navigate("/")}>Not now</button>
          </div>
        </section>
      )}
    </main>
  );
}
