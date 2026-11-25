import { useEffect, useRef, useState } from "react";
import { ChevronDown, Expand, ListMusic, MicVocal, Minimize, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Sparkles, Volume2, VolumeX } from "lucide-react";
import { useCurrentTrack, useStore } from "../state/store";
import { VIZ_MODES } from "../lib/types";
import { VisualizerHost } from "../viz/VisualizerHost";
import { windowControls } from "../lib/platform";
import { Cover } from "./Cover";
import { LyricsPanel } from "./Lyrics";
import { SeekBar } from "./SeekBar";
import { PauseIcon, PlayIcon } from "./Icons";
import { Slider } from "./Slider";

export function NowPlaying() {
  const open = useStore((s) => s.nowPlaying);
  // Keep it mounted briefly after closing so the exit animation can play.
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) setMounted(true);
    else {
      const t = setTimeout(() => setMounted(false), 420);
      return () => clearTimeout(t);
    }
  }, [open]);
  if (!mounted) return null;
  return <NowPlayingInner open={open} />;
}

function NowPlayingInner({ open }: { open: boolean }) {
  const track = useCurrentTrack();
  const mode = useStore((s) => s.vizMode);
  const showLyrics = useStore((s) => s.showLyrics);
  const isPlaying = useStore((s) => s.isPlaying);
  const shuffle = useStore((s) => s.shuffle);
  const repeat = useStore((s) => s.repeat);
  const volume = useStore((s) => s.volume);
  const muted = useStore((s) => s.muted);
  const label = useStore((s) => s.queueLabel);
  const coverUrl = useStore((s) => (track?.coverId ? s.covers[track.coverId] : undefined));
  const a = useStore.getState();

  const coverRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [idle, setIdle] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    const r = requestAnimationFrame(() => setVisible(open));
    return () => cancelAnimationFrame(r);
  }, [open]);

  // hide chrome when the mouse rests
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const wake = () => {
      setIdle(false);
      clearTimeout(t);
      t = setTimeout(() => setIdle(true), 3200);
    };
    wake();
    const el = rootRef.current!;
    el.addEventListener("pointermove", wake);
    el.addEventListener("pointerdown", wake);
    window.addEventListener("keydown", wake);
    return () => {
      clearTimeout(t);
      el.removeEventListener("pointermove", wake);
      el.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
    };
  }, []);

  useEffect(() => {
    windowControls.isFullscreen().then(setFullscreen).catch(() => {});
    return () => {
      void windowControls.setFullscreen(false);
    };
  }, []);

  const toggleFs = async () => {
    const next = !fullscreen;
    await windowControls.setFullscreen(next);
    setFullscreen(next);
  };

  return (
    <div ref={rootRef} className={`np ${visible ? "open" : ""} mode-${mode} ${showLyrics ? "with-lyrics" : ""} ${idle && isPlaying ? "idle" : ""}`}>
      <div className="np-bg">
        {coverUrl && <img key={coverUrl} src={coverUrl} alt="" />}
      </div>
      <div className="np-shake" ref={stageRef}>
        <VisualizerHost mode={mode} coverRef={coverRef} stageRef={stageRef} flashRef={flashRef} />
      </div>
      <div className="np-flash" ref={flashRef} />
      <div className="np-vignette" />

      <div className="np-top">
        <button className="icon-btn" onClick={() => a.setNowPlaying(false)} title="Close (Esc)">
          <ChevronDown size={24} />
        </button>
        <div className="np-from">
          <small>Playing from</small>
          <span className="ellipsis">{label || "Library"}</span>
        </div>
        <div className="np-top-right">
          <div className="mode-pills glass">
            {VIZ_MODES.map((m) => (
              <button key={m.id} className={m.id === mode ? "active" : ""} onClick={() => a.setVizMode(m.id)}>
                {m.label}
              </button>
            ))}
          </div>
          <button className="icon-btn" onClick={toggleFs} title="Fullscreen (F11)">
            {fullscreen ? <Minimize size={19} /> : <Expand size={19} />}
          </button>
        </div>
      </div>

      <div className="np-body">
        <div className="np-left">
          <div className="np-cover-wrap" ref={coverRef}>
            <div className={`np-cover ${isPlaying ? "spinning" : ""}`}>
              <Cover coverId={track?.coverId} seed={track?.album} size="100%" radius={0} />
            </div>
          </div>
          <div className="np-meta" key={track?.id}>
            <h1 className="ellipsis">{track?.title ?? "Nothing playing"}</h1>
            <button
              className="link ellipsis"
              onClick={() => track && a.navigate({ kind: "artist", name: track.artist })}
            >
              {track?.artist}
            </button>
          </div>
        </div>
        {showLyrics && (
          <div className="np-lyrics">
            <LyricsPanel track={track} />
          </div>
        )}
      </div>

      <div className="np-controls glass">
        <SeekBar className="np-seek" />
        <div className="np-ctrl-row">
          <div className="np-ctrl-side">
            <button className={`icon-btn ${showLyrics ? "active" : ""}`} onClick={a.toggleLyrics} title="Lyrics (L)">
              <MicVocal size={19} />
            </button>
            <button className="icon-btn" onClick={a.cycleViz} title="Next visualizer (V)">
              <Sparkles size={19} />
            </button>
          </div>
          <div className="pb-buttons">
            <button className={`icon-btn ${shuffle ? "active" : ""}`} onClick={a.toggleShuffle}>
              <Shuffle size={19} />
            </button>
            <button className="icon-btn" onClick={a.prev}>
              <SkipBack size={22} fill="currentColor" />
            </button>
            <button className="play-btn big" onClick={a.togglePlay}>
              {isPlaying ? <PauseIcon size={26} /> : <PlayIcon size={26} />}
            </button>
            <button className="icon-btn" onClick={() => a.next()}>
              <SkipForward size={22} fill="currentColor" />
            </button>
            <button className={`icon-btn ${repeat !== "off" ? "active" : ""}`} onClick={a.cycleRepeat}>
              {repeat === "one" ? <Repeat1 size={19} /> : <Repeat size={19} />}
            </button>
          </div>
          <div className="np-ctrl-side right">
            <button
              className="icon-btn"
              onClick={() => {
                a.setNowPlaying(false);
                if (!useStore.getState().queueOpen) a.toggleQueue();
              }}
              title="Queue"
            >
              <ListMusic size={19} />
            </button>
            <button className="icon-btn" onClick={a.toggleMute}>
              {muted || volume === 0 ? <VolumeX size={19} /> : <Volume2 size={19} />}
            </button>
            <Slider value={muted ? 0 : volume} onChange={a.setVolume} className="vol-slider" label="Volume" />
          </div>
        </div>
      </div>
    </div>
  );
}
