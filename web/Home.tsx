import { useEffect, useState } from "react";
import { api, type Challenges } from "./api.ts";
import { ChallengeDetails } from "./ChallengeDetails.tsx";
import { navigate } from "./router.ts";
import { SendButton } from "./SendButton.tsx";
import { SharingSettings } from "./SharingSettings.tsx";

export function Home({ units }: { units: string }) {
  const [challenges, setChallenges] = useState<Challenges>();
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
      {challenges && challenges.received.length > 0 && (
        <section aria-labelledby="received">
          <h2 id="received">For you</h2>
          <ul className="stack">
            {challenges.received.map((c) => (
              <li key={c.id} className="card">
                <div className="heading"><h3>{c.title}</h3><span className="tag">From {c.sender}</span></div>
                <ChallengeDetails challenge={c} units={units} />
              </li>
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
                  <span className="tag">{c.recipient ? `Accepted by ${c.recipient}` : "Not accepted yet"}</span>
                </div>
                <ChallengeDetails challenge={c} units={units} />
                {c.status === "pending" && <SendButton challenge={c} />}
              </li>
            ))}
          </ul>
        </section>
      )}
      <SharingSettings />
    </main>
  );
}
