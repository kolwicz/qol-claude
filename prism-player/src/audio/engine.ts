/**
 * Single audio pipeline:  <audio> -> MediaElementSource -> Analyser (taps the signal)
 *                                                       -> Gain (volume) -> speakers
 * The analyser sits before the volume gain so visuals react the same at any volume.
 */
type Listener = () => void;

class AudioEngine {
  readonly audio: HTMLAudioElement;
  ctx: AudioContext | null = null;
  analyser: AnalyserNode | null = null;
  private gain: GainNode | null = null;
  private volume = 0.7;
  private muted = false;
  private listeners = new Map<string, Set<Listener>>();

  constructor() {
    const a = new Audio();
    a.crossOrigin = "anonymous";
    a.preload = "auto";
    this.audio = a;
    for (const ev of ["ended", "play", "pause", "error", "loadedmetadata", "timeupdate", "waiting", "playing"]) {
      a.addEventListener(ev, () => this.emit(ev));
    }
  }

  /** Must be called from a user gesture the first time (autoplay policy). */
  ensureGraph() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    const ctx = new AudioContext({ latencyHint: "playback" });
    const src = ctx.createMediaElementSource(this.audio);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.78;
    analyser.minDecibels = -90;
    analyser.maxDecibels = -12;
    const gain = ctx.createGain();
    src.connect(analyser);
    src.connect(gain);
    gain.connect(ctx.destination);
    this.ctx = ctx;
    this.analyser = analyser;
    this.gain = gain;
    this.audio.volume = 1;
    this.applyVolume();
  }

  private applyVolume() {
    const v = this.muted ? 0 : this.volume * this.volume; // perceptual curve
    if (this.gain && this.ctx) {
      this.gain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.015);
    } else {
      this.audio.volume = v;
    }
  }

  setVolume(v: number, muted: boolean) {
    this.volume = v;
    this.muted = muted;
    this.applyVolume();
  }

  load(url: string) {
    this.audio.src = url;
    this.audio.load();
  }

  async play() {
    this.ensureGraph();
    try {
      await this.audio.play();
    } catch (e) {
      if ((e as DOMException).name !== "AbortError") console.warn("play failed", e);
    }
  }

  pause() {
    this.audio.pause();
  }

  seek(t: number) {
    if (!isFinite(t)) return;
    const d = this.audio.duration;
    this.audio.currentTime = Math.max(0, isFinite(d) ? Math.min(t, d - 0.05) : t);
  }

  get currentTime() {
    return this.audio.currentTime || 0;
  }
  get duration() {
    const d = this.audio.duration;
    return isFinite(d) ? d : 0;
  }
  get paused() {
    return this.audio.paused;
  }

  on(ev: string, fn: Listener) {
    if (!this.listeners.has(ev)) this.listeners.set(ev, new Set());
    this.listeners.get(ev)!.add(fn);
    return () => this.listeners.get(ev)?.delete(fn);
  }
  private emit(ev: string) {
    this.listeners.get(ev)?.forEach((fn) => fn());
  }
}

export const engine = new AudioEngine();
