import { Audio } from "@remotion/media";
import { ThreeCanvas } from "@remotion/three";
import type { ReactNode } from "react";
import { AbsoluteFill, interpolate, interpolateColors, random, Sequence, staticFile, useCurrentFrame } from "remotion";
import { Ball, Barbell, Box, Camera, Court, House, Label, Light, Person, type Look, type Pose } from "./Blocky";
import { Phone, type Playing } from "./Phone";
import shots from "./shots.json";
import { clamp, DISPLAY, ease, GREY, Headline, INK, MINT, PAPER, TEXT } from "./style";
import voice from "./voice.json";

type LineName = Exclude<keyof typeof voice, "huss">;
const LINK = "hevy-workit-production.up.railway.app";

// ---- Script: each line starts when the one before has been said, and HUSS HUSS HUSS lands on three bounces.
const HUSS = 15;
const SCRIPT: { line: LineName; gap?: number; huss?: boolean }[] = [
  { line: "town", gap: 8, huss: true },
  { line: "hustle", gap: 6 },
  { line: "wish", gap: 9, huss: true },
  { line: "app", gap: 6, huss: true },
  { line: "send", gap: 2 },
  { line: "limit", gap: 9 },
  { line: "they", gap: 9, huss: true },
  { line: "summary", gap: 4 },
];
const at = {} as Record<LineName, { start: number; end: number; next: number }>;
const husses: number[] = [];
let cursor = 0;
for (const { line, gap = 0, huss } of SCRIPT) {
  const start = cursor + gap;
  const end = start + Math.round(voice[line].seconds * 30);
  cursor = end;
  if (huss) {
    for (let i = 0; i < 3; i++) husses.push(end + 4 + i * HUSS);
    cursor += 4 + 3 * HUSS;
  }
  at[line] = { start, end, next: cursor };
}
const END = cursor + 50; // the summary stays on screen for a moment
export const MEME_FRAMES = END + 120;

/** When each word is said. The words are the script's; the times are what the speech recogniser heard. */
const WORDS = SCRIPT.flatMap(({ line }) => {
  const words = voice[line].text.split(" ");
  const heard = voice[line].heard as [string, number, number][];
  return words.map((word, i) => {
    const share = heard.length === words.length ? heard[i]![1] : (i / words.length) * voice[line].seconds;
    return { word: word.replace(/[.,!]/g, ""), from: at[line].start + Math.round(share * 30), line };
  });
});
const wordStart = (line: LineName, word: string) => WORDS.find((w) => w.line === line && w.word === word)!.from;
const PARTY = wordStart("town", "everyone");
const ALONE = wordStart("town", "Except");
const DAYS = wordStart("hustle", "day");
const LINK_AT = wordStart("app", "available");

const inHuss = (frame: number) => husses.findLast((h) => frame >= h && frame < h + HUSS);
const mouthAt = (frame: number) => {
  if (inHuss(frame) !== undefined) return 0.75 * (1 - ((frame - inHuss(frame)!) / HUSS));
  const line = SCRIPT.find(({ line }) => frame >= at[line].start && frame < at[line].end)?.line;
  return line ? Math.min(1, (voice[line].mouth[frame - at[line].start] ?? 0) * 3.2) : 0;
};

// ---- Cast
const HERO: Look = { shirt: "#0b6b4f", trousers: "#1d2b38", skin: "#e0a478", band: "#ffb020", words: ["DARE", "THEM"] };
const FRIENDS: Look[] = [
  { shirt: "#c2417c", trousers: "#2a2a44", skin: "#8d5a3b", hat: "#ffd23f" },
  { shirt: "#e07a2c", trousers: "#33414a", skin: "#f0c3a0", hat: "#5ec8ff" },
  { shirt: "#6a4fc9", trousers: "#24303a", skin: "#c68a5e", hat: "#ff6fae" },
];
const gymKit = (look: Look): Look => ({ ...look, hat: undefined, band: look.hat });

