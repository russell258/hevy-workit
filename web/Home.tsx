import { useCallback, useEffect, useState } from "react";
import { formatDue } from "../src/challenges/format.ts";
import { api, type Challenges, type SentChallenge } from "./api.ts";
import { ChallengeDetails } from "./ChallengeDetails.tsx";
import { PushSetup } from "./PushSetup.tsx";
import { ReceivedCard, isLoading } from "./ReceivedCard.tsx";
import { navigate } from "./router.ts";
import { SendButton } from "./SendButton.tsx";
import { SharingSettings } from "./SharingSettings.tsx";

const RELOAD_MS = 2000;
const localDue = (dueAt: string) => formatDue(new Date(dueAt), Intl.DateTimeFormat().resolvedOptions().timeZone);

const expired = (c: SentChallenge) => c.invite !== null && Date.parse(c.invite.expiresAt) <= Date.now();
const hits = (c: SentChallenge) => c.result?.exercises.filter((r) => r.outcome === "hit").length ?? 0;

function sentStatus(c: SentChallenge): string {
  const who = c.recipient ?? c.sentTo ?? "your friend";
  switch (c.status) {
    case "pending":
      if (!c.sentTo) return "Not accepted yet";
      return expired(c) ? `${c.sentTo} didn't answer` : `Sent to ${c.sentTo}`;
    case "queued":
      if (c.needsSlot) return `${who} needs a free routine`;
      return c.place && c.place > 1 ? `#${c.place} in ${who}'s queue` : `Accepted by ${who}`;
    case "active": return `${who} is on it`;
    case "declined": return `Declined by ${who}`;
    case "missed": return `Missed by ${who}`;
    case "cancelled": return "Your friend deleted their account";
    case "hidden": return `${who} stopped sharing`;
    case "partial": return `${who} hit ${hits(c)} of ${c.spec.exercises.length}`;
    default: return `${who} hit every target`;
  }
}

export function Home({ units }: { units: string }) {
  const [challenges, setChallenges] = useState<Challenges>();
  const [error, setError] = useState("");

  const load = useCallback(
    () =>
      api.challenges().then(
        (loaded) => {
          setChallenges(loaded);
          setError("");
        },
        (err: Error) => setError(err.message),
      ),
    [],
  );

  useEffect(() => {
    load();
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);

  const waitingForHevy = !challenges?.deliveryError && challenges?.received.some(isLoading);
  useEffect(() => {
    if (!waitingForHevy) return;
    const timer = setInterval(load, RELOAD_MS);
    return () => clearInterval(timer);
  }, [waitingForHevy, load]);

  return (
    <main className="page">
      <div className="heading">
        <h1>Your challenges</h1>
        <button className="button primary" onClick={() => navigate("/new")}>New challenge</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {!challenges && !error && <p className="muted">Loading…</p>}
      {challenges && challenges.sent.length + challenges.received.length + challenges.requests.length > 0 && <PushSetup prompt />}
      {challenges && challenges.requests.length > 0 && (
        <section aria-labelledby="requests">
          <h2 id="requests">Waiting for your answer</h2>
          <ul className="stack">
            {challenges.requests.map((c) => (
              <li key={c.id} className="card unread">
                <div className="heading"><h3>{c.title}</h3><span className="tag">From {c.sender}</span></div>
                <ChallengeDetails challenge={c} units={units} />
                <div className="actions">
                  <button className="button primary" onClick={() => navigate(`/i/${c.token}`)}>Accept…</button>
                  <button className="link" onClick={() => api.declineInvite(c.token).then(load, (err: Error) => setError(err.message))}>Decline</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {challenges && challenges.received.length > 0 && (
        <section aria-labelledby="received">
          <h2 id="received">For you</h2>
          <ul className="stack">
            {challenges.received.map((c) => (
              <ReceivedCard key={c.id} challenge={c} units={units} deliveryError={challenges.deliveryError} onChange={load} />
            ))}
          </ul>
        </section>
      )}
      {challenges && (
        <section aria-labelledby="sent">
          <h2 id="sent">Made by you</h2>
          {challenges.sent.length === 0 && <p className="empty">You haven't made a challenge yet. Your first one takes about a minute.</p>}
          <ul className="stack">
            {challenges.sent.map((c) => (
              <li key={c.id} className="card">
                <div className="heading">
                  <h3>{c.title}</h3>
                  <span className="tag">{sentStatus(c)}</span>
                </div>
                <ChallengeDetails challenge={c} units={units} />
                {c.dueAt && c.status === "active" && <p className="small">Due {localDue(c.dueAt)}</p>}
                {c.completedAt && <p className="small">Finished {localDue(c.completedAt)}</p>}
                {c.status === "pending" && !c.sentTo && <SendButton challenge={c} />}
              </li>
            ))}
          </ul>
        </section>
      )}
      <SharingSettings />
    </main>
  );
}
