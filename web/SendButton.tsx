import { useState } from "react";
import { api, type SentChallenge } from "./api.ts";

export function SendButton({ challenge }: { challenge: SentChallenge }) {
  const [invite, setInvite] = useState(challenge.invite);
  const [note, setNote] = useState("");
  const usable = invite && Date.parse(invite.expiresAt) > Date.now();
  const url = usable ? `${location.origin}/i/${invite.token}` : "";

  async function renew() {
    try {
      setInvite(await api.renewInvite(challenge.id));
      setNote("New link ready. It works for 14 days.");
    } catch (err) {
      setNote((err as Error).message);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setNote("Link copied. Paste it to your friend.");
    } catch {
      setNote(`Copy this link: ${url}`);
    }
  }

  // A cancelled share sheet rejects too, and needs no message.
  const share = () => navigator.share({ text: `I challenge you: ${challenge.title}`, url }).catch(() => {});

  return (
    <div className="stack tight">
      {usable ? (
        <div className="actions">
          {"share" in navigator && <button className="button primary" onClick={share}>Send to a friend</button>}
          <button className={"share" in navigator ? "button" : "button primary"} onClick={copy}>Copy invite link</button>
        </div>
      ) : (
        <div className="actions"><button className="button" onClick={renew}>Create a new link</button></div>
      )}
      <p className="muted small" role="status">
        {note || (usable ? "The first friend to accept takes this challenge." : "The old link has expired.")}
      </p>
    </div>
  );
}
