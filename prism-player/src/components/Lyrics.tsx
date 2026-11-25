import { useEffect, useRef, useState } from "react";
import { Loader2, MicVocal } from "lucide-react";
import type { Lyrics, Track } from "../lib/types";
import { db } from "../lib/db";
import { fetchLyricsOnline, readText } from "../lib/platform";
import { activeLineAt, parseLrc, plainToLyrics } from "../lib/lyrics";
import { engine } from "../audio/engine";
import { useStore } from "../state/store";

type CachedNone = { source: "none"; fetchedAt: number };
const RETRY_MS = 3 * 24 * 3600 * 1000;

export function useLyrics(track?: Track) {
  const online = useStore((s) => s.onlineLyrics);
  const [state, setState] = useState<{ id?: string; lyrics: Lyrics | null; loading: boolean }>({ lyrics: null, loading: false });

  useEffect(() => {
    if (!track) return setState({ lyrics: null, loading: false });
    let alive = true;
    const done = (l: Lyrics | null) => alive && setState({ id: track.id, lyrics: l, loading: false });
    setState({ id: track.id, lyrics: null, loading: true });

    (async () => {
      // 1) sidecar .lrc wins
      if (track.lrcPath) {
        const txt = await readText(track.lrcPath);
        if (txt) return done(parseLrc(txt));
      }
      // 2) embedded lyrics (saved at scan) or a previous online result
      const cached = await db.getLyrics<Lyrics | CachedNone>(track.id);
      if (cached && cached.source !== "none") return done(cached as Lyrics);
      if (!online) return done(null);
      if (cached && Date.now() - (cached as CachedNone).fetchedAt < RETRY_MS) return done(null);
      // 3) LRCLIB
      const res = await fetchLyricsOnline(track.artist, track.title, track.album, track.duration);
      let lyr: Lyrics | null = null;
      if (res?.syncedLyrics) lyr = { ...parseLrc(res.syncedLyrics), source: "lrclib" };
      else if (res?.plainLyrics) lyr = plainToLyrics(res.plainLyrics, "lrclib");
      await db.setLyrics(track.id, lyr ?? ({ source: "none", fetchedAt: Date.now() } satisfies CachedNone));
      done(lyr);
    })().catch(() => done(null));

    return () => {
      alive = false;
    };
  }, [track?.id, track?.lrcPath, online]); // eslint-disable-line react-hooks/exhaustive-deps

  return state;
}

export function LyricsPanel({ track }: { track?: Track }) {
  const { lyrics, loading } = useLyrics(track);
  const [active, setActive] = useState(-1);
  const scrollRef = useRef<HTMLDivElement>(null);
  const userScrollUntil = useRef(0);
  const seek = useStore((s) => s.seek);

  // follow playback time without re-rendering every frame
  useEffect(() => {
    if (!lyrics?.synced) return setActive(-1);
    let raf = 0;
    let last = -2;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const i = activeLineAt(lyrics.lines, engine.currentTime + 0.18);
      if (i !== last) {
        last = i;
        setActive(i);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [lyrics]);

  useEffect(() => {
    const box = scrollRef.current;
    if (!box || active < 0 || Date.now() < userScrollUntil.current) return;
    const el = box.querySelector<HTMLElement>(`[data-i="${active}"]`);
    if (!el) return;
    box.scrollTo({ top: el.offsetTop - box.clientHeight * 0.36, behavior: "smooth" });
  }, [active]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [lyrics]);

  if (loading)
    return (
      <div className="lyrics lyrics-msg">
        <Loader2 className="spin" size={28} />
      </div>
    );
  if (!lyrics || !lyrics.lines.length)
    return (
      <div className="lyrics lyrics-msg">
        <MicVocal size={34} />
        <p>No lyrics for this one.</p>
        <small>Drop a matching .lrc file next to the song to add synced lyrics.</small>
      </div>
    );

  return (
    <div
      className={`lyrics ${lyrics.synced ? "synced" : "plain"}`}
      ref={scrollRef}
      onWheel={() => (userScrollUntil.current = Date.now() + 3500)}
    >
      <div className="lyrics-pad" />
      {lyrics.lines.map((l, i) => {
        const dist = active < 0 ? 3 : Math.abs(i - active);
        return (
          <p
            key={i}
            data-i={i}
            className={`lyric ${i === active ? "active" : ""} ${i < active ? "past" : ""} ${!l.text ? "gap" : ""}`}
            style={lyrics.synced ? ({ "--d": Math.min(dist, 6) } as React.CSSProperties) : undefined}
            onClick={() => {
              if (!lyrics.synced) return;
              userScrollUntil.current = 0;
              seek(l.time);
            }}
          >
            {l.text || (lyrics.synced ? "♪" : " ")}
          </p>
        );
      })}
      <div className="lyrics-pad" />
      <div className="lyrics-source">
        {lyrics.source === "lrclib" ? "Lyrics from LRCLIB" : lyrics.source === "embedded" ? "Embedded lyrics" : "Lyrics from .lrc file"}
        {!lyrics.synced && " · not synced"}
      </div>
    </div>
  );
}
