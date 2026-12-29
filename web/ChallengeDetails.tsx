import { formatSet, formatTargets, formatTimeLimit } from "../src/challenges/format.ts";
import type { ChallengeResult, ChallengeSpec, Outcome } from "../src/challenges/metrics.ts";

type Props = {
  challenge: {
    message: string;
    spec: ChallengeSpec;
    dueInMinutes: number;
    dueAt?: string | null;
    result?: ChallengeResult | null;
  };
  units: string;
};

const OUTCOMES: Record<Outcome, string> = { hit: "✓ Hit", partly: "◐ Partly hit", missed: "✕ Missed" };

export function ChallengeDetails({ challenge, units }: Props) {
  const results = new Map(challenge.result?.exercises.map((r) => [r.templateId, r]));
  return (
    <>
      {challenge.message && <p className="message">{challenge.message}</p>}
      <ul className="targets">
        {challenge.spec.exercises.map((e) => {
          const result = results.get(e.templateId);
          return (
            <li key={e.templateId}>
              <span>
                {e.title}
                {result && <small className={`outcome ${result.outcome}`}>{OUTCOMES[result.outcome]}</small>}
              </span>
              <span className="figure">
                {formatTargets(e, units)}
                {result?.sets && result.sets.length > 0 && (
                  <small>Did {result.sets.map((s) => formatSet(s, units)).filter(Boolean).join(", ")}</small>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {!challenge.dueAt && <p className="muted small">{formatTimeLimit(challenge.dueInMinutes)} to finish once it starts</p>}
    </>
  );
}
