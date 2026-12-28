import { useEffect, useRef, type KeyboardEvent } from "react";

const ITEM_PX = 40;

type Props = { label: string; max: number; value: number; onChange: (value: number) => void };

export function Wheel({ label, max, value, onChange }: Props) {
  const list = useRef<HTMLDivElement>(null);
  const shown = () => Math.round(list.current!.scrollTop / ITEM_PX);

  useEffect(() => {
    if (shown() !== value) list.current!.scrollTop = value * ITEM_PX;
  }, [value]);

  const set = (next: number) => onChange(Math.min(max, Math.max(0, next)));

  function onKeyDown(event: KeyboardEvent) {
    const next = { ArrowUp: value - 1, ArrowDown: value + 1, PageUp: value - 5, PageDown: value + 5, Home: 0, End: max }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    set(next);
  }

  return (
    <div className="wheel">
      <div
        ref={list}
        className="wheel-list"
        role="spinbutton"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        onKeyDown={onKeyDown}
        onScroll={() => shown() !== value && set(shown())}
      >
        {Array.from({ length: max + 1 }, (_, n) => (
          <div key={n} className={n === value ? "chosen" : undefined} onClick={() => set(n)}>{n}</div>
        ))}
      </div>
      <span aria-hidden="true">{label}</span>
    </div>
  );
}
