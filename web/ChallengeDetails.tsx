import { formatTargets, formatTimeLimit } from "../src/challenges/format.ts";
import type { ChallengeSpec } from "../src/challenges/metrics.ts";

type Props = { challenge: { message: string; spec: ChallengeSpec; dueInMinutes: number; dueAt?: string | null }; units: string };

export function ChallengeDetails({ challenge, units }: Props) {
  return (
    <>
      {challenge.message && <p className="message">{challenge.message}</p>}
      <ul className="targets">
        {challenge.spec.exercises.map((e) => (
          <li key={e.templateId}><span>{e.title}</span><span className="figure">{formatTargets(e, units)}</span></li>
        ))}
      </ul>
      {!challenge.dueAt && <p className="muted small">{formatTimeLimit(challenge.dueInMinutes)} to finish once it starts</p>}
    </>
  );
}
