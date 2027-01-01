// Records the real web app, driven as two people with sample data, into public/shots/ (see POSTS.md).
// Usage: node capture.mjs <folder with the built web app>   (npm run build in the repo makes dist/web)
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const WEB = process.argv[2] ?? "../dist/web";
const ORIGIN = "http://localhost:4199"; // nothing listens there: every request is answered below
const W = 390, H = 844;
const OUT = "public/shots";
const DAY = 864e5;
// Fixed, so the film shows believable times
const DUE = "2027-01-09T10:00:00Z", DONE = "2027-01-05T10:40:00Z", JAMIE_DUE = "2027-01-06T10:00:00Z";
const iso = (ms) => new Date(Date.now() + ms).toISOString();

const exercise = (id, title, muscle, equipment, type = "weight_reps") => ({ id, title, type, muscle, equipment, thumbnailUrl: null });
const CATALOG = [
  exercise("SQ", "Squat (Barbell)", "quadriceps", "barbell"),
  exercise("SB", "Squat (Bodyweight)", "quadriceps", "none", "reps_only"),
  exercise("FS", "Front Squat", "quadriceps", "barbell"),
  exercise("GS", "Goblet Squat", "quadriceps", "kettlebell"),
  exercise("BS", "Bulgarian Split Squat", "quadriceps", "dumbbell"),
  exercise("RD", "Romanian Deadlift (Barbell)", "hamstrings", "barbell"),
  exercise("RU", "Romanian Deadlift (Dumbbell)", "hamstrings", "dumbbell"),
  exercise("BP", "Bench Press (Barbell)", "chest", "barbell"),
  exercise("PU", "Push Up", "chest", "none", "reps_only"),
  exercise("LP", "Leg Press (Machine)", "quadriceps", "machine"),
  exercise("PL", "Pull Up", "lats", "none", "reps_only"),
  exercise("PK", "Plank", "abdominals", "none", "duration"),
];
const ex = (id, sets, reps, weightKg) => {
  const { title, type } = CATALOG.find((e) => e.id === id);
  return { templateId: id, title, type, sets, reps, ...(weightKg && { weightKg }) };
};
const LEGS = { title: "Leg Day Dare", message: "Bet you can't finish this 😏", dueInMinutes: 10080, spec: { exercises: [ex("SQ", 3, 8, 60), ex("RD", 3, 10, 50)] } };
const sets = (reps, kg) => reps.map((r) => ({ reps: r, weightKg: kg }));
const RESULT = { exercises: [{ templateId: "SQ", outcome: "hit", sets: sets([8, 8, 9], 60) }, { templateId: "RD", outcome: "hit", sets: sets([10, 10, 10], 50) }] };
const sent = (o) => ({ needsSlot: false, invite: null, sentTo: null, place: null, dueAt: null, completedAt: null, result: null, recipient: null, createdAt: iso(-DAY), ...o });
const got = (o) => ({ starter: false, place: null, dueAt: null, completedAt: null, result: null, createdAt: iso(-DAY), ...o });
const PUSH = { title: "Push Up Friday", message: "", dueInMinutes: 2880, spec: { exercises: [ex("PU", 3, 15)] } };
const list = (o) => ({ sent: [], requests: [], received: [], deliveryError: null, ...o });
const jamie = sent({ ...PUSH, id: "s2", recipient: "jamie", status: "active", dueAt: JAMIE_DUE });

// The browser Remotion downloads on its first render
const SHELL = "node_modules/.remotion/chrome-headless-shell";
const executable = readdirSync(SHELL, { recursive: true }).map((f) => path.join(SHELL, f)).find((f) => path.basename(f) === "chrome-headless-shell" && statSync(f).isFile());
const browser = await chromium.launch({ executablePath: executable });
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const manifest = {};
const problems = [];

