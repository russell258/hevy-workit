import { Audio } from "@remotion/media";
import type { ReactNode } from "react";
import { AbsoluteFill, Easing, Img, interpolate, Sequence, staticFile, useCurrentFrame } from "remotion";
import { clamp, ease, GREEN, GREY, Headline, INK, MINT, PAPER, TEXT } from "./style";

// 30 fps, 120 bpm: a beat is 15 frames, so every cut lands on one.
const DARE = 45;
const CREATE = 90;
const SEND = 180;
const HEVY = 240;
const RESULT = 300;
const END = 360;
const RESULT_TICKS = [308, 315, 323];

const Hook = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: INK, color: PAPER, padding: "0 90px", justifyContent: "center" }}>
      <div style={{ fontFamily: TEXT, fontSize: 44, color: GREY, marginBottom: 24 }}>Your gym buddy, again:</div>
      <div
        style={{
          alignSelf: "flex-start",
          background: PAPER,
          color: INK,
          fontFamily: TEXT,
          fontSize: 74,
          fontWeight: 600,
          lineHeight: 1.15,
          padding: "40px 52px",
          borderRadius: "52px 52px 52px 12px",
          transformOrigin: "0 100%",
          scale: String(0.85 + 0.15 * ease(frame, 0, 8)),
        }}
      >
        I'll train tomorrow 😴
      </div>
      <div style={{ height: 220, marginTop: 70 }}>
        <Sequence from={DARE} layout="none">
          <div style={{ color: MINT }}>
            <Headline size={198}>Dare them.</Headline>
          </div>
        </Sequence>
      </div>
    </AbsoluteFill>
  );
};

const PHONE_WIDTH = 880;
const S = PHONE_WIDTH / 1158; // the screenshots are 1170 wide; the last 12 px hold a scrollbar
const PHONE_TOP = 600;

/** A box drawn around something in a screenshot, in the screenshot's own pixels. */
const Ring = ({ x, y, w, h, at }: { x: number; y: number; w: number; h: number; at: number }) => {
  const t = ease(useCurrentFrame(), at);
  return (
    <div
      style={{
        position: "absolute",
        left: x * S,
        top: y * S,
        width: w * S,
        height: h * S,
        border: `8px solid ${GREEN}`,
        borderRadius: 24,
        opacity: t,
        scale: String(1.12 - 0.12 * t),
      }}
    />
  );
};

/** A marker stroke over text, in the screenshot's own pixels. */
const Marker = ({ x, y, w, h, at }: { x: number; y: number; w: number; h: number; at: number }) => (
  <div
    style={{
      position: "absolute",
      left: x * S,
      top: y * S,
      width: w * S * ease(useCurrentFrame(), at, 14),
      height: h * S,
      background: "#a5ecd0",
      borderRadius: 14,
      mixBlendMode: "multiply",
    }}
  />
);

const Screen = ({ src, index, children }: { src: string; index: number; children?: ReactNode }) => (
  <div style={{ position: "absolute", left: index * PHONE_WIDTH, top: 0, width: 1170 * S }}>
    <Img src={staticFile(src)} style={{ width: "100%", display: "block" }} />
    {children}
  </div>
);

/** Hides a "✓ Hit" line until its beat, then pops a real one in from the screenshot underneath. */
const Tick = ({ y, at }: { y: number; at: number }) => {
  const frame = useCurrentFrame();
  const t = ease(frame, at, 10);
  const box = { position: "absolute", left: 96 * S, top: (y - 30) * S, width: 130 * S, height: 58 * S } as const;
  return (
    <>
      <div style={{ ...box, background: "#fff" }} />
      <div style={{ ...box, overflow: "hidden", opacity: frame >= at ? 1 : 0, transformOrigin: "0 50%", scale: String(2.2 - 1.2 * t) }}>
        <Img
          src={staticFile("result.png")}
          style={{ position: "absolute", width: 1170 * S, maxWidth: "none", left: -96 * S, top: -(y - 30) * S }}
        />
      </div>
    </>
  );
};

