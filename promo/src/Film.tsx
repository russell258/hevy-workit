import { Audio } from "@remotion/media";
import type { ReactNode } from "react";
import { AbsoluteFill, Img, interpolate, Sequence, staticFile, useCurrentFrame } from "remotion";
import { markAt, Phone, tapsOf, type Playing } from "./Phone";
import { clamp, ease, GREEN, GREY, Headline, INK, MINT, PAPER, path, TEXT } from "./style";

// 30 fps, 120 bpm: a beat is 15 frames, and every scene starts on one (see music.mjs).
const DARE = 120;
const TITLE = 180;
const MAKE = 330;
const SEND = 840;
const ACCEPT = 1020;
const TRAIN = 1395;
const RESULT = 1665;
const MORE = 1965;
const END = 2295;

const make: Playing = { from: MAKE + 15, clip: "make", rate: 0.86 };
const send: Playing = { from: SEND, clip: "send", rate: 1 };
const accept: Playing = { from: ACCEPT, clip: "accept", rate: 0.82 };
const PUSHED = RESULT + 45; // both notifications arrive
const CLOSER = PUSHED + 105; // then both results fill the screen

// alex's side is green, sam's is dark. Where they meet moves with the story.
const Background = () => {
  const split = path(useCurrentFrame(), [[0, 0], [TITLE, 0], [MAKE, 1920], [SEND, 960], [ACCEPT, 0], [RESULT, 960], [MORE, 1920], [END, 0]]);
  return (
    <AbsoluteFill style={{ background: INK }}>
      <div style={{ width: split, height: "100%", background: GREEN }} />
    </AbsoluteFill>
  );
};

const Bubble = ({ at, mine, children }: { at: number; mine?: boolean; children: ReactNode }) => {
  const t = ease(useCurrentFrame(), at, 10);
  return (
    <div
      style={{
        alignSelf: mine ? "flex-end" : "flex-start",
        background: mine ? GREEN : PAPER,
        color: mine ? PAPER : INK,
        fontFamily: TEXT,
        fontSize: 60,
        fontWeight: 600,
        padding: "28px 44px",
        borderRadius: mine ? "44px 44px 10px 44px" : "44px 44px 44px 10px",
        transformOrigin: mine ? "100% 100%" : "0 100%",
        opacity: t,
        scale: String(0.7 + 0.3 * t),
      }}
    >
      {children}
    </div>
  );
};

const Hook = () => {
  const frame = useCurrentFrame();
  const away = ease(frame, DARE - 2, 14);
  return (
    <AbsoluteFill style={{ color: PAPER }}>
      <div
        style={{ position: "absolute", left: 420, right: 420, top: 250, display: "flex", flexDirection: "column", gap: 28, opacity: 1 - away, translate: `0 ${-120 * away}px` }}
      >
        <Bubble at={12} mine>Leg day today? 🦵</Bubble>
        <Bubble at={42}>Tomorrow 😴</Bubble>
        <Bubble at={72} mine>You said that yesterday</Bubble>
        <Bubble at={99}>Tomorrow!!</Bubble>
      </div>
      <Sequence from={DARE} layout="none">
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", color: MINT }}>
          <Headline size={370}>Dare them.</Headline>
        </AbsoluteFill>
      </Sequence>
    </AbsoluteFill>
  );
};

const Title = () => {
  const frame = useCurrentFrame();
  const lines = ["Send a friend a workout.", "They do it in Hevy.", "You both see how it went."];
  return (
    <AbsoluteFill style={{ padding: "0 150px", justifyContent: "center", color: PAPER }}>
      <Headline size={222} style={{ color: MINT }}>Workout Challenge</Headline>
      <div style={{ fontFamily: TEXT, fontSize: 68, fontWeight: 600, lineHeight: 1.35, marginTop: 36 }}>
        {lines.map((line, i) => {
          const t = ease(frame, 30 + i * 22);
          return <div key={line} style={{ opacity: t, translate: `${(1 - t) * 40}px 0` }}>{line}</div>;
        })}
      </div>
    </AbsoluteFill>
  );
};