/** 0 on the ground, 1 at the top; on the ground exactly when a HUSS starts. */
const bounce = (frame: number) => {
  const beat = inHuss(frame) ?? husses.reduce((a, b) => (Math.abs(b - frame) < Math.abs(a - frame) ? b : a));
  const t = ((((frame - beat) % HUSS) + HUSS) % HUSS) / HUSS;
  return 4 * t * (1 - t);
};
const dribble = (h: number): Pose => ({ right: { x: -0.75 - h * 0.45, bendX: -0.35 - h * 0.25 }, left: { x: 0.15, z: -0.18 }, squat: 0.18 + 0.1 * (1 - h), lean: 0.1 });
const Dribbler = ({ h, mouth, sad, turn }: { h: number; mouth: number; sad?: boolean; turn?: number }) => (
  <>
    <Person at={[0, 0, 0]} look={HERO} pose={{ ...dribble(h), turn }} mouth={mouth} sad={sad} />
    <Ball at={[1.55, 0.65 + h * 1.55, 1.75]} />
  </>
);
const lifting = (squat: number): Pose => ({ squat, left: { z: -0.55, bendZ: -2.35 }, right: { z: 0.55, bendZ: 2.35 } });
const Lifter = ({ x, z = 0, look, squat, mouth = 0 }: { x: number; z?: number; look: Look; squat: number; mouth?: number }) => (
  <group position={[x, 0, z]}>
    <Person at={[0, 0, 0]} look={look} pose={lifting(squat)} mouth={mouth} />
    <Barbell at={[0, 2 * Math.cos(squat * 1.25) + 2.25, -0.6]} />
  </group>
);
const dance = (frame: number, i: number): Pose => {
  const s = Math.sin((frame / 15) * Math.PI + i);
  return { lift: Math.abs(s) * 0.5, turn: s * 0.35, left: { x: -2.6 + s * 0.4, z: -0.3 }, right: { x: -2.6 - s * 0.4, z: 0.3 } };
};

// ---- Places
const World = () => {
  const frame = useCurrentFrame();
  const mouth = mouthAt(frame);
  const h = bounce(frame);
  const punch = inHuss(frame) === undefined ? 0 : 1 - ease(frame, inHuss(frame)!, 12);

  if (frame >= PARTY && frame < ALONE) {
    const t = (frame - PARTY) / (ALONE - PARTY);
    const hue = Math.floor((frame - PARTY) / 8) % 3;
    return (
      <>
        <color attach="background" args={["#131a3a"]} />
        <Camera at={[5 - t * 4, 6.5, 25 - t * 4]} look={[0, 4.4, 0]} fov={50} />
        <ambientLight intensity={1.5} color="#b7a8f0" />
        <directionalLight position={[6, 14, 12]} intensity={1.6} color="#cdd8ff" castShadow />
        <pointLight position={[0, 9, 5]} intensity={170} color={["#ff4f9a", "#4fc7ff", "#ffd23f"][hue]!} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[120, 120]} /><meshStandardMaterial color="#2c4636" /></mesh>
        <House at={[0, 0, -6]} color="#b06a9a" />
        <House at={[-11, 0, -9]} color="#4d6a8a" />
        <House at={[11, 0, -9]} color="#8a5a4d" />
        <Label lines={["PARTY!"]} at={[0, 9.4, -1]} width={9} height={2.4} color="#ffd23f" glow={1.6} />
        {[...FRIENDS, ...FRIENDS].map((look, i) => <Person key={i} at={[[-3.6, 0.2, 3.9, -5.6, 2, 5.8][i]!, 0, [3, 4, 3, -1, -1.5, -1][i]!]} look={look} pose={dance(frame, i * 1.3)} happy />)}
        {[-7, 7].map((x) => <Box key={x} at={[x, 1.6, 2.6]} size={[1.8, 3.2, 1.5]} color="#15201c" />)}
        {[-7, 7].map((x) => <mesh key={x} position={[x, 1.7, 3.38]} scale={1 + 0.15 * Math.abs(Math.sin((frame / 15) * Math.PI))}><circleGeometry args={[0.6, 24]} /><meshStandardMaterial color="#9dada6" /></mesh>)}
      </>
    );
  }

  if (frame >= at.hustle.start - 4 && frame < at.wish.start - 4) {
    // Days fly past: each one is a squat and another bar on the chart.
    const day = frame < DAYS ? 0 : (Math.sin(((frame - DAYS) / 24) * Math.PI * 2) + 1) / 2;
    const squat = Math.abs(Math.sin(((frame - at.hustle.start) / 24) * Math.PI));
    const t = (frame - at.hustle.start) / (at.hustle.end - at.hustle.start);
    return (
      <>
        <color attach="background" args={[interpolateColors(day, [0, 1], ["#0b1230", "#8fd0f5"])]} />
        <Camera at={[-5 + t * 3, 4.6, 15.5]} look={[0, 4.6, 0]} fov={50} />
        <Light day={day} />
        <Court day={day} />
        <Lifter x={0} look={HERO} squat={squat} mouth={mouth} />
        {Array.from({ length: 7 }, (_, i) => {
          const grown = ease(frame, DAYS - 20 + i * 12, 12);
          const height = (1.6 + i * 1.05) * grown;
          return grown > 0 && <Box key={i} at={[(i - 3) * 1.75, height / 2, -5]} size={[1.3, height, 1]} color="#2fae80" glow={0.15} />;
        })}
      </>
    );
  }

  if (frame >= at.they.start - 5 && frame < at.summary.start) {
    const beat = inHuss(frame);
    const squat = beat === undefined ? 0.1 : Math.sin(((frame - beat) / HUSS) * Math.PI);
    return (
      <>
        <color attach="background" args={["#e39a63"]} />
        <Camera at={[0, 5.4 - punch * 0.4, 21 - punch * 1.5]} look={[0, 3.4, 0]} fov={50} />
        <Light day={0.8} />
        <Court day={0.8} />
        {FRIENDS.map((look, i) => <Lifter key={i} x={[0, -4.6, 4.6][i]!} z={[1.5, -4, -4][i]!} look={gymKit(look)} squat={squat} mouth={beat === undefined ? 0 : mouth} />)}
      </>
    );
  }

  if (frame >= END) {
    return (
      <>
        <color attach="background" args={["#8fd0f5"]} />
        <Camera at={[0, 7.4, 21]} look={[0, 6.6, 0]} fov={52} />
        <Light day={1} />
        <Court day={1} sun={false} />
        {[HERO, ...FRIENDS.map(gymKit)].map((look, i) => <Person key={i} at={[[-1.6, 2.9, -5.6, 6.6][i]!, 0, [2, 1, -1.5, -2.5][i]!]} look={look} pose={dance(frame, i * 0.9)} happy />)}
      </>
    );
  }

  // The night court, alone
  const wishing = frame >= at.wish.start - 4 && frame < at.app.start;
  const close = frame >= ALONE && frame < at.hustle.start;
  const t = ease(frame, at.wish.start, 60);
  const ghost = frame < at.wish.end + 4 ? 0.5 * ease(frame, at.wish.start + 20, 20) * (1 - ease(frame, at.wish.end - 8, 12)) : 0;
  return (
    <>
      <color attach="background" args={["#0b1230"]} />
      {close ? <Camera at={[0.6, 4.7, 8.6 - punch * 1.6]} look={[0.2, 3.9, 0]} fov={50} />
        : wishing ? <Camera at={[0, 4.5 + t * 2.5, 12 + t * 12 - punch * 2]} look={[0, 3.6, 0]} fov={50} />
        : <Camera at={[1.5, 4.2, frame < at.app.start ? 13 - frame * 0.03 : 15]} look={[0.2, 4, 0]} fov={50} />}
      <Light />
      <Court />
      <Dribbler h={h} mouth={mouth} sad={wishing || close} />
      {wishing && ghost > 0.01 && [-4.6, -2.6, 2.6, 4.8].map((x) => <Person key={x} at={[x, 0, Math.abs(x) > 4 ? 0 : -6]} look={{ ...HERO, shirt: "#a5ecd0" }} opacity={ghost} />)}
    </>
  );
};

