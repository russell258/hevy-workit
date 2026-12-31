import { useEffect, useState, type FormEvent } from "react";
import { toKg, usesPounds } from "../src/challenges/format.ts";
import { EXERCISE_TYPES, LIMITS, targetsProblem, type Exercise, type Friend, type Metric } from "../src/challenges/metrics.ts";
import { api, type NewChallenge } from "./api.ts";
import { ExercisePicker, describe } from "./ExercisePicker.tsx";
import { navigate } from "./router.ts";
import { Spotlight, type SpotlightStep } from "./Spotlight.tsx";
import { TimeLimit } from "./TimeLimit.tsx";
import { useTour } from "./tour.ts";

type Field = "sets" | "reps" | "weight" | "minutes" | "seconds" | "distance";
type Draft = { exercise: Exercise; values: Record<Field, string> };

const EMPTY = { reps: "", weight: "", minutes: "", seconds: "", distance: "" };

const usesKm = (e: Exercise) => e.type === "distance_duration";

function readNumber(text: string, name: string): number | undefined {
  if (!text.trim()) return undefined;
  const value = Number(text.replace(",", "."));
  if (!Number.isFinite(value) || value < 0) throw new Error(`"${text}" isn't a valid number for ${name}`);
  return value;
}

function readWhole(text: string, name: string, max: number): number | undefined {
  const value = readNumber(text, name);
  if (value !== undefined && (!Number.isInteger(value) || value < 1 || value > max)) {
    throw new Error(`${name} must be a whole number from 1 to ${max}`);
  }
  return value;
}

function toTargets({ exercise, values }: Draft, units: string): NewChallenge["exercises"][number] {
  let problem: string | null;
  try {
    const sets = readWhole(values.sets, "sets", LIMITS.sets);
    if (!sets) throw new Error("sets are missing");
    const weight = readNumber(values.weight, "weight");
    const distance = readNumber(values.distance, "distance");
    const duration = Math.round((readNumber(values.minutes, "minutes") ?? 0) * 60 + (readNumber(values.seconds, "seconds") ?? 0));
    const targets = {
      reps: readWhole(values.reps, "reps", LIMITS.reps),
      weightKg: weight ? toKg(weight, units) : undefined,
      distanceMeters: distance ? distance * (usesKm(exercise) ? 1000 : 1) : undefined,
      durationSeconds: duration || undefined,
    };
    problem = targetsProblem(exercise.type, targets);
    if (!problem) return { templateId: exercise.id, sets, ...targets };
  } catch (err) {
    throw new Error(`${exercise.title}: ${(err as Error).message}`);
  }
  throw new Error(`${exercise.title} ${problem}`);
}

const GUIDE = ["name", "exercise", "targets", "time", "save"] as const;