/** A headline with one line under it, shown from one frame until another. */
const Caption = ({ from, to, x, top = 330, title, children }: { from: number; to: number; x: number; top?: number; title: ReactNode; children?: ReactNode }) => (
  <Sequence from={from} durationInFrames={to - from} layout="none">
    <div style={{ position: "absolute", left: x, top, color: PAPER }}>
      <Headline size={148}>{title}</Headline>
      <Under>{children}</Under>
    </div>
  </Sequence>
);
const Under = ({ children }: { children: ReactNode }) => {
  const t = ease(useCurrentFrame(), 8);
  return <div style={{ fontFamily: TEXT, fontSize: 46, lineHeight: 1.35, marginTop: 34, maxWidth: 800, opacity: t }}>{children}</div>;
};

const MakeCaptions = () => {
  const [pick, targets, message, time] = ["pick", "targets", "message", "time"].map((m) => markAt(make, m));
  const x = 1010;
  return (
    <>
      <Caption from={MAKE + 10} to={pick!} x={x} title={<>Make a<br />challenge.</>}>It takes about a minute.</Caption>
      <Caption from={pick!} to={targets!} x={x} title={<>Pick the<br />exercises.</>}>From Hevy's own list.</Caption>
      <Caption from={targets!} to={message!} x={x} title={<>Set the<br />targets.</>}>Sets, reps and weight. Or time and distance.</Caption>
      <Caption from={message!} to={time!} x={x} title={<>Talk some<br />trash.</>}>Optional, but recommended.</Caption>
      <Caption from={time!} to={SEND} x={x} title={<>Start the<br />clock.</>}>It only runs once the challenge is in their Hevy.</Caption>
    </>
  );
};

/** The chat the invite arrives in. Drawn, not recorded: it can be any messenger. */
const Chat = () => {
  const frame = useCurrentFrame();
  const t = ease(frame, SEND + 84, 12);
  if (frame < SEND || frame >= ACCEPT) return null;
  const press = ease(frame, ACCEPT - 22, 8);
  return (
    <div style={{ position: "absolute", left: 1520 - 224, top: 55, width: 448, height: 970, borderRadius: 49, boxShadow: "0 0 0 12px #0a100e", background: "#dfe5e2", overflow: "hidden", fontFamily: TEXT, color: INK, translate: `${(1 - ease(frame, SEND, 24)) * 800}px 0` }}>
      <div style={{ background: PAPER, padding: "44px 30px 22px", fontSize: 32, fontWeight: 700 }}>alex</div>
      <div style={{ margin: 22, background: PAPER, borderRadius: "28px 28px 28px 8px", padding: 26, fontSize: 29, lineHeight: 1.35, opacity: t, transformOrigin: "0 0", scale: String((0.7 + 0.3 * t) * (1 - 0.04 * press)) }}>
        I challenge you: Leg Day Dare
        <div style={{ color: GREEN, fontWeight: 600, textDecoration: "underline", overflowWrap: "anywhere", marginTop: 8 }}>hevy-workit-production.up.railway.app/i/…</div>
      </div>
    </div>
  );
};

const Link = () => {
  const frame = useCurrentFrame();
  const start = SEND + 48;
  if (frame < start || frame > SEND + 90) return null;
  const t = interpolate(frame, [start, SEND + 86], [0, 1], clamp);
  return (
    <div style={{ position: "absolute", left: 420 + 900 * t, top: 640 - 420 * t - 320 * Math.sin(Math.PI * t) * 0.5, fontSize: 120, rotate: `${-12 + 24 * t}deg`, scale: String(ease(frame, start, 6)) }}>🔗</div>
  );
};

const AcceptCaptions = () => {
  const [consent, inHevy] = ["consent", "inHevy"].map((m) => markAt(accept, m));
  return (
    <>
      <Caption from={ACCEPT + 8} to={consent!} x={130} title={<>They open it<br />and connect.</>}>Just a web page. A free Hevy account is enough.</Caption>
      <Caption from={consent!} to={inHevy!} x={130} title={<>They choose<br />what you see.</>}>Hit or missed by default. Real sets and weights only if they say so.</Caption>
      <Caption from={inHevy!} to={TRAIN} x={130} title={<>It lands in<br />their Hevy.</>}>As a routine, ready to start.</Caption>
    </>
  );
};

