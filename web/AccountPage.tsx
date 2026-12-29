import { useState } from "react";
import { api } from "./api.ts";
import { turnOffPush } from "./push.ts";

type Props = { username: string; onLogOut: () => void; onDeleted: () => void };

export function AccountPage({ username, onLogOut, onDeleted }: Props) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [deleted, setDeleted] = useState<{ routineEmptied: boolean }>();

  async function remove() {
    setBusy(true);
    setError("");
    await turnOffPush().catch(() => {});
    try {
      setDeleted(await api.deleteAccount());
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  if (deleted) {
    return (
      <main className="page">
        <h1>Your data is deleted</h1>
        <p>Two things only you can do, both in the Hevy app:</p>
        <ul className="bullets">
          <li>Remove this app under <strong>Apps and AI plugins</strong>.</li>
          <li>
            Delete the 🎯 Challenges folder and its routine, if you have one.
            {!deleted.routineEmptied && " We couldn't reach Hevy to empty it, so it may still show your last challenge."}
          </li>
        </ul>
        <div className="actions"><button className="button" onClick={onDeleted}>Done</button></div>
      </main>
    );
  }

  return (
    <main className="page">
      <h1>Account</h1>
      <section className="card">
        <p>Connected to Hevy as <strong>{username}</strong>.</p>
        <div className="actions"><button className="button" onClick={onLogOut}>Log out</button></div>
      </section>
      <section aria-labelledby="delete">
        <h2 id="delete">Disconnect and delete your data</h2>
        <p>This deletes your account here and everything in it straight away. It can't be undone.</p>
        {!asking && <div className="actions"><button className="button" onClick={() => setAsking(true)}>Delete my data…</button></div>}
        {asking && (
          <div className="card">
            <ul className="bullets">
              <li>Challenges you made disappear, also for the friends you sent them to.</li>
              <li>Results of challenges you did disappear, also for the friends who sent them.</li>
              <li>Your workouts and your own routines in Hevy aren't touched.</li>
            </ul>
            {error && <p className="error" role="alert">{error}</p>}
            <div className="actions">
              <button className="button danger" disabled={busy} onClick={remove}>{busy ? "Deleting…" : "Delete everything"}</button>
              <button className="button" disabled={busy} onClick={() => setAsking(false)}>Keep my account</button>
            </div>
          </div>
        )}
      </section>
      <p><a href="/privacy">Privacy</a></p>
    </main>
  );
}
