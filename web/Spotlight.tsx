import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";

const PAD = 6;
const GAP = 12;
const EDGE = 12;

export type SpotlightStep = {
  /** Matches a `data-tour` attribute. Only that element can be clicked. */
  target: string;
  title: string;
  text: string;
  /** For steps that aren't finished by using the element itself. */
  next?: { label: string; disabled?: boolean; onClick: () => void };
  skipLabel?: string;
};

type Box = { top: number; left: number; width: number; height: number; bubble: number; screenW: number; screenH: number };

/** Dims the page except for one element, and says what to do with it. */
export function Spotlight({ step, onSkip }: { step: SpotlightStep; onSkip: () => void }) {
  const { target, title, text, next, skipLabel = "Skip the guide" } = step;
  const bubble = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Box>();
  const visible = box !== undefined;

  // Pages load and shift while a step is showing, so the element is followed on every frame.
  useLayoutEffect(() => {
    let frame = 0;
    let place: number | undefined;
    let last = "";
    const follow = () => {
      const element = document.querySelector(`[data-tour="${target}"]`);
      // Its place on the page only changes when the page itself does, not when the user scrolls.
      const newPlace = element && Math.round(element.getBoundingClientRect().top + scrollY);
      if (element && newPlace !== place) element.scrollIntoView({ block: "center" });
      place = newPlace ?? undefined;
      const rect = element?.getBoundingClientRect();
      const now = rect && {
        top: rect.top - PAD,
        left: rect.left - PAD,
        width: rect.width + 2 * PAD,
        height: rect.height + 2 * PAD,
        bubble: bubble.current?.offsetHeight ?? 0,
        screenW: document.documentElement.clientWidth,
        screenH: window.innerHeight,
      };
      const key = JSON.stringify(now) ?? "";
      if (key !== last) setBox(now);
      last = key;
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [target]);

  useEffect(() => {
    if (visible) bubble.current?.focus({ preventScroll: true });
  }, [visible, target]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onSkip();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onSkip]);

  if (!box) return null;
  const { top, left, width, height } = box;
  const below = top + height + GAP;
  const above = top - GAP - box.bubble;
  const fits = below + box.bubble + EDGE <= box.screenH;
  const bubbleTop = Math.max(EDGE, fits ? below : above >= EDGE ? above : box.screenH - box.bubble - EDGE);
  const bubbleWidth = Math.min(352, box.screenW - 2 * EDGE);
  const bubbleLeft = Math.max(EDGE, Math.min(left, box.screenW - bubbleWidth - EDGE));
  const blockers: CSSProperties[] = [
    { top: 0, left: 0, right: 0, height: Math.max(0, top) },
    { top: top + height, left: 0, right: 0, bottom: 0 },
    { top, left: 0, width: Math.max(0, left), height },
    { top, left: left + width, right: 0, height },
  ];

  return createPortal(
    <>
      {blockers.map((style, i) => <div key={i} className="spotlight-blocker" style={style} />)}
      <div className="spotlight-ring" style={{ top, left, width, height }} />
      <div
        ref={bubble}
        className="spotlight-bubble"
        role="dialog"
        aria-labelledby="spotlight-title"
        aria-describedby="spotlight-text"
        tabIndex={-1}
        style={{ top: bubbleTop, left: bubbleLeft, width: bubbleWidth }}
      >
        <h2 id="spotlight-title">{title}</h2>
        <p id="spotlight-text">{text}</p>
        <div className="actions">
          {next && <button type="button" className="button primary" disabled={next.disabled} onClick={next.onClick}>{next.label}</button>}
          <button type="button" className="link" onClick={onSkip}>{skipLabel}</button>
        </div>
      </div>
    </>,
    document.body,
  );
}
