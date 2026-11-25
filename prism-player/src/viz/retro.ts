import type { AudioFrame } from "./analysis";
import { analysis } from "./analysis";
import { makeCanvas, mix, rgba, SmoothPalette, sizeCanvas, type Visualizer, type VizEnv } from "./types";

const BARS = 48;

/** Mode 4 — retro neon spectrum: LED bars over a synthwave grid with a striped sun. */
export class RetroViz implements Visualizer {
  private c!: HTMLCanvasElement;
  private ctx!: CanvasRenderingContext2D;
  private glow = document.createElement("canvas");
  private gctx = this.glow.getContext("2d")!;
  private glow2 = document.createElement("canvas");
  private g2ctx = this.glow2.getContext("2d")!;
  private pal = new SmoothPalette();
  private level = new Float32Array(BARS);
  private peak = new Float32Array(BARS);
  private peakV = new Float32Array(BARS);
  private scroll = 0;

  mount(host: HTMLElement) {
    this.c = makeCanvas(host);
    this.ctx = this.c.getContext("2d")!;
  }
  resize(env: VizEnv) {
    sizeCanvas(this.c, env);
    this.glow.width = Math.max(1, this.c.width >> 2);
    this.glow.height = Math.max(1, this.c.height >> 2);
    this.glow2.width = Math.max(1, this.c.width >> 3);
    this.glow2.height = Math.max(1, this.c.height >> 3);
  }

  render(f: AudioFrame, env: VizEnv) {
    const { ctx } = this;
    const { width: W, height: H, dpr } = env;
    const pal = this.pal;
    pal.update(f.dt);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const horizon = H * 0.64;

    // sky glow
    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, rgba(pal.dark, 0));
    sky.addColorStop(1, rgba(pal.primary, 0.16 + f.bass * 0.2));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, horizon);

    // striped sun
    const sunR = Math.min(W, H) * (0.2 + f.bass * 0.03 + f.beat * 0.015);
    const sx = W / 2, sy = horizon - sunR * 0.55;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, horizon);
    ctx.clip();
    ctx.beginPath();
    ctx.arc(sx, sy, sunR, 0, Math.PI * 2);
    ctx.clip();
    const sg = ctx.createLinearGradient(0, sy - sunR, 0, sy + sunR);
    sg.addColorStop(0, rgba(mix(pal.secondary, [255, 230, 160], 0.25), 0.85));
    sg.addColorStop(1, rgba(mix(pal.primary, [255, 40, 140], 0.35), 0.85));
    ctx.fillStyle = sg;
    ctx.fillRect(sx - sunR, sy - sunR, sunR * 2, sunR * 2);
    ctx.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 9; i++) {
      const yy = sy + sunR * (-0.1 + i * 0.12) + ((this.scroll * 18) % (sunR * 0.12));
      const h = 2 + i * 1.6;
      ctx.fillRect(sx - sunR, yy, sunR * 2, h);
    }
    ctx.restore();

    // perspective grid floor
    this.scroll += f.dt * (0.35 + f.energy * 1.6 + f.beat * 1.2);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, horizon, W, H - horizon);
    ctx.clip();
    const floor = ctx.createLinearGradient(0, horizon, 0, H);
    floor.addColorStop(0, rgba(pal.dark, 0.6));
    floor.addColorStop(1, rgba(pal.dark, 0.2));
    ctx.fillStyle = floor;
    ctx.fillRect(0, horizon, W, H - horizon);
    ctx.strokeStyle = rgba(pal.secondary, 0.35 + f.beat * 0.4);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = -24; i <= 24; i++) {
      const x0 = W / 2 + i * 30;
      const x1 = W / 2 + i * W * 0.14;
      ctx.moveTo(x0, horizon);
      ctx.lineTo(x1, H);
    }
    const depth = H - horizon;
    for (let i = 0; i < 14; i++) {
      const z = (i + (this.scroll % 1)) / 14;
      const y = horizon + Math.pow(z, 2.4) * depth;
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
    }
    ctx.stroke();
    ctx.restore();

    // LED bars
    const src = analysis.bands(BARS);
    const marginX = W * 0.1;
    const slot = (W - marginX * 2) / BARS;
    const bw = slot * 0.7;
    const maxH = horizon * 0.62;
    const seg = 7, gap = 3;
    const k = 1 - Math.pow(0.0008, f.dt);
    for (let i = 0; i < BARS; i++) {
      const v = Math.pow(src[i], 1.35);
      this.level[i] += (v - this.level[i]) * (v > this.level[i] ? Math.min(1, k * 3) : k * 0.7);
      const h = this.level[i] * maxH;
      if (h >= this.peak[i]) {
        this.peak[i] = h;
        this.peakV[i] = 0;
      } else {
        this.peakV[i] += f.dt * 900;
        this.peak[i] = Math.max(0, this.peak[i] - this.peakV[i] * f.dt);
      }
      const x = marginX + i * slot + (slot - bw) / 2;
      const segs = Math.floor(h / (seg + gap));
      for (let s = 0; s < segs; s++) {
        const t = s / (maxH / (seg + gap));
        const col = t > 0.82 ? ([255, 70, 120] as [number, number, number]) : mix(pal.primary, pal.secondary, t);
        ctx.fillStyle = rgba(col, 0.92);
        const y = horizon - (s + 1) * (seg + gap);
        ctx.fillRect(x, y, bw, seg);
        // reflection
        ctx.fillStyle = rgba(col, 0.14 * (1 - s / segs));
        ctx.fillRect(x, horizon + s * (seg + gap) + gap, bw, seg);
      }
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      ctx.fillRect(x, horizon - this.peak[i] - 4, bw, 2.5);
    }

    // horizon line
    ctx.fillStyle = rgba(mix(pal.secondary, [255, 255, 255], 0.4), 0.9);
    ctx.fillRect(0, horizon - 1, W, 2);

    // cheap neon bloom: downsample twice and add back
    const gw = this.glow.width, gh = this.glow.height;
    this.gctx.clearRect(0, 0, gw, gh);
    this.gctx.drawImage(this.c, 0, 0, gw, gh);
    this.g2ctx.clearRect(0, 0, this.glow2.width, this.glow2.height);
    this.g2ctx.drawImage(this.glow, 0, 0, this.glow2.width, this.glow2.height);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.32 + f.beat * 0.3;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.glow, 0, 0, this.c.width, this.c.height);
    ctx.globalAlpha = 0.28 + f.bass * 0.3;
    ctx.drawImage(this.glow2, 0, 0, this.c.width, this.c.height);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  dispose() {
    this.c.remove();
  }
}