async function person(name, state, { newcomer = false } = {}) {
  const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 3, colorScheme: "light", locale: "en-GB", timezoneId: "Asia/Singapore" });
  await context.addInitScript(({ name, newcomer }) => {
    if (!newcomer) localStorage.setItem(`tour-${name}`, "done");
    // What a phone with notifications turned on reports
    Object.defineProperty(Notification, "permission", { get: () => "granted" });
    navigator.serviceWorker.getRegistration = async () => ({ pushManager: { getSubscription: async () => ({}) } });
    navigator.share = async () => {};
    addEventListener("DOMContentLoaded", () => document.head.insertAdjacentHTML("beforeend", "<style>::-webkit-scrollbar{display:none}*{caret-color:transparent!important}</style>"));
  }, { name, newcomer });
  const page = await context.newPage();
  page.on("pageerror", (e) => problems.push(`${name}: ${e.message}`));
  await page.route("**/*", async (route) => {
    const p = new URL(route.request().url()).pathname;
    const json = (body, status = 200) => route.fulfill({ status, json: body });
    if (p.startsWith("/auth/")) {
      state.loggedIn = true;
      return route.fulfill({ contentType: "text/html", body: "<script>location.replace('/i/demo')</script>" });
    }
    if (p === "/api/me") return state.loggedIn === false ? json({ error: "no" }, 401) : json({ id: name, username: name, isPro: false, units: "kg" });
    if (p === "/api/notifications") return json({ items: state.inbox ?? [] });
    if (p === "/api/friends") return json({ friends: [] });
    if (p === "/api/sharing") return json({ sharing: state.sharing ?? [] });
    if (p === "/api/exercises") return json({ exercises: CATALOG });
    if (p === "/api/delivery") return json({ forecast: "room" });
    if (p.endsWith("/accept")) { state.onAccept?.(); return route.fulfill({ status: 204 }); }
    if (p.startsWith("/api/invites/")) return json({ state: "open", starter: false, sender: "alex", units: "kg", challenge: LEGS });
    if (p === "/api/challenges" && route.request().method() === "POST") {
      state.created = route.request().postDataJSON();
      state.challenges = state.afterSave;
      return json({});
    }
    if (p === "/api/challenges") return json(state.challenges);
    if (p.startsWith("/api/")) return route.fulfill({ status: 204 });
    const file = path.join(WEB, p);
    return route.fulfill({ path: existsSync(file) && statSync(file).isFile() ? file : path.join(WEB, "index.html") });
  });

  let clip, n = 0, mark;
  const shot = async (frames) => {
    const src = `${name}-${String(n++).padStart(4, "0")}.png`;
    await page.screenshot({ path: `${OUT}/${src}` });
    clip.push({ src, frames, ...(mark && { mark }) });
    mark = undefined;
  };
  const hold = (frames) => { clip.at(-1).frames += frames; };
  const centre = async (target) => {
    const b = await target.boundingBox();
    if (!b || b.y < 0 || b.y + b.height > H) problems.push(`${name}: tap target off screen`);
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  return {
    page, state, shot, hold,
    /** Names the next shot, so captions can start with it. */
    mark: (m) => { mark = m; },
    start: (title) => { clip = manifest[title] = []; },
    /** Shows a finger on the target for a moment, then taps it. */
    async tap(target, after = 10, wait = async () => {}) {
      const at = await centre(target);
      clip.push({ src: clip.at(-1).src, frames: 9, tap: at });
      await target.click();
      await wait();
      await page.waitForTimeout(80);
      await shot(after);
    },
    async type(target, text, perKey = 2) {
      await target.focus();
      for (const ch of [...text]) { await target.press(ch === " " ? "Space" : ch).catch(() => page.keyboard.insertText(ch)); await shot(perKey); }
    },
    async scrollTo(target, frames = 16, offset = 0) {
      const from = await page.evaluate(() => scrollY);
      const to = typeof target === "number" ? target : await target.evaluate((el, o) => {
        const r = el.getBoundingClientRect();
        return Math.max(0, Math.min(document.documentElement.scrollHeight - innerHeight, scrollY + r.top + r.height / 2 - innerHeight / 2 + o));
      }, offset);
      if (Math.abs(to - from) < 4) return;
      for (let i = 1; i <= frames; i++) {
        const t = i / frames, e = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
        await page.evaluate((y) => scrollTo(0, y), from + (to - from) * e);
        await shot(1);
      }
    },
    async open(url, ready) { await page.goto(ORIGIN + url); await ready.waitFor(); await page.waitForTimeout(150); },
  };
}

async function alex() {
  const a = await person("alex", {
    challenges: list({ sent: [jamie] }),
    afterSave: list({ sent: [sent({ ...LEGS, id: "s1", status: "pending", invite: { token: "demo", expiresAt: iso(14 * DAY) } }), jamie] }),
  });
  const { page } = a;
  const button = (name) => page.getByRole("button", { name, exact: true });
  a.start("make");
  await a.open("/", page.getByText("Push Up Friday"));
  await a.shot(24);
  await a.tap(button("New challenge"), 8);
  await a.type(page.getByLabel("Name"), "Leg Day Dare");
  a.hold(8);
  for (const [query, title, reps, kg, i] of [["squat", "Squat (Barbell)", "8", "60", 0], ["roman", "Romanian Deadlift (Barbell)", "10", "50", 1]]) {
    if (i === 0) a.mark("pick");
    await a.tap(button("Add an exercise"), 8, () => page.getByText("Plank").waitFor());
    await a.type(page.getByLabel("Search exercises"), query);
    a.hold(10);
    await a.tap(page.getByRole("button", { name: title }), 8);
    if (i === 0) a.mark("targets");
    await a.scrollTo(page.getByLabel("Reps").nth(i), 12);
    if (i === 0) a.mark("targets");
    await a.type(page.getByLabel("Reps").nth(i), reps, 4);
    await a.type(page.getByLabel("Weight (kg)").nth(i), kg, 4);
    a.hold(10);
  }
  a.mark("message");
  await a.scrollTo(page.getByLabel("Message"), 14, 120);
  a.mark("message");
  await a.type(page.getByLabel("Message"), LEGS.message);
  a.hold(10);
  await a.scrollTo(page.getByText("Your friend gets"), 14);
  a.mark("time");
  await a.shot(66);
  await a.scrollTo(button("Save challenge"), 10);
  await a.tap(button("Save challenge"), 20, () => page.getByText("Leg Day Dare").waitFor());
  if (JSON.stringify(a.state.created?.exercises.map((e) => [e.sets, e.reps, e.weightKg])) !== "[[3,8,60],[3,10,50]]") problems.push("alex: saved something else: " + JSON.stringify(a.state.created));
  a.start("send");
  await page.evaluate(() => scrollTo(0, 0));
  await a.shot(20);
  await a.tap(button("Send to a friend"), 30);

  a.state.challenges = list({ sent: [sent({ ...LEGS, id: "s1", recipient: "sam", status: "active", dueAt: DUE }), jamie] });
  a.start("alexWaiting");
  await a.open("/", page.getByText("sam is on it"));
  await a.shot(30);
  a.state.challenges = list({ sent: [sent({ ...LEGS, id: "s1", recipient: "sam", status: "completed", dueAt: DUE, completedAt: DONE, result: RESULT }), jamie] });
  a.start("alexDone");
  await a.open("/", page.getByText("sam hit every target"));
  await a.shot(30);
}

