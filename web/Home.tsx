import { useCallback, useEffect, useState } from "react";
import { formatDue } from "../src/challenges/format.ts";
import { api, type Challenges, type SentChallenge } from "./api.ts";
import { ChallengeDetails } from "./ChallengeDetails.tsx";
import { PushSetup } from "./PushSetup.tsx";
import { ReceivedCard, isLoading } from "./ReceivedCard.tsx";
import { navigate } from "./router.ts";
import { SendButton } from "./SendButton.tsx";
import { SharingSettings } from "./SharingSettings.tsx";
import { Spotlight, type SpotlightStep } from "./Spotlight.tsx";
import { useTour, type TourStage } from "./tour.ts";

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

const needsLink = (c: SentChallenge) => c.status === "pending" && !c.sentTo;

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
                {needsLink(c) && <div data-tour={c.id === firstToSend ? "send" : undefined}><SendButton challenge={c} /></div>}
              </li>
            ))}
          </ul>
        </section>
      )}
      <SharingSettings />
    </main>
  );
}
