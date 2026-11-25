import type { AudioFrame } from "./analysis";
import { analysis } from "./analysis";
import { makeCanvas, mix, rgba, SmoothPalette, sizeCanvas, type Visualizer, type VizEnv } from "./types";

const POINTS = 72;
const RIBBONS = 7;

/** Mode 3 — silky flowing ribbons + an oscilloscope thread, with light trails. */
export class RibbonsViz implements Visualizer {
  private c!: HTMLCanvasElement;
  private ctx!: CanvasRenderingContext2D;
  private pal = new SmoothPalette();
  private bands = new Float32Array(POINTS);
  private phase = 0;
  private ys = new Float32Array(POINTS);
  private thick = new Float32Array(POINTS);

  mount(host: HTMLElement) {
    this.c = makeCanvas(host);
    this.ctx = this.c.getContext("2d")!;
  }
  resize(env: VizEnv) {
    sizeCanvas(this.c, env);
  }

  private curve(xs: (i: number) => number, ys: Float32Array, n: number, move: boolean) {
    const ctx = this.ctx;
    if (move) ctx.moveTo(xs(0), ys[0]);
    else ctx.lineTo(xs(0), ys[0]);
    for (let i = 1; i < n - 1; i++) {
      const mx = (xs(i) + xs(i + 1)) / 2, my = (ys[i] + ys[i + 1]) / 2;
      ctx.quadraticCurveTo(xs(i), ys[i], mx, my);
    }
    ctx.lineTo(xs(n - 1), ys[n - 1]);
  }

  render(f: AudioFrame, env: VizEnv) {
    const { ctx } = this;
    const { width: W, height: H, dpr } = env;
    const pal = this.pal;
    pal.update(f.dt);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // fade previous frame -> motion trails (keeps transparency)
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = `rgba(0,0,0,${0.22 + f.beat * 0.25})`;
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = "lighter";

    const src = analysis.bands(POINTS);
    const k = 1 - Math.pow(0.002, f.dt);
    for (let i = 0; i < POINTS; i++) this.bands[i] += (src[i] - this.bands[i]) * k;
    this.phase += f.dt * (0.6 + f.energy * 2.2 + f.beat * 2);

    const cy = H * 0.56;
    const amp = H * (0.12 + f.bass * 0.16 + f.beat * 0.06);
    const step = (W + 120) / (POINTS - 1);
    const xs = (i: number) => -60 + i * step;

    for (let r = 0; r < RIBBONS; r++) {
      const t = r / (RIBBONS - 1);
      const freqA = 1.2 + r * 0.35, freqB = 2.7 - r * 0.2;
      const off = (t - 0.5) * H * 0.18;
      for (let i = 0; i < POINTS; i++) {
        const u = i / (POINTS - 1);
        const env01 = Math.sin(u * Math.PI); // taper at the edges
        const band = this.bands[(i + r * 5) % POINTS];
        const wave =
          Math.sin(u * Math.PI * freqA + this.phase * (0.8 + t * 0.6) + r) * 0.6 +
          Math.sin(u * Math.PI * freqB - this.phase * 0.7 + r * 2.1) * 0.4;
        this.ys[i] = cy + off * env01 + wave * amp * env01 * (0.45 + band * 1.2);
        this.thick[i] = (2 + band * 26 + f.bass * 10) * env01 * (0.4 + (1 - Math.abs(t - 0.5)) * 0.8);
      }
      const col = mix(pal.primary, pal.secondary, t);
      const grad = ctx.createLinearGradient(0, 0, W, 0);
      grad.addColorStop(0, rgba(col, 0));
      grad.addColorStop(0.25, rgba(col, 0.28 + f.energy * 0.25));
      grad.addColorStop(0.5, rgba(mix(col, [255, 255, 255], 0.15 + f.beat * 0.3), 0.36 + f.energy * 0.3));
      grad.addColorStop(0.75, rgba(col, 0.28 + f.energy * 0.25));
      grad.addColorStop(1, rgba(col, 0));

      // filled ribbon: top edge forward, bottom edge back
      ctx.beginPath();
      const top = new Float32Array(POINTS), bot = new Float32Array(POINTS);
      for (let i = 0; i < POINTS; i++) {
        top[i] = this.ys[i] - this.thick[i];
        bot[POINTS - 1 - i] = this.ys[i] + this.thick[i];
      }
      this.curve(xs, top, POINTS, true);
      this.curve((i) => xs(POINTS - 1 - i), bot, POINTS, false);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      // bright spine
      ctx.beginPath();
      this.curve(xs, this.ys, POINTS, true);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // oscilloscope thread from the raw waveform
    const wave = f.wave;
    const n = 160;
    const stride = Math.floor(wave.length / n);
    const wy = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = 0; j < stride; j++) s += wave[i * stride + j];
      wy[i] = cy + ((s / stride - 128) / 128) * H * 0.22 * Math.sin((i / (n - 1)) * Math.PI);
    }
    const ws = (W + 40) / (n - 1);
    ctx.beginPath();
    this.curve((i) => -20 + i * ws, wy, n, true);
    ctx.strokeStyle = rgba([255, 255, 255], 0.35 + f.energy * 0.5);
    ctx.lineWidth = 1.5;
    ctx.shadowColor = rgba(pal.secondary, 0.9);
    ctx.shadowBlur = 12;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.globalCompositeOperation = "source-over";
  }

  dispose() {
    this.c.remove();
  }
}