async function sam() {
  const mine = got({ ...LEGS, id: "r1", sender: "alex" });
  const s = await person("sam", { loggedIn: false, challenges: list({ received: [{ ...mine, status: "queued", place: 1 }] }) });
  const { page } = s;
  s.start("accept");
  await s.open("/i/demo", page.getByText("alex challenged you"));
  await s.shot(50);
  const connect = page.getByRole("link", { name: "Connect with Hevy" });
  await s.scrollTo(connect, 12);
  s.hold(16);
  s.mark("consent");
  await s.tap(connect, 16, () => page.getByText("What alex will see").waitFor());
  const box = page.getByLabel("Also share my actual sets and weights");
  await s.scrollTo(box, 18);
  s.hold(40);
  await s.tap(box, 24);
  const accept = page.getByRole("button", { name: "Accept and share this" });
  await s.scrollTo(accept, 12);
  s.hold(10);
  s.state.sharing = [{ pairId: "p1", sender: "alex", sharing: "detailed" }];
  await s.tap(accept, 30, () => page.getByText("Adding it to Hevy…").waitFor());
  s.state.challenges = list({ received: [{ ...mine, status: "active", dueAt: DUE }] });
  await page.getByText("It's in Hevy.").waitFor();
  s.mark("inHevy");
  await s.shot(60);

  s.state.challenges = list({ received: [{ ...mine, status: "completed", dueAt: DUE, completedAt: DONE, result: RESULT }] });
  s.start("samDone");
  await s.open("/", page.getByText("Done, every target hit"));
  await s.shot(30);

  s.start("sharing");
  const choice = page.getByLabel("alex");
  await s.scrollTo(choice, 2);
  s.hold(40);
  const at = await choice.boundingBox();
  s.hold(0);
  manifest.sharing.push({ src: manifest.sharing.at(-1).src, frames: 9, tap: { x: at.x + at.width / 2, y: at.y + at.height / 2 } });
  await choice.selectOption("none");
  await page.waitForTimeout(100);
  await s.shot(60);

  s.state.challenges = list({ received: [
    { ...mine, status: "active", dueAt: DUE },
    got({ ...PUSH, id: "r2", sender: "jamie", status: "queued", place: 2 }),
    got({ title: "Plank Off", message: "", dueInMinutes: 4320, spec: { exercises: [{ templateId: "PK", title: "Plank", type: "duration", sets: 3, durationSeconds: 60 }] }, id: "r3", sender: "riley", status: "queued", place: 3 }),
  ] });
  s.start("queue");
  await s.open("/", page.getByText("#2 in your queue"));
  await s.shot(60);
}

async function newcomer() {
  const r = await person("riley", { challenges: list({ requests: [{ id: "c1", title: "Your first challenge", message: "One set, no equipment, about a minute. See how it works before you challenge a friend.", dueInMinutes: 10080, spec: { exercises: [ex("SB", 1, 10)] }, status: "pending", createdAt: iso(0), sender: "Workout Challenge", token: "tok" }] }) }, { newcomer: true });
  r.start("guide");
  await r.open("/", r.page.getByText("Start here"));
  await r.page.waitForTimeout(200);
  await r.shot(60);
}

const results = await Promise.allSettled([alex(), sam(), newcomer()]);
await browser.close();
for (const r of results) if (r.status === "rejected") problems.push(String(r.reason));
writeFileSync("src/shots.json", JSON.stringify(manifest));
for (const [name, clip] of Object.entries(manifest)) console.log(name.padEnd(12), clip.length, "shots", (clip.reduce((t, s) => t + s.frames, 0) / 30).toFixed(1), "s");
if (problems.length) { console.error("PROBLEMS\n" + problems.join("\n")); process.exit(1); }
