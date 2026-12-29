import { useEffect, useState } from "react";
import { pushState, turnOffPush, turnOnPush, type PushState } from "./push.ts";

const DISMISSED = "push-prompt-dismissed";

/** On the home page (`prompt`) it only appears when there is something to do, and can be dismissed. */
export function PushSetup({ prompt = false }: { prompt?: boolean }) {
  const [state, setState] = useState<PushState>();
  const [dismissed, setDismissed] = useState(() => prompt && localStorage.getItem(DISMISSED) === "1");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    pushState().then(setState, () => setState("unsupported"));
  }, []);

  async function run(action: () => Promise<PushState>) {
    setBusy(true);
    setError("");
    try {
      setState(await action());
    } catch {
      setError("That didn't work. Please try again.");
    }
    setBusy(false);
  }

  if (!state || dismissed || (prompt && state !== "off" && state !== "needs_install")) return null;
  const dismiss = prompt && (
    <button className="link" onClick={() => { localStorage.setItem(DISMISSED, "1"); setDismissed(true); }}>Not now</button>
  );

  return (
    <section className="card" aria-label="Notifications">
      {state === "off" && (
        <>
          <p>Get a notification when a challenge arrives, is due soon, or is finished.</p>
          <div className="actions">
            <button className="button primary" disabled={busy} onClick={() => run(turnOnPush)}>Turn on notifications</button>
            {dismiss}
          </div>
        </>
      )}
      {state === "on" && (
        <div className="setting">
          <p>Notifications are on for this device.</p>
          <button className="link" disabled={busy} onClick={() => run(turnOffPush)}>Turn off</button>
        </div>
      )}
      {state === "needs_install" && (
        <>
          <p><strong>To get notifications on iPhone, add this app to your Home Screen:</strong></p>
          <ol className="bullets">
            <li>Open this page in Safari and tap Share.</li>
            <li>Choose <strong>Add to Home Screen</strong>.</li>
            <li>Open the app from your Home Screen, log in, and turn on notifications.</li>
          </ol>
          {dismiss && <div className="actions">{dismiss}</div>}
        </>
      )}
      {state === "blocked" && <p>Notifications are blocked. Allow them for this site in your browser or phone settings, then reload.</p>}
      {state === "unsupported" && <p>This browser can't show notifications. Your updates still appear here.</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}
