// Speaks the meme script with Kokoro (Apache-2.0), on this computer, and times every word with Whisper.
// Usage: node voice.mjs [voice]   Writes public/voice/*.wav and src/voice.json.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { pipeline } from "@huggingface/transformers";
import { KokoroTTS } from "kokoro-js";

const VOICE = process.argv[2] ?? "am_puck";
const LINES = {
  town: "In this town, everyone goes out partying. Except me.",
  hustle: "I hustle, and work out, tracking my progress, day after day, week after week, using Hevy.",
  wish: "But I wish more people would join me on this journey.",
  app: "So I use Workout Challenge, available on this link,",
  send: "to send my friends challenges.",
  limit: "I set the time limit for them to complete it by.",
  they: "They do the challenge.",
  summary: "And I get the completion summary!",
  huss: "Huss huss huss!",
};
const wav = (samples, rate) => {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((s, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32000), 44 + i * 2));
  return b;
};
/** Cuts silence from both ends and brings every line to the same level. */
const tidy = (a, rate) => {
  const loud = (s) => Math.abs(s) > 0.012;
  const from = Math.max(0, a.findIndex(loud) - rate * 0.02), to = Math.min(a.length, a.findLastIndex(loud) + rate * 0.06);
  const cut = a.slice(from, to), peak = cut.reduce((m, s) => Math.max(m, Math.abs(s)), 0);
  return cut.map((s) => (s / peak) * 0.9);
};
const to16k = (a, rate) => Float32Array.from({ length: Math.floor((a.length * 16000) / rate) }, (_, i) => a[Math.floor((i * rate) / 16000)]);

const tts = await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", { dtype: "q8", device: "cpu" });
const listen = await pipeline("automatic-speech-recognition", "onnx-community/whisper-tiny.en_timestamped", { dtype: "q8" });
rmSync("public/voice", { recursive: true, force: true });
mkdirSync("public/voice", { recursive: true });
const out = {};
for (const [name, text] of Object.entries(LINES)) {
  const { audio, sampling_rate: rate } = await tts.generate(text, { voice: VOICE, speed: name === "huss" ? 0.85 : 1.08 });
  const samples = tidy(audio, rate);
  if (name === "huss") {
    // Cut at the two quietest points, so each one can land on a bounce of the ball
    const energy = (at) => samples.slice(at, at + rate * 0.03).reduce((t, x) => t + x * x, 0);
    const quietest = (a, b) => { let best = a; for (let i = a; i < b; i += 120) if (energy(i) < energy(best)) best = i; return Math.round(best + rate * 0.015); };
    const n = samples.length, c1 = quietest(Math.round(n * 0.2), Math.round(n * 0.45)), c2 = quietest(Math.round(n * 0.5), Math.round(n * 0.75));
    [[0, c1], [c1, c2], [c2, n]].forEach(([a, b], i) => writeFileSync(`public/voice/huss${i}.wav`, wav(tidy(samples.slice(a, b), rate), rate)));
    console.log("huss cuts", (c1 / rate).toFixed(2), (c2 / rate).toFixed(2), "of", (n / rate).toFixed(2));
  } else writeFileSync(`public/voice/${name}.wav`, wav(samples, rate));
  const heard = await listen(to16k(samples, rate), { return_timestamps: "word" });
  // Loudness per video frame, for the mouth
  const step = rate / 30;
  const mouth = Array.from({ length: Math.ceil(samples.length / step) }, (_, f) => {
    const s = samples.slice(f * step, (f + 1) * step);
    return Number(Math.sqrt(s.reduce((t, x) => t + x * x, 0) / (s.length || 1)).toFixed(2));
  });
  out[name] = { text, seconds: samples.length / rate, heard: heard.chunks.map((c) => [c.text.trim(), ...c.timestamp]), mouth };
  console.log(name.padEnd(8), out[name].seconds.toFixed(2), "s | heard:", heard.text.trim());
}
writeFileSync("src/voice.json", JSON.stringify(out));
