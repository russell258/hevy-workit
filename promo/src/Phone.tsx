import { Img, staticFile, useCurrentFrame } from "remotion";
import shots from "./shots.json";
import { ease, GREEN, INK, PAPER } from "./style";

export type Shot = { src: string; frames: number; tap?: { x: number; y: number }; mark?: string };
export type ClipName = keyof typeof shots;
/** What a phone shows from a given frame on: a recorded clip, played at `rate`. */
export type Playing = { from: number; clip: ClipName; rate?: number; /** Starts this many frames into the clip. */ skip?: number };

const SCREEN = { w: 390, h: 844 };
const clipOf = (name: ClipName): Shot[] => shots[name];
const lengthOf = (clip: Shot[]) => clip.reduce((sum, s) => sum + s.frames, 0);

/** The film frame on which a named moment, or every tap, of a clip happens. */
const startsOf = ({ from, clip, rate = 1, skip = 0 }: Playing) => {
  let at = -skip;
  return clipOf(clip).map((shot) => {
    const start = from + at / rate;
    at += shot.frames;
    return { shot, start: Math.round(start), end: Math.round(from + at / rate) };
  });
};
export const markAt = (playing: Playing, mark: string) => startsOf(playing).find((s) => s.shot.mark === mark)!.start;
/** A tap lands at the end of its shot; the next shot shows what it did. */
export const tapsOf = (playing: Playing) => startsOf(playing).filter((s) => s.shot.tap).map((s) => ({ ...s.shot.tap!, start: s.start, at: s.end }));

type Props = {
  playing: Playing[];
  /** Centre of the phone, and its top edge before the camera follows the taps. */
  x: number;
  top: number;
  width: number;
  /** How tall the visible part of the picture is; taller phones scroll to follow the taps. */
  view?: number;
  cropTop?: number;
  height?: number;
};

export const Phone = ({ playing, x, top, width, view, cropTop = 0, height }: Props) => {
  const frame = useCurrentFrame();
  const k = width / SCREEN.w;
  const full = SCREEN.h * k;
  const now = playing.filter((p) => p.from <= frame).at(-1) ?? playing[0]!;
  const clip = clipOf(now.clip);
  let left = Math.min(Math.max(0, (frame - now.from) * (now.rate ?? 1) + (now.skip ?? 0)), lengthOf(clip) - 0.001);
  const shot = clip.find((s) => (left -= s.frames) < 0) ?? clip.at(-1)!;

  const lowest = view === undefined ? 0 : Math.min(0, view - top - full);
  const taps = playing.flatMap(tapsOf);
  const wanted = (y: number) => Math.max(lowest, Math.min(0, (view ?? 0) / 2 - top - y * k));
  let pan = 0;
  for (const tap of taps) pan += (wanted(tap.y) - pan) * ease(frame, tap.start - 24, 26);

  return (
    <div
      style={{
        position: "absolute",
        left: x - width / 2,
        top: top + (view === undefined ? 0 : pan),
        width,
        height: height ?? full,
        borderRadius: 0.11 * width,
        overflow: "hidden",
        background: PAPER,
        boxShadow: `0 0 0 ${0.026 * width}px #0a100e, 0 30px 80px rgb(0 0 0 / 0.35)`,
        color: INK,
      }}
    >
      <Img src={staticFile(`shots/${shot.src}`)} style={{ position: "absolute", top: -cropTop * k, left: 0, width }} />
      {taps.map((tap) => {
        if (frame < tap.start - 8 || frame > tap.at + 10) return null;
        const press = ease(frame, tap.at - 5, 5);
        const gone = ease(frame, tap.at, 10);
        const size = 46 * k;
        return (
          <div
            key={tap.start}
            style={{
              position: "absolute",
              left: tap.x * k - size / 2,
              top: (tap.y - cropTop) * k - size / 2,
              width: size,
              height: size,
              borderRadius: "50%",
              background: "rgb(21 32 28 / 0.35)",
              border: `${3 * k}px solid #fff`,
              boxShadow: `0 0 0 ${gone * 14 * k}px ${GREEN}55`,
              opacity: ease(frame, tap.start - 8, 8) * (1 - gone),
              scale: String(1.5 - 0.6 * press),
            }}
          />
        );
      })}
    </div>
  );
};
