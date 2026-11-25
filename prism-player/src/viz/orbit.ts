import type { AudioFrame } from "./analysis";
import { analysis } from "./analysis";
import { makeCanvas, mix, rgba, SmoothPalette, sizeCanvas, type Visualizer, type VizEnv } from "./types";

/** Mode 1 — circular bars radiating from the (circular, spinning) album cover. */
export class OrbitViz implements Visualizer {
  private c!: HTMLCanvasElement;
  private ctx!: CanvasRenderingContext2D;
  private pal = new SmoothPalette();
  private smooth = new Float32Array(96);
  private rings: { r: number; a: number }[] = [];
  private dust = Array.from({ length: 90 }, () => ({
    a: Math.random() * Math.PI * 2,
    d: 1.35 + Math.random() * 1.4,
    s: (Math.random() * 0.5 + 0.2) * (Math.random() < 0.5 ? -1 : 1),
    z: Math.random(),
  }));
  private rot = 0;

  mount(host: HTMLElement) {
    this.c = makeCanvas(host);
    this.ctx = this.c.getContext("2d")!;
  }
  resize(env: VizEnv) {
    sizeCanvas(this.c, env);
  }

  render(f: AudioFrame, env: VizEnv) {
    const { ctx } = this;
    const { dpr } = env;
    const pal = this.pal;
    pal.update(f.dt);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, env.width, env.height);

    const { x, y } = env.anchor;
    const r = env.anchor.r + 10;

    // ambient bloom behind the cover
    const bloomR = r * (2.6 + f.bass * 0.8 + f.beat * 0.4);
    const g = ctx.createRadialGradient(x, y, r * 0.6, x, y, bloomR);
    g.addColorStop(0, rgba(pal.primary, 0.28 + f.bass * 0.3));
    g.addColorStop(0.5, rgba(pal.secondary, 0.08 + f.energy * 0.12));
    g.addColorStop(1, rgba(pal.primary, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, env.width, env.height);

    ctx.globalCompositeOperation = "lighter";

    // shockwave rings on the beat
    if (f.beatHit) this.rings.push({ r, a: 0.55 });
    for (const ring of this.rings) {
      ring.r += f.dt * (220 + r * 0.8);
      ring.a *= Math.pow(0.12, f.dt);
      ctx.beginPath();
      ctx.arc(x, y, ring.r, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(pal.secondary, ring.a);
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    this.rings = this.rings.filter((q) => q.a > 0.02);

    // spectrum ring (mirrored left/right)
    const N = this.smooth.length;
    const bands = analysis.bands(N);
    const k = 1 - Math.pow(0.0005, f.dt);
    for (let i = 0; i < N; i++) {
      const target = bands[i];
      // fast attack, slower release
      this.smooth[i] += (target - this.smooth[i]) * (target > this.smooth[i] ? Math.min(1, k * 2.5) : k * 0.6);
    }
    this.rot += f.dt * (0.05 + f.energy * 0.25);
    const total = N * 2;
    const maxLen = r * (0.55 + f.beat * 0.18);
    const lw = Math.max(2, ((Math.PI * 2 * r) / total) * 0.55);
    ctx.lineCap = "round";
    for (let pass = 0; pass < 2; pass++) {
      ctx.lineWidth = pass === 0 ? lw * 3.2 : lw;
      for (let j = 0; j < total; j++) {
        const i = j < N ? j : total - 1 - j;
        const v = this.smooth[i];
        const len = 3 + Math.pow(v, 1.6) * maxLen;
        const ang = -Math.PI / 2 + (j / total) * Math.PI * 2 + this.rot;
        const cx = Math.cos(ang), cy = Math.sin(ang);
        const col = mix(pal.primary, pal.secondary, i / N);
        ctx.strokeStyle = rgba(col, pass === 0 ? 0.12 + v * 0.12 : 0.55 + v * 0.45);
        ctx.beginPath();
        ctx.moveTo(x + cx * r, y + cy * r);
        ctx.lineTo(x + cx * (r + len), y + cy * (r + len));
        ctx.stroke();
      }
    }

    // inner glowing rim
    ctx.beginPath();
    ctx.arc(x, y, r - 4, 0, Math.PI * 2);
    ctx.strokeStyle = rgba(pal.primary, 0.35 + f.beat * 0.5);
    ctx.lineWidth = 2 + f.beat * 3;
    ctx.stroke();

    // orbiting dust
    for (const d of this.dust) {
      d.a += f.dt * d.s * (0.25 + f.mid * 1.4 + f.beat * 1.5);
      const dist = r * (d.d + f.bass * 0.35 * d.z + f.beat * 0.25);
      const px = x + Math.cos(d.a) * dist, py = y + Math.sin(d.a) * dist * 0.92;
      const size = 1 + d.z * 2.2 + f.treble * 3;
      ctx.fillStyle = rgba(d.z > 0.5 ? pal.secondary : pal.primary, 0.25 + d.z * 0.45 + f.beat * 0.3);
      ctx.beginPath();
      ctx.arc(px, py, size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
  }

  dispose() {
    this.c.remove();
  }
}
