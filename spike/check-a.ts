// Phase 0 check (a): what does POST /v1/routines return on a free account at 4/4?
// Usage: npm run spike:check-a -- <label>
// Expected: 403 {"error":"routine-limit-exceeded"}. If it unexpectedly succeeds, a
// 5th routine titled "🎯 Spike test (delete me)" is created: delete it in the app.
import { api, labelArg, saveFixture } from "./lib.ts";

const label = labelArg();

const before = await api(label, "GET", "/v1/routines?page=1&pageSize=10");
const count = (before.body as any)?.routines?.length;
console.log(`Routines before: ${count} (page_count ${(before.body as any)?.page_count})`);

// Body shape mirrors the routine objects GET returns (minus read-only fields).
const body = {
  routine: {
    title: "🎯 Spike test (delete me)",
    folder_id: null,
    notes: "Created by the hevy-workit Phase 0 spike.",
    exercises: [
      {
        exercise_template_id: "B4F2FF72", // Ab Scissors (built-in, reps_only)
        superset_id: null,
        rest_seconds: 60,
        notes: null,
        sets: [{ type: "normal", weight_kg: null, reps: 10, distance_meters: null, duration_seconds: null, custom_metric: null }],
      },
    ],
  },
};

const result = await api(label, "POST", "/v1/routines", body);
const file = saveFixture(label, "check-a-post-routine", { request: { method: "POST", path: "/v1/routines", body }, ...result });

console.log(`POST /v1/routines → ${result.status}`);
console.log(JSON.stringify(result.body, null, 2));
console.log(`Saved: ${file}`);
if (result.status < 300) console.log("\n⚠️  It was ACCEPTED: delete '🎯 Spike test (delete me)' in the Hevy app.");
