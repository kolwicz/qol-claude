import { useEffect, useRef } from "react";
import { engine } from "../audio/engine";
import { fmtTime } from "../lib/util";
import { useStore } from "../state/store";

/**
 * Seek bar updated with requestAnimationFrame straight into the DOM —
 * no React re-render per frame.
 */
export function SeekBar({ className = "" }: { className?: string }) {
  const barRef = useRef<HTMLDivElement>(null);
  const curRef = useRef<HTMLSpanElement>(null);
  const durRef = useRef<HTMLSpanElement>(null);
  const hoverRef = useRef<HTMLDivElement>(null);
  const dragging = useRef<number | null>(null);
  const seek = useStore((s) => s.seek);
  const fallbackDur = useStore((s) => {
    const id = s.queue[s.queueIndex];
    return id ? s.tracks[id]?.duration ?? 0 : 0;
  });

  useEffect(() => {
    let raf = 0;
    let lastTxt = "", lastDur = "";
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const d = engine.duration || fallbackDur;
      const t = dragging.current != null ? dragging.current * d : engine.currentTime;
      const v = d ? t / d : 0;
      barRef.current?.style.setProperty("--v", v.toFixed(5));
      const txt = fmtTime(t);
      if (txt !== lastTxt && curRef.current) curRef.current.textContent = lastTxt = txt;
      const dt = fmtTime(d);
      if (dt !== lastDur && durRef.current) durRef.current.textContent = lastDur = dt;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [fallbackDur]);

  const valueAt = (x: number) => {
    const r = barRef.current!.getBoundingClientRect();
    return Math.max(0, Math.min(1, (x - r.left) / r.width));
  };

  return (
    <div className={`seek ${className}`}>
      <span className="seek-time" ref={curRef}>0:00</span>
      <div
        ref={barRef}
        className="slider seek-slider"
        onPointerMove={(e) => {
          const v = valueAt(e.clientX);
          const h = hoverRef.current;
          if (h) {
            h.style.left = `${v * 100}%`;
            h.textContent = fmtTime(v * (engine.duration || fallbackDur));
          }
        }}
        onPointerDown={(e) => {
          const el = e.currentTarget;
          el.setPointerCapture(e.pointerId);
          el.classList.add("dragging");
          dragging.current = valueAt(e.clientX);
          const move = (ev: PointerEvent) => (dragging.current = valueAt(ev.clientX));
          const up = (ev: PointerEvent) => {
            el.classList.remove("dragging");
            el.removeEventListener("pointermove", move);
            el.removeEventListener("pointerup", up);
            el.removeEventListener("pointercancel", up);
            seek(valueAt(ev.clientX) * (engine.duration || fallbackDur));
            dragging.current = null;
          };
          el.addEventListener("pointermove", move);
          el.addEventListener("pointerup", up);
          el.addEventListener("pointercancel", up);
        }}
      >
        <div className="slider-track">
          <div className="slider-fill" />
        </div>
        <div className="slider-thumb" />
        <div className="seek-hover" ref={hoverRef} />
      </div>
      <span className="seek-time" ref={durRef}>0:00</span>
    </div>
  );
}