const Demo = () => {
  const frame = useCurrentFrame();
  const slide = ease(frame, SEND - 4) + ease(frame, RESULT - 4);
  // How far each screen is scrolled, in screenshot pixels
  const scroll =
    frame < SEND - 4
      ? interpolate(frame, [CREATE + 22, CREATE + 50], [0, 640], { ...clamp, easing: Easing.inOut(Easing.cubic) })
      : frame < RESULT - 4
        ? 640 * (1 - ease(frame, SEND - 4)) + 1060 * ease(frame, HEVY - 2, 16)
        : 1060 + (480 - 1060) * ease(frame, RESULT - 4);
  return (
    <AbsoluteFill style={{ background: GREEN, color: PAPER }}>
      <div style={{ position: "absolute", left: 100, right: 100, top: 230 }}>
        <Sequence from={CREATE} durationInFrames={SEND - CREATE} layout="none">
          <Headline>Pick exercises.<br />Set targets.</Headline>
        </Sequence>
        <Sequence from={SEND} durationInFrames={HEVY - SEND} layout="none">
          <Headline>Send a friend<br />the link.</Headline>
        </Sequence>
        <Sequence from={HEVY} durationInFrames={RESULT - HEVY} layout="none">
          <Headline>They do it<br />in Hevy.</Headline>
        </Sequence>
        <Sequence from={RESULT} durationInFrames={END - RESULT} layout="none">
          <Headline>You both see<br />how it went.</Headline>
        </Sequence>
      </div>
      <div
        style={{
          position: "absolute",
          left: (1080 - PHONE_WIDTH) / 2,
          top: PHONE_TOP,
          width: PHONE_WIDTH,
          height: 1500,
          borderRadius: 72,
          overflow: "hidden",
          background: PAPER,
          outline: `16px solid ${INK}`,
          translate: `0 ${(1 - ease(frame, CREATE, 16)) * 1300}px`,
        }}
      >
        <div style={{ position: "absolute", translate: `${-slide * PHONE_WIDTH}px ${-scroll * S}px` }}>
          <Screen src="create.png" index={0}>
            <Ring x={76} y={1036} w={1018} h={246} at={CREATE + 52} />
          </Screen>
          <Screen src="invite.png" index={1}>
            <Marker x={36} y={1391} w={1086} h={70} at={HEVY + 10} />
            <Marker x={96} y={1463} w={680} h={70} at={HEVY + 18} />
          </Screen>
          <Screen src="result.png" index={2}>
            <Tick y={1015} at={RESULT_TICKS[0]} />
            <Tick y={1256} at={RESULT_TICKS[1]} />
            <Tick y={1425} at={RESULT_TICKS[2]} />
            <Ring x={638} y={656} w={450} h={106} at={RESULT + 32} />
          </Screen>
        </div>
      </div>
    </AbsoluteFill>
  );
};

const EndCard = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: INK, color: PAPER, padding: "0 90px", justifyContent: "center" }}>
      <div style={{ color: MINT }}>
        <Headline size={222}>Workout<br />Challenge</Headline>
      </div>
      <div style={{ fontFamily: TEXT, opacity: ease(frame, 10), marginTop: 50 }}>
        <div style={{ fontSize: 62, fontWeight: 600, lineHeight: 1.25 }}>Who are you daring first?</div>
        <div style={{ fontSize: 46, lineHeight: 1.4, marginTop: 24 }}>Works with a free Hevy account.</div>
        <div
          style={{
            marginTop: 60,
            background: PAPER,
            color: INK,
            borderRadius: 24,
            padding: "34px 0",
            textAlign: "center",
            fontSize: 45,
            fontWeight: 700,
            whiteSpace: "nowrap",
          }}
        >
          hevy-workit-production.up.railway.app
        </div>
        <div style={{ fontSize: 34, color: GREY, marginTop: 40 }}>An independent app, not made by Hevy.</div>
      </div>
    </AbsoluteFill>
  );
};

export const Trailer = () => (
  <AbsoluteFill>
    <Sequence durationInFrames={CREATE}><Hook /></Sequence>
    {/* Demo counts frames from the start of the video, so it isn't shifted by a Sequence */}
    <DemoWindow />
    <Sequence from={END}><EndCard /></Sequence>
    <Audio src={staticFile("music.wav")} />
  </AbsoluteFill>
);

const DemoWindow = () => {
  const frame = useCurrentFrame();
  return frame >= CREATE && frame < END ? <Demo /> : null;
};
