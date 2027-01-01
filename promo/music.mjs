// Writes the original music and sounds to public/. 120 bpm: one beat = 15 video frames.
import { writeFileSync } from "node:fs";
const SR = 44100, BEAT = SR / 2;

function record(file, seconds, compose, fadeSeconds = 0.5) {
  const len = Math.round(seconds * SR), mix = new Float64Array(len);
  let seed = 7;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const add = (beat, secs, fn) => {
    const start = Math.round(beat * BEAT);
    for (let i = 0; i < secs * SR && start + i < len; i++) mix[start + i] += fn(i / SR);
  };
  const burst = (b, secs, gain, decay) => { let p = 0; add(b, secs, (t) => { const n = noise(), v = n - p; p = n; return gain * Math.exp(-t * decay) * v; }); };
  const hz = (m) => 440 * 2 ** ((m - 69) / 12);
  const kit = {
    kick: (b) => add(b, 0.3, (t) => 0.8 * Math.exp(-t * 14) * Math.sin(2 * Math.PI * (48 * t + 5 * (1 - Math.exp(-t * 32))))),
    clap: (b) => burst(b, 0.18, 0.16, 26),
    hat: (b, g = 0.05) => burst(b, 0.05, g, 90),
    bass: (b, m, d = 0.22) => add(b, d, (t) => { const x = 2 * Math.PI * hz(m) * t; return 0.3 * Math.min(1, t * 200) * Math.min(1, (d - t) * 60) * (Math.sin(x) + 0.35 * Math.sin(2 * x) + 0.15 * Math.sin(3 * x)); }),
    pluck: (b, m, g = 0.11) => add(b, 0.5, (t) => { const x = 2 * Math.PI * hz(m) * t; return g * Math.min(1, t * 400) * Math.exp(-t * 9) * (Math.sin(x) + 0.5 * Math.sin(2 * x) + 0.25 * Math.sin(3 * x)); }),
    pad: (b, notes, beats, g = 0.035) => notes.forEach((m) => add(b, beats / 2, (t) => { const x = 2 * Math.PI * hz(m) * t; return g * Math.min(1, t * 3) * Math.min(1, (beats / 2 - t) * 6) * (Math.sin(x) + 0.4 * Math.sin(2 * x + 1)); })),
    ring: (b, notes, secs, g = 0.07, decay = 1.4) => notes.forEach((m) => add(b, secs, (t) => g * Math.min(1, t * 200) * Math.exp(-t * decay) * Math.sin(2 * Math.PI * hz(m) * t))),
  };
  compose(kit);
  const fade = fadeSeconds * SR, out = Buffer.alloc(44 + len * 2);
  out.write("RIFF", 0); out.writeUInt32LE(36 + len * 2, 4); out.write("WAVEfmt ", 8); out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22); out.writeUInt32LE(SR, 24); out.writeUInt32LE(SR * 2, 28);
  out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34); out.write("data", 36); out.writeUInt32LE(len * 2, 40);
  for (let i = 0; i < len; i++) out.writeInt16LE(Math.round(Math.tanh(mix[i]) * Math.min(1, (len - i) / fade) * 29000), 44 + i * 2);
  writeFileSync(`public/${file}`, out);
}

// The 15 s trailer
record("music.wav", 15, ({ kick, clap, hat, bass, pluck, ring }) => {
  // Hook (0-3 s): sparse. "Dare them." lands on beat 3.
  pluck(0, 57); pluck(1, 60); pluck(2, 57);
  kick(3); clap(3); bass(3, 33, 0.6);
  for (let i = 0; i < 4; i++) hat(5 + i / 4, 0.04 + i * 0.02);
  // Demo (3-12 s): beats 6-24
  const roots = [33, 33, 29, 29, 36, 36, 31, 31], notes = [69, 72, 76, 72, 69, 76, 79, 76];
  for (let b = 6; b < 24; b++) {
    const r = roots[Math.floor((b - 6) / 2) % 8];
    kick(b); if (b % 2) clap(b); hat(b + 0.5, 0.07);
    bass(b, r); bass(b + 0.5, r + 12, 0.16);
    pluck(b, notes[((b - 6) * 2) % 8]); pluck(b + 0.5, notes[((b - 6) * 2 + 1) % 8], 0.08);
  }
  // Ticks land on beats 20.5, 21, 21.5 (see RESULT_TICKS in Trailer.tsx)
  [81, 84, 88].forEach((m, i) => pluck(20.5 + i / 2, m, 0.2));
  kick(24); clap(24); bass(24, 33, 1.4);
  ring(24, [57, 64, 69, 72, 76], 3);
});