const SETS = [["Squat (Barbell)", 3, "60 kg × 8"], ["Romanian Deadlift (Barbell)", 3, "50 kg × 10"]] as const;
/** Our own drawing of the routine, in our own style. It doesn't pretend to be Hevy's screen. */
const Routine = () => {
  const frame = useCurrentFrame();
  const t = ease(frame, TRAIN + 20, 16);
  let n = 0;
  return (
    <div style={{ position: "absolute", left: 130, top: 392, width: 1000, background: PAPER, color: INK, borderRadius: 32, padding: "34px 44px", fontFamily: TEXT, opacity: t, translate: `0 ${(1 - t) * 80}px` }}>
      <div style={{ fontSize: 36, fontWeight: 700 }}>🎯 alex: Leg Day Dare · due Sat 9 Jan 18:00</div>
      {SETS.map(([name, count, target]) => (
        <div key={name} style={{ marginTop: 24 }}>
          <div style={{ fontSize: 34, fontWeight: 600, color: GREEN }}>{name}</div>
          {Array.from({ length: count }, (_, i) => {
            const at = TRAIN + 60 + n++ * 30;
            const done = ease(frame, at, 8);
            return (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 30, fontSize: 33, marginTop: 8, padding: "7px 16px", borderRadius: 14, background: `rgb(79 199 155 / ${0.28 * done})` }}>
                <span style={{ color: "#55635d", width: 90 }}>Set {i + 1}</span>
                <span style={{ flex: 1, fontWeight: 600 }}>{target}</span>
                <span style={{ width: 46, height: 46, borderRadius: 12, display: "grid", placeItems: "center", color: "#fff", fontSize: 32, fontWeight: 800, background: done > 0 ? GREEN : "#d5dcd9", scale: String(1 + 0.5 * Math.sin(Math.PI * done)) }}>✓</span>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
};

const Push = ({ x, title, body }: { x: number; title: string; body: string }) => {
  const frame = useCurrentFrame();
  const t = ease(frame, PUSHED, 14) - ease(frame, PUSHED + 100, 14);
  return (
    <div style={{ position: "absolute", left: x - 270, top: 90, width: 540, boxSizing: "border-box", display: "flex", gap: 20, alignItems: "center", background: "#fff", color: INK, borderRadius: 30, padding: "24px 26px", fontFamily: TEXT, fontSize: 28, lineHeight: 1.3, boxShadow: "0 20px 60px rgb(0 0 0 / 0.45)", opacity: Math.min(1, t * 2), translate: `0 ${(1 - t) * -220}px` }}>
      <Img src={staticFile("icon.png")} style={{ width: 76, height: 76, borderRadius: 18 }} />
      <div><div style={{ fontWeight: 700 }}>{title}</div><div>{body}</div></div>
    </div>
  );
};

const Phones = () => {
  const frame = useCurrentFrame();
  const alexX = path(frame, [[0, 560], [SEND, 400], [ACCEPT, -400], [RESULT, 400], [CLOSER, 480], [MORE, -500]]);
  const samX = path(frame, [[0, 1520], [ACCEPT, 1400], [TRAIN, 1520], [CLOSER, 1440], [MORE, 2420]]);
  const samWidth = path(frame, [[0, 448], [ACCEPT, 560], [TRAIN, 448], [CLOSER, 820]]);
  // Brings the result card to the middle of the screen
  const top = path(frame, [[0, 55], [CLOSER, -235]]);
  const view = frame < RESULT ? 1040 : undefined;
  return (
    <>
      {frame >= MAKE && frame < MORE + 24 && (
        <Phone
          playing={[make, send, { from: ACCEPT + 30, clip: "alexWaiting" }, { from: PUSHED + 15, clip: "alexDone" }]}
          x={alexX}
          top={top + (1 - ease(frame, MAKE, 20)) * 1200}
          width={path(frame, [[0, 560], [SEND, 448], [CLOSER, 820]])}
          view={view}
        />
      )}
      {frame >= ACCEPT && frame < MORE + 24 && (
        <Phone playing={[accept, { from: PUSHED + 15, clip: "samDone" }]} x={samX} top={top} width={samWidth} view={view} />
      )}
    </>
  );
};

const FEATURES = [
  { clip: "guide", title: "First time?", text: "Start with a practice challenge.", cropTop: 120 },
  { clip: "queue", title: "Three dares?", text: "They queue up, one at a time.", cropTop: 100 },
  { clip: "sharing", title: "Had enough?", text: "Stop sharing whenever you like.", cropTop: 190 },
] as const;
const More = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ color: PAPER, translate: `0 ${ease(frame, END - 8, 10) * 1100}px` }}>
      {FEATURES.map(({ clip, title, text, cropTop }, i) => {
        const at = MORE + 6 + i * 45;
        const x = 350 + i * 610;
        return (
          <div key={clip} style={{ position: "absolute", inset: 0, opacity: ease(frame, at, 6), translate: `0 ${(1 - ease(frame, at, 18)) * 500}px` }}>
            <div style={{ position: "absolute", left: x - 270, width: 540, top: 70, textAlign: "center" }}>
              <div style={{ fontSize: 100, fontFamily: "inherit" }}><Sequence from={at} layout="none"><Headline size={104}>{title}</Headline></Sequence></div>
              <div style={{ fontFamily: TEXT, fontSize: 36, marginTop: 14 }}>{text}</div>
            </div>
            <Phone playing={[{ from: clip === "sharing" ? at + 20 : at, clip }]} x={x} top={280} width={440} height={736} cropTop={cropTop} />
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

const EndCard = () => {
  const frame = useCurrentFrame();
  const show = (at: number) => ({ opacity: ease(frame, at), translate: `0 ${(1 - ease(frame, at)) * 30}px` });
  return (
    <AbsoluteFill style={{ padding: "0 150px", justifyContent: "center", color: PAPER, fontFamily: TEXT }}>
      <Headline size={260} style={{ color: MINT }}>Who are you<br />daring first?</Headline>
      <div style={{ ...show(24), alignSelf: "flex-start", marginTop: 60, background: PAPER, color: INK, borderRadius: 24, padding: "28px 48px", fontSize: 58, fontWeight: 700 }}>
        hevy-workit-production.up.railway.app
      </div>
      <div style={{ ...show(40), fontSize: 44, marginTop: 40 }}><strong>Workout Challenge.</strong> Free, and a free Hevy account is enough.</div>
      <div style={{ ...show(40), fontSize: 32, color: GREY, marginTop: 18 }}>Built for Hevy Labs. An independent app, not made by Hevy.</div>
    </AbsoluteFill>
  );
};

const Sounds = () => (
  <>
    <Audio src={staticFile("film-music.wav")} />
    {[make, send, accept].flatMap(tapsOf).map((tap) => (
      <Sequence key={tap.at} from={tap.at} durationInFrames={10} layout="none"><Audio src={staticFile("tap.wav")} /></Sequence>
    ))}
    {[SEND + 84, PUSHED].map((at) => (
      <Sequence key={at} from={at} durationInFrames={15} layout="none"><Audio src={staticFile("pop.wav")} /></Sequence>
    ))}
  </>
);

/** Shows its children between two frames without restarting their clock. */
const During = ({ from, to, children }: { from: number; to: number; children: ReactNode }) => {
  const frame = useCurrentFrame();
  return frame >= from && frame < to ? children : null;
};

export const Film = () => (
  <AbsoluteFill style={{ overflow: "hidden" }}>
    <Background />
    <Sequence durationInFrames={TITLE}><Hook /></Sequence>
    <Sequence from={TITLE} durationInFrames={MAKE - TITLE}><Title /></Sequence>
    <MakeCaptions />
    <AcceptCaptions />
    <Caption from={TRAIN + 6} to={RESULT} x={130} top={70} title={<>They train<br />in Hevy.</>} />
    <During from={TRAIN} to={RESULT}><Routine /></During>
    <Phones />
    <Chat />
    <Link />
    <Caption from={SEND + 6} to={ACCEPT} x={690} top={380} title={<>Send<br />the link.</>}>In any chat you like.</Caption>
    <Caption from={RESULT + 6} to={CLOSER} x={690} top={380} title={<>You both<br />find out.</>}>Every target, hit or missed.</Caption>
    <During from={RESULT} to={MORE}>
      <Push x={400} title={'sam finished "Leg Day Dare"'} body="2 of 2 targets hit." />
      <Push x={1520} title={'"Leg Day Dare" is done'} body="2 of 2 targets hit. alex has been told." />
    </During>
    <During from={MORE} to={END + 4}><More /></During>
    <Sequence from={END}><EndCard /></Sequence>
    <Sounds />
  </AbsoluteFill>
);
