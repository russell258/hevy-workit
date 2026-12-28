import { formatTimeLimit } from "../src/challenges/format.ts";
import { Wheel } from "./Wheel.tsx";

const DAY = 24 * 60;

export function TimeLimit({ minutes, onChange }: { minutes: number; onChange: (minutes: number) => void }) {
  const d = Math.floor(minutes / DAY);
  const h = Math.floor((minutes % DAY) / 60);
  const m = minutes % 60;
  const update = (next: { d?: number; h?: number; m?: number }) =>
    onChange((next.d ?? d) * DAY + (next.h ?? h) * 60 + (next.m ?? m));

  return (
    <fieldset>
      <legend>Time to finish</legend>
      <div className="wheels">
        <Wheel label="Days" max={30} value={d} onChange={(value) => update({ d: value })} />
        <Wheel label="Hours" max={23} value={h} onChange={(value) => update({ h: value })} />
        <Wheel label="Minutes" max={59} value={m} onChange={(value) => update({ m: value })} />
      </div>
      <p aria-live="polite">{minutes ? <>Your friend gets <strong>{formatTimeLimit(minutes)}</strong>.</> : "Choose how long your friend gets."}</p>
      <p className="muted small">The clock starts when the challenge becomes active for them.</p>
    </fieldset>
  );
}