// ---- On top of the world
const Word = () => {
  const frame = useCurrentFrame();
  if (frame >= END) return null;
  const beat = inHuss(frame);
  const word = WORDS.filter((w) => w.from <= frame).at(-1);
  const current = beat !== undefined ? { word: "HUSS!", from: beat } : word && frame < at[word.line].end + 3 ? word : undefined;
  if (!current) return null;
  const overPhone = frame >= at.app.start && frame < at.they.start - 5 || frame >= at.summary.start;
  const special = /^(HUSS!|Hevy|Workout|Challenge)$/.test(current.word);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: overPhone ? 175 : 1290, textAlign: "center", fontFamily: DISPLAY, fontSize: beat !== undefined ? 200 : 130, lineHeight: 1, color: special ? "#ffd23f" : "#fff", WebkitTextStroke: "18px #0a100e", paintOrder: "stroke fill", scale: String(1.25 - 0.25 * ease(frame, current.from, 5)), rotate: beat !== undefined ? `${[-5, 4, -3][husses.indexOf(beat) % 3]}deg` : undefined }}>
      {current.word}
    </div>
  );
};

const LinkPill = ({ top }: { top: number }) => {
  const frame = useCurrentFrame();
  const beat = inHuss(frame);
  return (
    <div style={{ position: "absolute", left: 50, right: 50, top, background: PAPER, color: INK, border: `10px solid ${MINT}`, borderRadius: 32, padding: "34px 0", textAlign: "center", fontFamily: TEXT, fontWeight: 800, fontSize: 49, whiteSpace: "nowrap", boxShadow: "0 20px 60px rgb(0 0 0 / 0.5)", scale: String(1 + (beat === undefined ? 0 : 0.07 * (1 - ease(frame, beat, 10)))) }}>
      {LINK}
    </div>
  );
};

const timeMark = (() => {
  let sum = 0;
  for (const s of shots.make as { frames: number; mark?: string }[]) { if (s.mark === "time") return sum; sum += s.frames; }
  throw new Error("No time mark: run npm run capture");
})();

