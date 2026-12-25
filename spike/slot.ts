// Phase 0 checks (b), (c), (d): the Path A "challenge slot".
// Usage:
//   npm run spike:slot -- <label> bc   create folder + slot routine, PUT different
//                                      exercises (b), PUT zero exercises (c), then
//                                      load a final challenge for (d).
//   npm run spike:slot -- <label> d    after you start + finish a workout FROM the
//                                      slot routine in the app: does it carry routine_id?
// Creates ONE routine and ONE folder permanently (the API has no DELETE for them).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, api, labelArg, saveFixture, type ApiResult } from "./lib.ts";

const label = labelArg();
const command = process.argv[3];
const stateFile = join(ROOT, ".secrets", `slot-${label}.json`);
type State = { routineId?: string; folderId?: number | string | null; finalTitle?: string };
const state: State = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, "utf8")) : {};
const save = () => writeFileSync(stateFile, JSON.stringify(state, null, 2));

async function call(name: string, method: string, path: string, body?: unknown): Promise<ApiResult> {
  const r = await api(label, method, path, body);
  saveFixture(label, name, { request: { method, path, body }, ...r });
  console.log(`\n${method} ${path} → ${r.status}`);
  console.log(JSON.stringify(r.body, null, 2).slice(0, 1500));
  return r;
}

/** Responses may be {routine:{...}}, {routine:[{...}]} or bare; normalise. */
function unwrap(body: any, key: string): any {
  const v = body?.[key] ?? body;
  return Array.isArray(v) ? v[0] : v;
}

const set = (weight_kg: number | null, reps: number) => ({
  type: "normal", weight_kg, reps, distance_meters: null, duration_seconds: null, custom_metric: null,
});
const exercise = (exercise_template_id: string, sets: ReturnType<typeof set>[]) => ({
  exercise_template_id, superset_id: null, rest_seconds: 90, notes: null, sets,
});

const BENCH = "79D0BB3A"; // Bench Press (Barbell)
const SQUAT = "D04AC939"; // Squat (Barbell)
const ABS = "B4F2FF72"; // Ab Scissors (reps only)

if (command === "bc") {
  if (state.routineId) throw new Error(`Slot already exists (${state.routineId}). Delete ${stateFile} to start over.`);

  const before = await call("slot-0-routines-before", "GET", "/v1/routines?page=1&pageSize=10");
  const count = (before.body as any)?.routines?.length ?? 0;
  if (count >= 4) throw new Error(`This account already has ${count} routines; use one with a free slot.`);

  // Folder
  const folder = await call("slot-1-post-folder", "POST", "/v1/routine_folders", { routine_folder: { title: "🎯 Challenges" } });
  state.folderId = folder.status < 300 ? unwrap(folder.body, "routine_folder")?.id ?? null : null;
  save();
  console.log(`Folder id: ${state.folderId}`);

  // Create the slot with challenge #1
  const created = await call("slot-2-post-routine", "POST", "/v1/routines", {
    routine: {
      title: "🎯 Spike: Ab Dare · due Sun",
      folder_id: state.folderId,
      notes: "Phase 0 spike, challenge #1",
      exercises: [exercise(ABS, [set(null, 20), set(null, 20)])],
    },
  });
  const routineId = unwrap(created.body, "routine")?.id;
  if (!routineId) throw new Error("Couldn't find the routine id in the POST response; see the fixture.");
  state.routineId = routineId;
  save();

  // (b) PUT different exercises: is the id unchanged?
  const putB = await call("slot-3-put-different-exercises", "PUT", `/v1/routines/${routineId}`, {
    routine: {
      title: "🎯 Spike: Bench Dare · due Mon",
      notes: "Phase 0 spike, challenge #2 (replaced via PUT)",
      exercises: [exercise(BENCH, [set(20, 10), set(20, 10), set(20, 10)])],
    },
  });
  const putBId = unwrap(putB.body, "routine")?.id;
  const afterB = await call("slot-4-get-after-put", "GET", `/v1/routines/${routineId}`);
  const list = await call("slot-5-routines-after-put", "GET", "/v1/routines?page=1&pageSize=10");
  const countAfter = (list.body as any)?.routines?.length;

  // (c) PUT zero exercises
  const putC = await call("slot-6-put-zero-exercises", "PUT", `/v1/routines/${routineId}`, {
    routine: { title: "✅ Done · idle", notes: "No active challenge", exercises: [] },
  });

  // Load the final challenge for (d)
  state.finalTitle = "🎯 Spike: Squat Dare · due Tue";
  const putFinal = await call("slot-7-put-final", "PUT", `/v1/routines/${routineId}`, {
    routine: {
      title: state.finalTitle,
      notes: "Phase 0 spike, challenge #3. Start a workout from this routine for check (d).",
      exercises: [exercise(SQUAT, [set(20, 5), set(20, 5)])],
    },
  });
  save();

  const afterBTemplate = unwrap(afterB.body, "routine")?.exercises?.[0]?.exercise_template_id;
  console.log("\n================ SUMMARY ================");
  console.log(`Folder created:            ${folder.status < 300 ? `yes (id ${state.folderId})` : `NO (${folder.status})`}`);
  console.log(`Routine created:           ${routineId}`);
  console.log(`(b) PUT status:            ${putB.status}; id in response: ${putBId ?? "(none)"}; same id: ${putBId ? putBId === routineId : "n/a"}`);
  console.log(`    GET after PUT:         ${afterB.status}; first exercise now ${afterBTemplate} (expected ${BENCH})`);
  console.log(`    Routine count:         ${count} before → ${countAfter} after (expect +1 only)`);
  console.log(`(c) PUT zero exercises:    ${putC.status} ${putC.status < 300 ? "ACCEPTED" : "REJECTED"}`);
  console.log(`Final load for (d):        ${putFinal.status}; title "${state.finalTitle}"`);
} else if (command === "d") {
  if (!state.routineId) throw new Error("Run `bc` first.");
  const r = await call("slot-8-workouts-for-d", "GET", "/v1/workouts?page=1&pageSize=5");
  const latest = (r.body as any)?.workouts?.[0];
  console.log("\n================ CHECK (d) ================");
  if (!latest) {
    console.log("No workouts found.");
  } else {
    console.log(`Latest workout: "${latest.title}" started ${latest.start_time}`);
    console.log(`routine_id:     ${latest.routine_id}`);
    console.log(`slot id:        ${state.routineId}`);
    console.log(latest.routine_id === state.routineId ? "✅ MATCH: (d) passes" : "❌ NO MATCH: check you started it from the slot routine");
  }
} else {
  console.log("Commands: bc | d");
}
