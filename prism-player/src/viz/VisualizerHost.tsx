import { useEffect, useRef } from "react";
import type { VizMode } from "../lib/types";
import { analysis } from "./analysis";
import type { Visualizer, VizEnv } from "./types";
import { OrbitViz } from "./orbit";
import { RibbonsViz } from "./ribbons";
import { RetroViz } from "./retro";

interface Props {
  mode: VizMode;
  coverRef: React.RefObject<HTMLElement>;
  stageRef: React.RefObject<HTMLElement>;
  flashRef: React.RefObject<HTMLElement>;
}

async function create(mode: VizMode): Promise<Visualizer> {
  switch (mode) {
    case "nebula": {
      // three.js is only loaded when this mode is first used
      const { NebulaViz } = await import("./nebula");
      return new NebulaViz();
    }
    case "ribbons":
      return new RibbonsViz();
    case "retro":
      return new RetroViz();
    default:
      return new OrbitViz();
  }
}

/**
 * Runs the render loop outside React: one requestAnimationFrame, no state updates,
 * beat effects are written straight to element styles.
 */
export function VisualizerHost({ mode, coverRef, stageRef, flashRef }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current!;
    let viz: Visualizer | null = null;
    let raf = 0;
    let alive = true;
    const env: VizEnv = { width: 1, height: 1, dpr: Math.min(window.devicePixelRatio || 1, 2), anchor: { x: 0, y: 0, r: 100 } };
    let coverScale = 1;

    const measure = () => {
      const r = host.getBoundingClientRect();
      env.width = Math.max(1, r.width);
      env.height = Math.max(1, r.height);
      env.dpr = Math.min(window.devicePixelRatio || 1, 2);
      viz?.resize(env);
    };
    const ro = new ResizeObserver(measure);
    ro.observe(host);

    const loop = (now: number) => {
      if (!alive) return;
      raf = requestAnimationFrame(loop);
      const f = analysis.update(now);

      // anchor = centre of the cover, in host coordinates
      const cover = coverRef.current;
      if (cover) {
        const hr = host.getBoundingClientRect();
        const cr = cover.getBoundingClientRect();
        env.anchor.x = cr.left - hr.left + cr.width / 2;
        env.anchor.y = cr.top - hr.top + cr.height / 2;
        env.anchor.r = (cover.offsetWidth / 2) * coverScale;
      } else {
        env.anchor.x = env.width / 2;
        env.anchor.y = env.height / 2;
        env.anchor.r = Math.min(env.width, env.height) * 0.18;
      }

      viz?.render(f, env);

      // ---- beat-driven DOM effects ----
      coverScale = 1 + f.bass * 0.035 + f.beat * 0.045;
      if (cover) cover.style.transform = `scale(${coverScale.toFixed(4)})`;
      const stage = stageRef.current;
      if (stage) {
        const s = f.beat * f.beat * 7;
        const sx = (Math.random() - 0.5) * s, sy = (Math.random() - 0.5) * s;
        stage.style.transform = `translate3d(${sx.toFixed(2)}px, ${sy.toFixed(2)}px, 0) scale(${(1 + f.beat * 0.008).toFixed(4)})`;
      }
      const flash = flashRef.current;
      if (flash) flash.style.opacity = (f.beat * f.beat * 0.22).toFixed(3);
    };

    (async () => {
      const v = await create(mode);
      if (!alive) return;
      await v.mount(host);
      viz = v;
      measure();
      raf = requestAnimationFrame(loop);
    })();

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      viz?.dispose();
      if (coverRef.current) coverRef.current.style.transform = "";
      if (stageRef.current) stageRef.current.style.transform = "";
    };
  }, [mode, coverRef, stageRef, flashRef]);

  return <div ref={hostRef} className="viz-host" key={mode} />;
}
