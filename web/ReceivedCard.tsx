import { useState } from "react";
import { formatDue } from "../src/challenges/format.ts";
import { api, type Challenges, type ReceivedChallenge } from "./api.ts";
import { ChallengeDetails } from "./ChallengeDetails.tsx";
import { FreeSlotHelp } from "./FreeSlotHelp.tsx";

/** First in line but not in Hevy yet. */
export const isLoading = (c: ReceivedChallenge) => c.status === "queued" && c.place === 1;

const ENDED: Record<string, string> = {
  completed: "Done, every target hit",
  partial: "Done, partly hit",
  declined: "Declined",
  missed: "Missed",
  cancelled: "Cancelled",
};

type Props = {
  challenge: ReceivedChallenge;
  units: string;
  deliveryError: Challenges["deliveryError"];
  onChange: () => Promise<void>;
};

export function ReceivedCard({ challenge: c, units, deliveryError, onChange }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const open = c.status === "queued" || c.status === "active";

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
      await onChange();
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  }

  const tag =
    c.status === "active" && c.dueAt
      ? `Due ${formatDue(new Date(c.dueAt), Intl.DateTimeFormat().resolvedOptions().timeZone)}`
      : isLoading(c) ? (deliveryError === "full" ? "Needs a free routine" : "Up next") : c.status === "queued" ? `#${c.place} in your queue` : ENDED[c.status];

  return (
    <li className={open ? "card" : "card ended"}>
      <div className="heading"><div><h3>{c.title}</h3><p className="muted small">From {c.sender}</p></div><span className="tag">{tag}</span></div>
      {c.status === "active" && (
        <p className="where" data-tour="in-hevy">It's in Hevy. Open the 🎯 Challenges folder under your routines and start it from there.</p>
      )}
      {isLoading(c) && !deliveryError && <p className="where" role="status">Adding it to Hevy…</p>}
      {isLoading(c) && deliveryError === "full" && (
        <div className="where stack tight">
          <FreeSlotHelp />
          <div className="actions">
            <button className="button primary" disabled={busy} onClick={() => run(api.retryDelivery)}>Check again</button>
          </div>
        </div>
      )}
      {isLoading(c) && deliveryError === "hevy" && (
        <div className="actions">
          <p className="error">We couldn't add this to Hevy.</p>
          <button className="button" disabled={busy} onClick={() => run(api.retryDelivery)}>Try again</button>
        </div>
      )}
      {isLoading(c) && deliveryError === "reconnect" && (
        <div className="actions">
          <p className="error">Hevy is no longer connected, so we can't add this.</p>
          <a className="button" href="/auth/hevy/start">Connect Hevy again</a>
        </div>
      )}
      <ChallengeDetails challenge={c} units={units} />
      {error && <p className="error" role="alert">{error}</p>}
      {open && (
        <div className="actions">
          {c.status === "queued" && (c.place ?? 0) > 2 && (
            <button className="button" disabled={busy} onClick={() => run(() => api.doNext(c.id))}>Do this next</button>
          )}
          <button className="link" disabled={busy} onClick={() => confirm(`Decline "${c.title}"?${c.starter ? "" : ` ${c.sender} will see that you declined.`}`) && run(() => api.decline(c.id))}>Decline</button>
        </div>
      )}
    </li>
  );
}
