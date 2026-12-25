// Phase 0 step 1: READ-ONLY snapshot of one account. Changes nothing in Hevy.
// Usage: npm run spike:snapshot -- <label>
// Saves real (redacted) responses to fixtures/<label>/ so step 2 can build
// write requests from real shapes. Covers check (g): Pro status in user/info.
import { relative } from "node:path";
import { ROOT, api, labelArg, saveFixture } from "./lib.ts";

const label = labelArg();

const calls: Array<[name: string, path: string]> = [
  ["user-info", "/v1/user/info"],
  ["routines", "/v1/routines?page=1&pageSize=10"],
  ["routine-folders", "/v1/routine_folders?page=1&pageSize=10"],
  ["workouts", "/v1/workouts?page=1&pageSize=5"],
  ["exercise-templates", "/v1/exercise_templates?page=1&pageSize=20"],
  ["pinned-notes", "/v1/pinned_notes"],
];

let failures = 0;
for (const [name, path] of calls) {
  const result = await api(label, "GET", path);
  const file = saveFixture(label, name, { request: `GET ${path}`, ...result });
  if (result.status >= 400) failures++;
  console.log(`${result.status}  GET ${path.padEnd(45)} → ${relative(ROOT, file)}`);
}

console.log(failures ? `\n${failures} call(s) failed. The error bodies are saved in the files above.` : "\nAll calls succeeded.");
console.log("Tell Claude it's done; it will read the fixtures (tokens are already redacted).");
