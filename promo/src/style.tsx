import { loadFont } from "@remotion/google-fonts/BigShoulders";
import type { CSSProperties, ReactNode } from "react";
import { Easing, interpolate, useCurrentFrame } from "remotion";

export const { fontFamily: DISPLAY } = loadFont("normal", { weights: ["900"], subsets: ["latin"] });
export const TEXT = "-apple-system, system-ui, sans-serif";

// The app's own colours (web/styles.css)
export const INK = "#15201c";
export const PAPER = "#f3f5f4";
export const GREEN = "#0b6b4f";
export const MINT = "#4fc79b";
export const GREY = "#9dada6";

export const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const snap = Easing.bezier(0.16, 1, 0.3, 1);
/** 0 to 1 over `frames`, starting at `at`. */
export const ease = (frame: number, at: number, frames = 12) => interpolate(frame, [at, at + frames], [0, 1], { ...clamp, easing: snap });

/** Moves to each value in turn: [frame, value] pairs, each move taking `move` frames. */
export const path = (frame: number, stops: [number, number][], move = 24) =>
  stops.slice(1).reduce((value, [at, to], i) => value + (to - stops[i]![1]) * ease(frame, at, move), stops[0]![1]);

export const Headline = ({ children, size = 140, style }: { children: ReactNode; size?: number; style?: CSSProperties }) => {
  const frame = useCurrentFrame();
  return (
    <div
      style={{
        fontFamily: DISPLAY,
        fontWeight: 900,
        fontSize: size,
        lineHeight: 0.95,
        letterSpacing: "-0.01em",
        whiteSpace: "nowrap",
        opacity: interpolate(frame, [0, 4], [0, 1], clamp),
        translate: `0 ${(1 - ease(frame, 0)) * 60}px`,
        ...style,
      }}
    >
      {children}
    </div>
  );
};
