// Phase 0 checks (e)/(f): pinned notes via the API.
// Usage:
//   npm run spike:notes -- <label> list
//   npm run spike:notes -- <label> create <exerciseTemplateId>
//   npm run spike:notes -- <label> cleanup          (deletes ONLY notes this script created)
// Ids of notes we create are tracked in .secrets/notes-<label>.json so cleanup
// can never touch a note the user made.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, api, labelArg, saveFixture } from "./lib.ts";

const label = labelArg();
const [command, templateId] = process.argv.slice(3);
const trackFile = join(ROOT, ".secrets", `notes-${label}.json`);
const tracked: string[] = existsSync(trackFile) ? JSON.parse(readFileSync(trackFile, "utf8")) : [];
const track = () => writeFileSync(trackFile, JSON.stringify(tracked, null, 2));
const stamp = () => new Date().toISOString().replace(/[:.]/g, "-");

async function list(tag: string) {
  const r = await api(label, "GET", "/v1/pinned_notes");
  saveFixture(label, `pinned-notes-${tag}`, { request: "GET /v1/pinned_notes", ...r });
  console.log(`GET /v1/pinned_notes → ${r.status}`);
  console.log(JSON.stringify(r.body, null, 2));
}

if (command === "list") {
  await list(`list-${stamp()}`);
} else if (command === "create") {
  if (!templateId) throw new Error("Usage: create <exerciseTemplateId>");
  const content = "🎯 Spike test note: 3×10 (safe to ignore)";
  // The API docs couldn't be read, so try plausible body shapes in order and stop at
  // the first one that isn't a validation error. Every attempt is saved to fixtures/.
  const candidates = [
    { pinned_note: { exercise_template_id: templateId, content } },
    { exercise_template_id: templateId, content },
    { pinned_note: { exercise_template_id: templateId, note: content } },
  ];
  for (const [i, body] of candidates.entries()) {
    const r = await api(label, "POST", "/v1/pinned_notes", body);
    saveFixture(label, `notes-create-${templateId}-try${i + 1}`, { request: { method: "POST", path: "/v1/pinned_notes", body }, ...r });
    console.log(`Try ${i + 1}: POST /v1/pinned_notes → ${r.status}`);
    console.log(JSON.stringify(r.body, null, 2));
    if (r.status === 400 || r.status === 422) continue;
    if (r.status < 300) {
      const b = r.body as any;
      const id = b?.id ?? b?.pinned_note?.id ?? b?.data?.id ?? (Array.isArray(b?.pinned_note) ? b.pinned_note[0]?.id : undefined);
      if (id) {
        tracked.push(String(id));
        track();
        console.log(`✔ Created note ${id} (tracked for cleanup)`);
      } else {
        console.log("⚠️  Created, but couldn't find the id in the response. Tell Claude before running cleanup.");
      }
    }
    break;
  }
  await list(`after-create-${templateId}`);
} else if (command === "cleanup") {
  if (!tracked.length) console.log("No tracked notes to delete.");
  for (const id of [...tracked]) {
    const r = await api(label, "DELETE", `/v1/pinned_notes/${id}`);
    console.log(`DELETE /v1/pinned_notes/${id} → ${r.status}`);
    if (r.status < 300 || r.status === 404) tracked.splice(tracked.indexOf(id), 1);
  }
  track();
  await list(`after-cleanup-${stamp()}`);
} else {
  console.log("Commands: list | create <exerciseTemplateId> | cleanup");
}