export function NewChallengePage({ userId, units }: { userId: string; units: string }) {
  const [stage, setStage] = useTour(userId);
  const [at, setAt] = useState(0);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [dueInMinutes, setDueInMinutes] = useState(7 * 24 * 60);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [picking, setPicking] = useState(false);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [toUserId, setToUserId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    // Without the list a link still works.
    api.friends().then(setFriends, () => {});
  }, []);

  const add = (exercise: Exercise) => {
    setDrafts((all) => [...all, { exercise, values: { ...EMPTY, sets: usesKm(exercise) ? "1" : "3" } }]);
    if (GUIDE[at] === "exercise") setAt(at + 1);
  };
  const change = (id: string, field: Field, value: string) =>
    setDrafts((all) => all.map((d) => (d.exercise.id === id ? { ...d, values: { ...d.values, [field]: value } } : d)));

  const targetsReady = () => {
    try {
      return drafts.map((d) => toTargets(d, units)).length > 0;
    } catch {
      return false;
    }
  };
  const next = (ready: boolean) => ({ label: "Next", disabled: !ready, onClick: () => setAt(at + 1) });
  const steps: Record<(typeof GUIDE)[number], SpotlightStep> = {
    name: { target: "name", title: "Give it a name", text: "Something your friend can't resist.", next: next(Boolean(title.trim())) },
    exercise: { target: "exercise", title: "Pick an exercise", text: "Choose from Hevy's own list. You can add more later." },
    targets: { target: "targets", title: "Set the target", text: "This is what your friend has to reach. Weight can stay empty: then any weight counts.", next: next(targetsReady()) },
    time: { target: "time", title: "Set the time limit", text: "A week is a good start. The clock only starts when it's in your friend's Hevy.", next: next(dueInMinutes > 0) },
    save: { target: "save", title: "Save it", text: "Next you'll get a link to send." },
  };
  // After an error they need to see the whole form.
  const step = stage === "making" && !picking && !error ? steps[GUIDE[at]!] : null;

  async function save(event: FormEvent) {
    event.preventDefault();
    // Enter in a field submits the form, which is too early while the guide is still going.
    if (step && step.target !== "save") {
      if (step.next && !step.next.disabled) step.next.onClick();
      return;
    }
    setError("");
    try {
      if (!title.trim()) throw new Error("Give your challenge a name");
      if (drafts.length === 0) throw new Error("Add at least one exercise");
      if (!dueInMinutes) throw new Error("Choose how long your friend gets to finish");
      const exercises = drafts.map((d) => toTargets(d, units));
      setSaving(true);
      await api.createChallenge({ toUserId: toUserId || undefined, title, message, dueInMinutes, exercises });
      if (stage === "making") setStage(toUserId ? "done" : "sending");
      navigate("/");
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  }

  return (
    <main className="page">
      {step && <Spotlight step={step} onSkip={() => setStage("done")} />}
      <h1>New challenge</h1>
      <form className="stack" onSubmit={save} noValidate>
        <label data-tour="name">
          Name
          <input value={title} maxLength={LIMITS.title} placeholder="Leg Day Dare" onChange={(e) => setTitle(e.target.value)} />
        </label>

        <section aria-labelledby="exercises">
          <h2 id="exercises">Exercises</h2>
          <ul className="stack">
            {drafts.map((d) => (
              <li key={d.exercise.id} className="card">
                <div className="heading">
                  <div><h3>{d.exercise.title}</h3><p className="muted small">{describe(d.exercise)}</p></div>
                  <button type="button" className="link" aria-label={`Remove ${d.exercise.title}`} onClick={() => setDrafts((all) => all.filter((x) => x !== d))}>Remove</button>
                </div>
                <TargetFields tour={d === drafts[0]} draft={d} units={units} onChange={(field, value) => change(d.exercise.id, field, value)} />
              </li>
            ))}
          </ul>
          {drafts.length < LIMITS.exercises && (
            <button type="button" className="button add" data-tour="exercise" onClick={() => setPicking(true)}>Add an exercise</button>
          )}
        </section>

        <label>
          Message <span className="muted">(optional)</span>
          <textarea rows={3} value={message} maxLength={LIMITS.message} placeholder="Bet you can't finish this" onChange={(e) => setMessage(e.target.value)} />
        </label>

        <div data-tour="time"><TimeLimit minutes={dueInMinutes} onChange={setDueInMinutes} /></div>

        {friends.length > 0 && (
          <label>
            Send to
            <select value={toUserId} onChange={(e) => setToUserId(e.target.value)}>
              <option value="">Someone new, with a link</option>
              {friends.map((f) => <option key={f.id} value={f.id}>{f.username}</option>)}
            </select>
          </label>
        )}

        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions">
          <button className="button primary" data-tour="save" disabled={saving}>{saving ? "Saving…" : toUserId ? "Send challenge" : "Save challenge"}</button>
          <button type="button" className="button" onClick={() => navigate("/")}>Cancel</button>
        </div>
      </form>
      {picking && <ExercisePicker chosenIds={new Set(drafts.map((d) => d.exercise.id))} onPick={add} onClose={() => setPicking(false)} />}
    </main>
  );
}

type TargetFieldsProps = { tour: boolean; draft: Draft; units: string; onChange: (field: Field, value: string) => void };

function TargetFields({ tour, draft, units, onChange }: TargetFieldsProps) {
  const { exercise, values } = draft;
  const metrics: Metric[] = EXERCISE_TYPES[exercise.type].metrics;
  const unit = usesPounds(units) ? "lb" : "kg";
  const weightLabel = { bodyweight_weighted: "Added", bodyweight_assisted: "Max assist" }[exercise.type as string] ?? "Weight";
  const field = (name: Field, text: string, placeholder = "") => (
    <label key={name}>
      {text}
      <input inputMode="decimal" autoComplete="off" value={values[name]} placeholder={placeholder} onChange={(e) => onChange(name, e.target.value)} />
    </label>
  );

  return (
    <div className="fields" data-tour={tour ? "targets" : undefined}>
      {field("sets", "Sets")}
      {metrics.includes("reps") && field("reps", "Reps")}
      {metrics.includes("distanceMeters") && field("distance", usesKm(exercise) ? "Distance (km)" : "Distance (m)", usesKm(exercise) ? "any" : "")}
      {metrics.includes("durationSeconds") && field("minutes", "Minutes", usesKm(exercise) ? "any" : "")}
      {metrics.includes("durationSeconds") && field("seconds", "Seconds")}
      {metrics.includes("weightKg") && field("weight", `${weightLabel} (${unit})`, "any")}
    </div>
  );
}
