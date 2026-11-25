import type { AudioFrame } from "./analysis";
import { livePalette } from "../lib/colors";

export interface Anchor {
  x: number;
  y: number;
  r: number;
}

export interface VizEnv {
  width: number; // css px
  height: number;
  dpr: number;
  anchor: Anchor;
}

export interface Visualizer {
  mount(host: HTMLElement): void | Promise<void>;
  resize(env: VizEnv): void;
  render(f: AudioFrame, env: VizEnv): void;
  dispose(): void;
}

type RGB = [number, number, number];

/** Smoothly follows the album palette so colour changes glide between songs. */
export class SmoothPalette {
  primary: RGB = [...livePalette.current.primary] as RGB;
  secondary: RGB = [...livePalette.current.secondary] as RGB;
  dark: RGB = [...livePalette.current.dark] as RGB;
  update(dt: number) {
    const k = 1 - Math.pow(0.05, dt);
    const p = livePalette.current;
    for (let i = 0; i < 3; i++) {
      this.primary[i] += (p.primary[i] - this.primary[i]) * k;
      this.secondary[i] += (p.secondary[i] - this.secondary[i]) * k;
      this.dark[i] += (p.dark[i] - this.dark[i]) * k;
    }
  }
}

export function rgba(c: RGB, a: number) {
  return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
}

export function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function makeCanvas(host: HTMLElement) {
  const c = document.createElement("canvas");
  c.className = "viz-canvas";
  host.appendChild(c);
  return c;
}

export function sizeCanvas(c: HTMLCanvasElement, env: VizEnv) {
  const w = Math.round(env.width * env.dpr), h = Math.round(env.height * env.dpr);
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
}
