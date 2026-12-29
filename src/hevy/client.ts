const API_BASE = "https://api.hevyapp.com";

export class HevyApiError extends Error {
  constructor(
    readonly status: number,
    path: string,
    readonly code?: string,
  ) {
    super(`Hevy API ${path} returned HTTP ${status}${code ? ` (${code})` : ""}`);
  }
}

export type HevyUser = { id: string; username: string; weightUnit: string; isPro: boolean };

export type HevySet = {
  type: string;
  weight_kg: number | null;
  reps: number | null;
  distance_meters: number | null;
  duration_seconds: number | null;
};

export type HevyWorkout = {
  id: string;
  title: string;
  routine_id: string | null;
  start_time: string;
  end_time: string;
  exercises: { exercise_template_id: string; title: string; sets: HevySet[] }[];
};

export type HevyExerciseTemplate = {
  id: string;
  title: string;
  type: string;
  primary_muscle_group: string;
  equipment: string;
  is_custom: boolean;
  thumbnail_url: string | null;
};

export type HevyRoutineInput = {
  title: string;
  notes: string;
  exercises: {
    exercise_template_id: string;
    superset_id: null;
    rest_seconds: number;
    notes: string | null;
    sets: {
      type: "normal";
      weight_kg: number | null;
      reps: number | null;
      distance_meters: number | null;
      duration_seconds: number | null;
      custom_metric: null;
    }[];
  }[];
};

type HevyFolder = { id: number; title: string };

export type HevyClient = ReturnType<typeof createHevyClient>;

export function createHevyClient(fetchFn: typeof fetch = fetch) {
  async function request(accessToken: string, method: string, path: string, body?: unknown): Promise<unknown> {
    const res = await fetchFn(API_BASE + path, {
      method,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      const { error } = ((await res.json().catch(() => null)) ?? {}) as { error?: unknown };
      throw new HevyApiError(res.status, path, typeof error === "string" ? error.slice(0, 200) : undefined);
    }
    return res.json();
  }
  const get = (accessToken: string, path: string) => request(accessToken, "GET", path);

  return {
    async getUserInfo(accessToken: string): Promise<HevyUser> {
      const { data } = (await get(accessToken, "/v1/user/info")) as {
        data: { id: string; username: string; weight_unit: string; is_pro: boolean };
      };
      return { id: data.id, username: data.username, weightUnit: data.weight_unit, isPro: data.is_pro };
    },
    async listExerciseTemplates(accessToken: string): Promise<HevyExerciseTemplate[]> {
      const page = async (n: number) =>
        (await get(accessToken, `/v1/exercise_templates?page=${n}&pageSize=100`)) as {
          page_count: number;
          exercise_templates: HevyExerciseTemplate[];
        };
      const first = await page(1);
      const rest = await Promise.all(Array.from({ length: first.page_count - 1 }, (_, i) => page(i + 2)));
      return [first, ...rest].flatMap((p) => p.exercise_templates);
    },
    /** Capped at 10, which is enough to tell whether a free account has room. */
    async countRoutines(accessToken: string): Promise<number> {
      const { routines } = (await get(accessToken, "/v1/routines?page=1&pageSize=10")) as { routines: unknown[] };
      return routines.length;
    },
    async routineExists(accessToken: string, id: string): Promise<boolean> {
      try {
        await get(accessToken, `/v1/routines/${encodeURIComponent(id)}`);
        return true;
      } catch (err) {
        if (err instanceof HevyApiError && err.status === 404) return false;
        throw err;
      }
    },
    async createRoutine(accessToken: string, folderId: number | null, routine: HevyRoutineInput): Promise<string> {
      const res = (await request(accessToken, "POST", "/v1/routines", {
        routine: { ...routine, folder_id: folderId },
      })) as { routine: { id: string } };
      return res.routine.id;
    },
    async updateRoutine(accessToken: string, id: string, routine: HevyRoutineInput): Promise<void> {
      await request(accessToken, "PUT", `/v1/routines/${encodeURIComponent(id)}`, { routine });
    },
    async findOrCreateFolder(accessToken: string, title: string): Promise<number> {
      for (let page = 1, pages = 1; page <= pages; page++) {
        const list = (await get(accessToken, `/v1/routine_folders?page=${page}&pageSize=10`)) as {
          page_count: number;
          routine_folders: HevyFolder[];
        };
        const found = list.routine_folders.find((f) => f.title === title);
        if (found) return found.id;
        pages = list.page_count;
      }
      const created = (await request(accessToken, "POST", "/v1/routine_folders", { routine_folder: { title } })) as {
        routine_folder: HevyFolder;
      };
      return created.routine_folder.id;
    },
    getWorkout: async (accessToken: string, workoutId: string) =>
      (await get(accessToken, `/v1/workouts/${encodeURIComponent(workoutId)}`)) as HevyWorkout,
  };
}
