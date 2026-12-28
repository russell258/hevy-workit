import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { Exercise } from "../src/challenges/metrics.ts";
import { api } from "./api.ts";

const label = (key: string) => (key.charAt(0).toUpperCase() + key.slice(1)).replaceAll("_", " ");

export const describe = (e: Exercise) =>
  [label(e.muscle), e.equipment !== "none" && label(e.equipment)].filter(Boolean).join(" · ");

type Props = { chosenIds: Set<string>; onPick: (exercise: Exercise) => void; onClose: () => void };

export function ExercisePicker({ chosenIds, onPick, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [exercises, setExercises] = useState<Exercise[]>();
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [muscle, setMuscle] = useState("");
  const search = useDeferredValue(query);

  const load = () => {
    setError("");
    api.exercises().then(setExercises, (err: Error) => setError(err.message));
  };
  useEffect(() => {
    dialog.current?.showModal();
    load();
  }, []);

  const muscles = useMemo(() => [...new Set(exercises?.map((e) => e.muscle))].sort(), [exercises]);
  const matches = useMemo(() => {
    const words = search.toLowerCase().split(/\s+/).filter(Boolean);
    const startsWithSearch = (e: Exercise) => Number(e.title.toLowerCase().startsWith(words[0] ?? ""));
    return exercises
      ?.filter(
        (e) =>
          (!muscle || e.muscle === muscle) &&
          words.every((w) => `${e.title} ${describe(e)}`.toLowerCase().includes(w)),
      )
      .sort((a, b) => startsWithSearch(b) - startsWithSearch(a));
  }, [exercises, search, muscle]);

  return (
    <dialog ref={dialog} className="picker" aria-label="Add an exercise" onClose={onClose}>
      <div className="picker-head">
        <div className="heading">
          <h2>Add an exercise</h2>
          <button type="button" className="link" onClick={() => dialog.current?.close()}>Close</button>
        </div>
        <div className="row">
          <input type="search" autoFocus aria-label="Search exercises" placeholder="Search, e.g. bench press" value={query} onChange={(e) => setQuery(e.target.value)} />
          <select aria-label="Muscle group" value={muscle} onChange={(e) => setMuscle(e.target.value)}>
            <option value="">All muscles</option>
            {muscles.map((m) => <option key={m} value={m}>{label(m)}</option>)}
          </select>
        </div>
      </div>
      {error && (
        <div className="picker-note">
          <p className="error" role="alert">{error}</p>
          <button type="button" className="button" onClick={load}>Try again</button>
        </div>
      )}
      {!exercises && !error && <p className="picker-note muted">Loading Hevy's exercises…</p>}
      {matches?.length === 0 && <p className="picker-note muted">No exercises match. Try fewer words or another muscle.</p>}
      <ul className="picker-list">
        {matches?.map((e) => (
          <li key={e.id}>
            <button type="button" disabled={chosenIds.has(e.id)} onClick={() => { onPick(e); dialog.current?.close(); }}>
              {e.thumbnailUrl ? <img src={e.thumbnailUrl} alt="" loading="lazy" width="44" height="44" referrerPolicy="no-referrer" /> : <span className="no-image" />}
              <span><strong>{e.title}</strong><small>{chosenIds.has(e.id) ? "Already added" : describe(e)}</small></span>
            </button>
          </li>
        ))}
      </ul>
    </dialog>
  );
}
