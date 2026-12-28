const API_BASE = "https://api.hevyapp.com";

export class HevyApiError extends Error {
  constructor(
    readonly status: number,
    path: string,
  ) {
    super(`Hevy API ${path} returned HTTP ${status}`);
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

export type HevyClient = ReturnType<typeof createHevyClient>;

export function createHevyClient(fetchFn: typeof fetch = fetch) {
  async function get(accessToken: string, path: string): Promise<unknown> {
    const res = await fetchFn(API_BASE + path, {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new HevyApiError(res.status, path);
    return res.json();
  }

  return {
    async getUserInfo(accessToken: string): Promise<HevyUser> {
      const { data } = (await get(accessToken, "/v1/user/info")) as {
        data: { id: string; username: string; weight_unit: string; is_pro: boolean };
      };
      return { id: data.id, username: data.username, weightUnit: data.weight_unit, isPro: data.is_pro };
    },
    getWorkout: async (accessToken: string, workoutId: string) =>
      (await get(accessToken, `/v1/workouts/${encodeURIComponent(workoutId)}`)) as HevyWorkout,
  };
}