const Screens = () => {
  const frame = useCurrentFrame();
  const from = at.app.start + 2, until = at.they.start - 5;
  const width = 720;
  const playing: Playing[] = [
    { from, clip: "make", rate: 2.6 },
    { from: at.send.start - 2, clip: "send", skip: 6 },
    { from: at.limit.start - 3, clip: "make", skip: timeMark, rate: 0.4 },
  ];
  const k = width / 390;
  return (
    <>
      {frame >= from && frame < until && (
        <AbsoluteFill style={{ background: "rgb(8 14 12 / 0.45)", translate: `0 ${(1 - ease(frame, from, 12)) * 1700 + ease(frame, until - 8, 8) * 1700}px` }}>
          <Phone playing={[playing.filter((p) => p.from <= frame).at(-1)!]} x={540} top={360} width={width} />
          {frame >= at.limit.start + 8 && (
            <div style={{ position: "absolute", left: 180 + 6 * k, top: 360 + 448 * k, width: 378 * k, height: 190 * k, boxSizing: "border-box", border: "12px solid #ffd23f", borderRadius: 30, scale: String(1.15 - 0.15 * ease(frame, at.limit.start + 8)) }} />
          )}
        </AbsoluteFill>
      )}
      {frame >= LINK_AT && frame < at.send.start && <LinkPill top={1560 + (1 - ease(frame, LINK_AT, 10)) * 500} />}
      {frame >= at.summary.start && frame < END && (
        <AbsoluteFill style={{ background: "linear-gradient(#0b6b4f, #15201c)" }}>
          {Array.from({ length: 50 }, (_, i) => {
            const t = frame - at.summary.start;
            return <div key={i} style={{ position: "absolute", left: random(`x${i}`) * 1080, top: -60 + ((t * (14 + random(`v${i}`) * 16) + random(`y${i}`) * 1900) % 2000), width: 22, height: 34, background: ["#ffd23f", MINT, "#ff6fae", "#5ec8ff"][i % 4], rotate: `${t * 9 + i * 40}deg` }} />;
          })}
          <div style={{ position: "absolute", inset: 0, scale: String(0.8 + 0.2 * ease(frame, at.summary.start, 10)) }}>
            <Phone playing={[{ from: 0, clip: "alexDone" }]} x={540} top={430} width={980} height={1010} cropTop={150} />
          </div>
        </AbsoluteFill>
      )}
    </>
  );
};

const EndCard = () => (
  <AbsoluteFill style={{ padding: "150px 50px 0", textAlign: "center", color: INK }}>
    <Headline size={215} style={{ color: "#0b6b4f" }}>Workout<br />Challenge</Headline>
    <div style={{ fontFamily: TEXT, fontWeight: 700, fontSize: 54, marginTop: 26 }}>Who are you daring first?</div>
    <LinkPill top={1480} />
    <div style={{ position: "absolute", left: 0, right: 0, top: 1660, fontFamily: TEXT, fontWeight: 600, fontSize: 36, color: "#fff", textShadow: "0 2px 10px #000" }}>Works with a free Hevy account.<br />An independent app, not made by Hevy.</div>
  </AbsoluteFill>
);

const sound = (key: string, from: number, src: string, volume = 1, frames = 200): ReactNode => (
  <Sequence key={key} from={from} durationInFrames={frames} layout="none"><Audio src={staticFile(src)} volume={volume} /></Sequence>
);

export const Meme = () => (
  <AbsoluteFill style={{ background: GREY }}>
    <ThreeCanvas width={1080} height={1920} shadows camera={{ near: 0.1, far: 300 }}><World /></ThreeCanvas>
    <Screens />
    <Word />
    <Sequence from={END}><EndCard /></Sequence>
    {SCRIPT.map(({ line }) => sound(line, at[line].start, `voice/${line}.wav`, 0.85))}
    {husses.map((h, i) => [sound(`h${h}`, h, `voice/huss${i % 3}.wav`, 0.75, 30), sound(`b${h}`, h, "bounce.wav", 0.35, 12)])}
    {/* The party, then a quiet beat under the story, then loud for the end */}
    <Sequence from={PARTY} durationInFrames={ALONE - PARTY} layout="none"><Audio src={staticFile("film-music.wav")} trimBefore={1665} volume={0.22} /></Sequence>
    <Sequence from={at.hustle.start} durationInFrames={END - at.hustle.start} layout="none"><Audio src={staticFile("film-music.wav")} trimBefore={330} volume={0.1} /></Sequence>
    <Sequence from={END} layout="none"><Audio src={staticFile("film-music.wav")} trimBefore={1665} volume={(f) => interpolate(f, [0, 80, 120], [0.7, 0.7, 0], clamp)} /></Sequence>
  </AbsoluteFill>
);
