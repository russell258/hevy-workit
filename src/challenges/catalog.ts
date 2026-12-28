import type { HevyClient } from "../hevy/client.ts";
import { isExerciseType, type Exercise } from "./metrics.ts";

const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export type ExerciseCatalog = ReturnType<typeof createExerciseCatalog>;

/** Built-in exercises are the same for everyone, so one copy is shared. Custom ones are private and never cached. */
export function createExerciseCatalog(hevy: Pick<HevyClient, "listExerciseTemplates">) {
  let cached: { exercises: Exercise[]; loadedAt: number } | null = null;

  return {
    async get(getAccessToken: () => Promise<string>): Promise<Exercise[]> {
      if (cached && Date.now() - cached.loadedAt < MAX_AGE_MS) return cached.exercises;
      const templates = await hevy.listExerciseTemplates(await getAccessToken());
      const exercises = templates.flatMap((t): Exercise[] =>
        !t.is_custom && isExerciseType(t.type)
          ? [
              {
                id: t.id,
                title: t.title,
                type: t.type,
                muscle: t.primary_muscle_group,
                equipment: t.equipment,
                thumbnailUrl: t.thumbnail_url,
              },
            ]
          : [],
      );
      cached = { exercises, loadedAt: Date.now() };
      return exercises;
    },
  };
}
