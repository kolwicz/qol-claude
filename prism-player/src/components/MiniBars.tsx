import { useEffect, useRef } from "react";
import { analysis } from "../viz/analysis";

/** Tiny live equalizer next to the song title. */
export function MiniBars() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let raf = 0;
    const bars = Array.from(ref.current!.children) as HTMLElement[];
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      analysis.update(now);
      const b = analysis.bands(4);
      for (let i = 0; i < 4; i++) bars[i].style.transform = `scaleY(${(0.15 + b[i] * 0.85).toFixed(3)})`;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <span className="minibars" ref={ref} aria-hidden>
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}
