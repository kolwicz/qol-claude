import { ListMusic, MicVocal, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Sparkles, Volume1, Volume2, VolumeX } from "lucide-react";
import { useCurrentTrack, useStore } from "../state/store";
import { Cover } from "./Cover";
import { PauseIcon, PlayIcon } from "./Icons";
import { SeekBar } from "./SeekBar";
import { Slider } from "./Slider";
import { MiniBars } from "./MiniBars";

export function PlayerBar() {
  const track = useCurrentTrack();
  const isPlaying = useStore((s) => s.isPlaying);
  const shuffle = useStore((s) => s.shuffle);
  const repeat = useStore((s) => s.repeat);
  const volume = useStore((s) => s.volume);
  const muted = useStore((s) => s.muted);
  const queueOpen = useStore((s) => s.queueOpen);
  const a = useStore.getState();

  const VolIcon = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  return (
    <footer className="playerbar glass">
      <div className="pb-left">
        {track ? (
          <>
            <button className="pb-cover" onClick={() => a.setNowPlaying(true)} title="Open Now Playing">
              <Cover coverId={track.coverId} seed={track.album} size={56} radius={8} />
              <span className="pb-cover-expand">
                <Sparkles size={16} />
              </span>
            </button>
            <div className="pb-meta">
              <div className="pb-title">
                <span className="ellipsis">{track.title}</span>
                {isPlaying && <MiniBars />}
              </div>
              <button className="pb-artist link ellipsis" onClick={() => a.navigate({ kind: "artist", name: track.artist })}>
                {track.artist}
              </button>
            </div>
          </>
        ) : (
          <div className="pb-empty">Pick something to play</div>
        )}
      </div>

      <div className="pb-center">
        <div className="pb-buttons">
          <button className={`icon-btn ${shuffle ? "active" : ""}`} onClick={a.toggleShuffle} title="Shuffle">
            <Shuffle size={18} />
          </button>
          <button className="icon-btn" onClick={a.prev} title="Previous">
            <SkipBack size={20} fill="currentColor" />
          </button>
          <button className="play-btn" onClick={a.togglePlay} title={isPlaying ? "Pause (Space)" : "Play (Space)"}>
            {isPlaying ? <PauseIcon size={20} /> : <PlayIcon size={20} />}
          </button>
          <button className="icon-btn" onClick={() => a.next()} title="Next">
            <SkipForward size={20} fill="currentColor" />
          </button>
          <button className={`icon-btn ${repeat !== "off" ? "active" : ""}`} onClick={a.cycleRepeat} title={`Repeat: ${repeat}`}>
            {repeat === "one" ? <Repeat1 size={18} /> : <Repeat size={18} />}
          </button>
        </div>
        <SeekBar />
      </div>

      <div className="pb-right">
        <button
          className="icon-btn"
          onClick={() => {
            useStore.setState({ showLyrics: true });
            a.setNowPlaying(true);
          }}
          title="Lyrics"
          disabled={!track}
        >
          <MicVocal size={18} />
        </button>
        <button className={`icon-btn ${queueOpen ? "active" : ""}`} onClick={a.toggleQueue} title="Queue">
          <ListMusic size={18} />
        </button>
        <button className="icon-btn" onClick={() => a.setNowPlaying(true)} title="Visualizer" disabled={!track}>
          <Sparkles size={18} />
        </button>
        <div className="volume">
          <button className="icon-btn" onClick={a.toggleMute} title="Mute">
            <VolIcon size={18} />
          </button>
          <Slider value={muted ? 0 : volume} onChange={a.setVolume} label="Volume" className="vol-slider" />
        </div>
      </div>
    </footer>
  );
}
