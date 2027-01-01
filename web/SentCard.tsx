import { useState } from "react";
import { formatDue } from "../src/challenges/format.ts";
import { api, type SentChallenge } from "./api.ts";
import { ChallengeDetails } from "./ChallengeDetails.tsx";
import { SendButton } from "./SendButton.tsx";

const localDue = (dueAt: string) => formatDue(new Date(dueAt), Intl.DateTimeFormat().resolvedOptions().timeZone);

export const needsLink = (c: SentChallenge) => c.status === "pending" && !c.sentTo;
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

type Props = {
  challenge: SentChallenge;
  units: string;
  /** The first-time guide points at this card's send button. */
  guided?: boolean;
  onChange: () => Promise<void>;
};

export function SentCard({ challenge: c, units, guided, onChange }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const open = ["pending", "queued", "active"].includes(c.status);

  async function remove() {
    const effect = c.sentTo ? `${c.sentTo} won't be able to accept it any more.` : "Its invite link will stop working.";
    if (!confirm(`Delete "${c.title}"? ${effect}`)) return;
    setBusy(true);
    setError("");
    try {
      await api.deleteChallenge(c.id);
    } catch (err) {
      setError((err as Error).message);
    }
    await onChange();
    setBusy(false);
  }

  return (
    <li className={open ? "card" : "card ended"}>
      <div className="heading">
        <h3>{c.title}</h3>
        <span className="tag">{sentStatus(c)}</span>
      </div>
      <ChallengeDetails challenge={c} units={units} />
      {c.dueAt && c.status === "active" && <p className="small">Due {localDue(c.dueAt)}</p>}
      {c.completedAt && <p className="small">Finished {localDue(c.completedAt)}</p>}
      {needsLink(c) && <div data-tour={guided ? "send" : undefined}><SendButton challenge={c} /></div>}
      {error && <p className="error" role="alert">{error}</p>}
      {c.status === "pending" && (
        <div className="actions">
          <button className="link" disabled={busy} onClick={remove}>Delete</button>
        </div>
      )}
    </li>
  );
}
