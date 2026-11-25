import { engine } from "../audio/engine";

export interface AudioFrame {
  freq: Uint8Array;
  wave: Uint8Array;
  bass: number;
  lowMid: number;
  mid: number;
  treble: number;
  energy: number;
  /** decaying impulse, 1 on a beat -> 0 */
  beat: number;
  /** true only on the frame a beat was detected */
  beatHit: boolean;
  time: number;
  dt: number;
}

const HIST = 50;

class Analysis {
  readonly frame: AudioFrame = {
    freq: new Uint8Array(1024),
    wave: new Uint8Array(2048).fill(128),
    bass: 0, lowMid: 0, mid: 0, treble: 0, energy: 0,
    beat: 0, beatHit: false, time: 0, dt: 1 / 60,
  };
  private last = 0;
  private hist = new Float32Array(HIST);
  private histI = 0;
  private lastBeat = 0;
  private prevBass = 0;
  private bandCache = new Map<number, { edges: Int32Array; out: Float32Array }>();

  private avg(from: number, to: number) {
    const f = this.frame.freq;
    let s = 0;
    for (let i = from; i <= to; i++) s += f[i];
    return s / ((to - from + 1) * 255);
  }

  update(now: number): AudioFrame {
    const fr = this.frame;
    if (now === this.last) return fr;
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 1 / 60;
    this.last = now;
    fr.dt = dt;
    fr.time += dt;

    const an = engine.analyser;
    const playing = !engine.paused;
    if (an && playing) {
      if (fr.freq.length !== an.frequencyBinCount) {
        fr.freq = new Uint8Array(an.frequencyBinCount);
        fr.wave = new Uint8Array(an.fftSize);
      }
      an.getByteFrequencyData(fr.freq);
      an.getByteTimeDomainData(fr.wave);
    } else {
      // graceful decay when paused
      for (let i = 0; i < fr.freq.length; i++) fr.freq[i] *= 0.9;
      for (let i = 0; i < fr.wave.length; i++) fr.wave[i] = 128 + (fr.wave[i] - 128) * 0.85;
    }

    const binHz = (engine.ctx?.sampleRate ?? 48000) / ((fr.freq.length || 1024) * 2);
    const b = (hz: number) => Math.max(1, Math.min(fr.freq.length - 1, Math.round(hz / binHz)));
    const bassRaw = this.avg(b(25), b(140));
    const lowMidRaw = this.avg(b(140), b(500));
    const midRaw = this.avg(b(500), b(2500));
    const trebleRaw = this.avg(b(2500), b(11000));

    const k = 1 - Math.pow(0.001, dt); // frame-rate independent smoothing
    fr.bass += (bassRaw - fr.bass) * Math.min(1, k * 1.6);
    fr.lowMid += (lowMidRaw - fr.lowMid) * k;
    fr.mid += (midRaw - fr.mid) * k;
    fr.treble += (trebleRaw - fr.treble) * k;
    fr.energy = fr.bass * 0.45 + fr.lowMid * 0.25 + fr.mid * 0.2 + fr.treble * 0.1;

    // --- beat detection: bass energy spike over a rolling average ---
    const e = bassRaw * bassRaw;
    let mean = 0;
    for (let i = 0; i < HIST; i++) mean += this.hist[i];
    mean /= HIST;
    let v = 0;
    for (let i = 0; i < HIST; i++) v += (this.hist[i] - mean) ** 2;
    const std = Math.sqrt(v / HIST);
    this.hist[this.histI] = e;
    this.histI = (this.histI + 1) % HIST;

    fr.beatHit = false;
    const rising = bassRaw > this.prevBass;
    this.prevBass = bassRaw;
    if (playing && rising && e > mean + std * 1.35 && e > mean * 1.18 && bassRaw > 0.32 && fr.time - this.lastBeat > 0.26) {
      this.lastBeat = fr.time;
      fr.beat = 1;
      fr.beatHit = true;
    } else {
      fr.beat *= Math.pow(0.02, dt); // ~ fast exponential decay
    }
    return fr;
  }

  /** n log-spaced bands between 30Hz and 14kHz, 0..1 */
  bands(n: number): Float32Array {
    let c = this.bandCache.get(n);
    const len = this.frame.freq.length;
    if (!c || c.edges[n] >= len) {
      const binHz = (engine.ctx?.sampleRate ?? 48000) / (len * 2);
      const edges = new Int32Array(n + 1);
      const lo = Math.log(30), hi = Math.log(14000);
      for (let i = 0; i <= n; i++) {
        edges[i] = Math.min(len - 1, Math.max(1, Math.round(Math.exp(lo + ((hi - lo) * i) / n) / binHz)));
      }
      c = { edges, out: new Float32Array(n) };
      this.bandCache.set(n, c);
    }
    const f = this.frame.freq;
    for (let i = 0; i < n; i++) {
      const a = c.edges[i];
      const z = Math.max(a, c.edges[i + 1] - 1);
      let m = 0;
      for (let j = a; j <= z; j++) if (f[j] > m) m = f[j];
      // gentle tilt so highs aren't always flat
      const tilt = 1 + (i / n) * 0.35;
      c.out[i] = Math.min(1, (m / 255) * tilt);
    }
    return c.out;
  }
}

export const analysis = new Analysis();