// The long film. Beats match the scene starts in Film.tsx.
const CHORDS = [[33, [57, 60, 64]], [29, [53, 57, 60]], [36, [55, 60, 64]], [31, [55, 59, 62]]];
record("film-music.wav", 86, ({ kick, clap, hat, bass, pluck, pad, ring }) => {
  const scene = (from, to, play) => { for (let b = from; b < to; b++) { const i = b - from; play(b, i, ...CHORDS[Math.floor(i / 4) % 4]); } };
  const arp = (b, i, notes, up, g) => { pluck(b, notes[(i * 2) % 3] + up, g); pluck(b + 0.5, notes[(i * 2 + 1) % 3] + up, g * 0.7); };
  const fill = (b) => { for (let i = 0; i < 4; i++) hat(b + i / 4, 0.05 + i * 0.025); };
  // Hook: one note per message, then the hit on "Dare them."
  pluck(1, 57); pluck(3, 64); pluck(5, 60); pluck(7, 55);
  kick(8); clap(8); bass(8, 33, 1); ring(8, [57, 64, 69], 1.8, 0.05);
  fill(11);
  scene(12, 22, (b, i, root, notes) => { if (i % 4 === 0) { pad(b, notes, 4, 0.05); bass(b, root, 0.8); } hat(b + 0.5, 0.05); arp(b, i, notes, 12, 0.07); });
  fill(21);
  const groove = (up, g, busy) => (b, i, root, notes) => {
    kick(b); if (i % 2) clap(b); hat(b + 0.5, 0.06); if (busy) hat(b + 0.25, 0.03);
    bass(b, root); bass(b + 0.5, root + 12, 0.16);
    if (i % 4 === 0) pad(b, notes, 4);
    arp(b, i, notes, up, g);
  };
  scene(22, 56, groove(12, 0.07, false));
  scene(56, 68, (b, i, root, notes) => { if (i % 4 === 0) { pad(b, notes, 4, 0.05); bass(b, root, 0.8); kick(b); } hat(b + 0.5, 0.05); arp(b, i, notes, 12, 0.08); });
  scene(68, 93, (b, i, root, notes) => { if (i % 2 === 0) kick(b); else clap(b); hat(b + 0.5, 0.05); bass(b, root, 0.3); if (i % 4 === 0) pad(b, notes, 4); arp(b, i, notes, 12, 0.06); });
  fill(92);
  scene(93, 111, groove(12, 0.05, true));
  fill(110);
  scene(111, 131, groove(24, 0.07, true));
  scene(131, 153, groove(12, 0.07, false));
  fill(152);
  kick(153); clap(153); bass(153, 33, 1.6);
  ring(153, [57, 64, 69, 72, 76], 4);
  scene(157, 170, (b, i, root, notes) => { if (i % 4 === 0) pad(b, notes, 4, 0.05); arp(b, i, notes, 12, 0.05); });
}, 2.5);

record("tap.wav", 0.12, ({ pluck, hat }) => { pluck(0, 81, 0.25); hat(0, 0.15); }, 0.05);
record("pop.wav", 0.4, ({ pluck }) => { pluck(0, 76, 0.3); pluck(0.14, 83, 0.3); }, 0.1);

// For the meme: a ball on concrete with a heavy breath, and crickets
record("bounce.wav", 0.35, ({ kick, hat, pluck }) => { kick(0); hat(0, 0.12); pluck(0, 38, 0.3); }, 0.1);
