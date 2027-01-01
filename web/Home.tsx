import { useCallback, useEffect, useState } from "react";
import { api, type Challenges } from "./api.ts";
import { ChallengeDetails } from "./ChallengeDetails.tsx";
import { isCurrent, newestFirst } from "./history.ts";
import { PushSetup } from "./PushSetup.tsx";
import { ReceivedCard, isLoading } from "./ReceivedCard.tsx";
import { navigate } from "./router.ts";
import { SentCard, needsLink } from "./SentCard.tsx";
import { SharingSettings } from "./SharingSettings.tsx";
import { Spotlight, type SpotlightStep } from "./Spotlight.tsx";
import { useTour, type TourStage } from "./tour.ts";

const RELOAD_MS = 2000;

/** The next step for someone who hasn't sent a challenge yet, or null when there is nothing to point at. */
function guide(c: Challenges, stage: TourStage | null, go: (stage: TourStage) => void): (SpotlightStep & { skipTo?: TourStage }) | null {
  if (stage === "done") return null;
  if (stage === "sending") {
    if (!c.sent.some(needsLink)) return null;
    return {
      target: "send",
      title: "Now send it to a friend",
      text: "Share the link in any chat. Your friend opens it, connects Hevy and accepts. We'll tell you how it goes.",
      next: { label: "Finish", onClick: () => go("done") },
    };
  }
  if (c.sent.length > 0) return null;
  if (stage === null && c.requests.length > 0) {
    return { target: "accept", title: "Start here", text: "Here's a small challenge to show you how it works. Tap Accept to look at it." };
  }
  const [first] = c.received;
  if (first && isLoading(first)) return null;
  if (stage === null && first?.status === "active") {
    return {
      target: "in-hevy",
      title: "It's in your Hevy app",
      text: "Start that routine in Hevy, tick off your sets and finish the workout as usual. Your result then shows up here.",
      next: { label: "Got it", onClick: () => go("in_hevy") },
    };
  }
  const finished = c.received.some((r) => r.status === "completed" || r.status === "partial");
  if (stage === "later" && !finished) return null;
  return {
    target: "new",
    title: finished ? "Done! Now challenge a friend" : "Challenge a friend",
    text: finished ? "That's all there is to it. Make your own and send it to someone." : "Make your own and send it to someone. It takes about a minute.",
    skipLabel: "Later",
    // Comes back once, after their first result.
    skipTo: finished ? "done" : "later",
  };
}

export function Home({ userId, units }: { userId: string; units: string }) {
  const [stage, setStage] = useTour(userId);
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

  const step = challenges && !error ? guide(challenges, stage, setStage) : null;
  const firstToSend = challenges?.sent.find(needsLink)?.id;

  const received = challenges?.received.filter((c) => isCurrent(c)) ?? [];
  const sent = challenges?.sent.filter((c) => isCurrent(c)) ?? [];
  const history = challenges
    ? [
        ...challenges.received.map((c) => ({ kind: "received" as const, ...c })),
        ...challenges.sent.map((c) => ({ kind: "sent" as const, ...c })),
      ]
        .filter((c) => !isCurrent(c))
        .sort(newestFirst)
    : [];

  function startNew() {
    if (step?.target === "new") setStage("making");
    navigate("/new");
  }
  const skip = () => setStage(step?.skipTo ?? "done");

  return (
    <main className="page">
      {step && <Spotlight step={step} onSkip={skip} />}
      <div className="heading">
        <h1>Your challenges</h1>
        <button className="button primary" data-tour="new" onClick={startNew}>New challenge</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {!challenges && !error && <p className="muted">Loading…</p>}
      {challenges && challenges.sent.length + challenges.received.length > 0 && <PushSetup prompt />}
      {challenges && challenges.requests.length > 0 && (
        <section aria-labelledby="requests">
          <h2 id="requests">Waiting for your answer</h2>
          <ul className="stack">
            {challenges.requests.map((c) => (
              <li key={c.id} className="card unread">
                <div className="heading"><h3>{c.title}</h3><span className="tag">From {c.sender}</span></div>
                <ChallengeDetails challenge={c} units={units} />
                <div className="actions">
                  <button className="button primary" data-tour="accept" onClick={() => navigate(`/i/${c.token}`)}>Accept…</button>
                  <button className="link" onClick={() => api.declineInvite(c.token).then(load, (err: Error) => setError(err.message))}>Decline</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {challenges && received.length > 0 && (
        <section aria-labelledby="received">
          <h2 id="received">For you</h2>
          <ul className="stack">
            {received.map((c) => (
              <ReceivedCard key={c.id} challenge={c} units={units} deliveryError={challenges.deliveryError} onChange={load} />
            ))}
          </ul>
        </section>
      )}
      {challenges && (
        <section aria-labelledby="sent">
          <h2 id="sent">Made by you</h2>
          {sent.length === 0 && (
            <p className="empty">
              {challenges.sent.length === 0
                ? "You haven't made a challenge yet. Your first one takes about a minute."
                : "Nothing open right now. Your earlier challenges are in History."}
            </p>
          )}
          <ul className="stack">
            {sent.map((c) => (
              <SentCard key={c.id} challenge={c} units={units} guided={c.id === firstToSend} onChange={load} />
            ))}
          </ul>
        </section>
      )}
      {challenges && history.length > 0 && (
        <details className="history">
          <summary><h2>History ({history.length})</h2></summary>
          <ul className="stack">
            {history.map((c) =>
              c.kind === "received" ? (
                <ReceivedCard key={c.id} challenge={c} units={units} deliveryError={challenges.deliveryError} onChange={load} />
              ) : (
                <SentCard key={c.id} challenge={c} units={units} onChange={load} />
              ),
            )}
          </ul>
        </details>
      )}
      <SharingSettings />
    </main>
  );
}
