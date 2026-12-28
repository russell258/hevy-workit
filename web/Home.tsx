import { useEffect, useState } from "react";
import { formatTargets } from "../src/challenges/format.ts";
import { api, type Challenge } from "./api.ts";
import { navigate } from "./router.ts";

export const days = (n: number) => (n === 1 ? "1 day" : `${n} days`);

export function Home({ units }: { units: string }) {
  const [challenges, setChallenges] = useState<Challenge[]>();
  const [error, setError] = useState("");

  useEffect(() => {
    api.challenges().then(setChallenges, (err: Error) => setError(err.message));
  }, []);

  return (
    <main className="page">
      <div className="heading">
        <h1>Your challenges</h1>
        <button className="button primary" onClick={() => navigate("/new")}>New challenge</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {!challenges && !error && <p className="muted">Loading…</p>}
      {challenges?.length === 0 && <p className="empty">You haven't made a challenge yet. Your first one takes about a minute.</p>}
      <ul className="stack">
        {challenges?.map((c) => (
          <li key={c.id} className="card">
            <div className="heading">
              <h2>{c.title}</h2>
              {c.status === "pending" && <span className="tag">Not sent yet</span>}
            </div>
            {c.message && <p className="message">{c.message}</p>}
            <ul className="targets">
              {c.spec.exercises.map((e) => (
                <li key={e.templateId}><span>{e.title}</span><span className="figure">{formatTargets(e, units)}</span></li>
              ))}
            </ul>
            <p className="muted small">{days(c.dueInDays)} to finish once it starts</p>
          </li>
        ))}
      </ul>
    </main>
  );
}
