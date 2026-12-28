import { useEffect, useState } from "react";
import type { Sharing } from "../src/challenges/metrics.ts";
import { api, type SharingWith } from "./api.ts";

export function SharingSettings() {
  const [people, setPeople] = useState<SharingWith[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api.sharing().then(setPeople, (err: Error) => setError(err.message));
  }, []);

  async function change(pairId: string, sharing: Sharing) {
    setError("");
    try {
      await api.setSharing(pairId, sharing);
      setPeople((all) => all.map((p) => (p.pairId === pairId ? { ...p, sharing } : p)));
    } catch (err) {
      setError(`Not saved. ${(err as Error).message}`);
    }
  }

  if (people.length === 0 && !error) return null;
  return (
    <section aria-labelledby="sharing">
      <h2 id="sharing">Who sees your results</h2>
      {error && <p className="error" role="alert">{error}</p>}
      <ul className="card">
        {people.map((p) => (
          <li key={p.pairId}>
            <label className="setting">
              {p.sender}
              <select value={p.sharing} onChange={(e) => change(p.pairId, e.target.value as Sharing)}>
                <option value="summary">Hit or missed</option>
                <option value="detailed">Plus sets and weights</option>
                <option value="none">Nothing</option>
              </select>
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}
