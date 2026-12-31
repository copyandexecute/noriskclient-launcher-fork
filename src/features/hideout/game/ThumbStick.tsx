import { useRef, type PointerEvent } from "react";
import type { Controls } from "./controls";

const RADIUS = 46;

interface ThumbStickProps {
  controls: () => Controls | undefined;
}

export function ThumbStick({ controls }: ThumbStickProps) {
  const base = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLDivElement>(null);
  const origin = useRef<{ id: number; x: number; y: number } | null>(null);

  const onDown = (event: PointerEvent<HTMLDivElement>) => {
    if (origin.current || event.pointerType === "mouse") return;
    (document.activeElement as HTMLElement | null)?.blur();
    event.currentTarget.setPointerCapture(event.pointerId);
    const area = event.currentTarget.getBoundingClientRect();
    origin.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    if (!base.current || !knob.current) return;
    base.current.style.transform = `translate(${event.clientX - area.left}px, ${event.clientY - area.top}px)`;
    base.current.style.opacity = "1";
    knob.current.style.transform = "translate(0, 0)";
  };

  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    const from = origin.current;
    if (from?.id !== event.pointerId) return;
    const [dx, dy] = [event.clientX - from.x, event.clientY - from.y];
    const force = Math.min(1, Math.hypot(dx, dy) / RADIUS);
    const angle = Math.atan2(dy, dx);
    const [x, y] = [Math.cos(angle) * force, Math.sin(angle) * force];
    controls()?.moveStick(x, y);
    if (knob.current) knob.current.style.transform = `translate(${x * RADIUS}px, ${y * RADIUS}px)`;
  };

  const onUp = (event: PointerEvent<HTMLDivElement>) => {
    if (origin.current?.id !== event.pointerId) return;
    origin.current = null;
    controls()?.moveStick(0, 0);
    if (base.current) base.current.style.opacity = "0";
  };

  return (
    <div
      className="absolute inset-0 touch-none"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      <div ref={base} className="pointer-events-none absolute left-0 top-0 opacity-0 transition-opacity duration-150">
        <div className="absolute -left-14 -top-14 h-28 w-28 rounded-full border-2 border-white/40 bg-black/30" />
        <div ref={knob} className="absolute left-0 top-0">
          <div className="absolute -left-7 -top-7 h-14 w-14 rounded-full border-2 border-white/80 bg-white/40" />
        </div>
      </div>
    </div>
  );
}
