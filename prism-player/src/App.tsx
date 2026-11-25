import { useEffect } from "react";
import { useCurrentTrack, useStore } from "./state/store";
import { useUI } from "./state/ui";
import { engine } from "./audio/engine";
import { applyPalette, DEFAULT_PALETTE, extractPalette } from "./lib/colors";
import { windowControls } from "./lib/platform";
import { TitleBar } from "./components/TitleBar";
import { Sidebar } from "./components/Sidebar";
import { PlayerBar } from "./components/PlayerBar";
import { QueuePanel } from "./components/QueuePanel";
import { NowPlaying } from "./components/NowPlaying";
import { Header } from "./components/Header";
import { ContextMenu, Prompt, SettingsModal, Toasts } from "./components/Overlays";
import { AlbumsView, AlbumView, ArtistsView, ArtistView, HomeView, PlaylistView, SearchView, SongsView } from "./views/Views";

function useAccentFromCover() {
  const track = useCurrentTrack();
  const url = useStore((s) => (track?.coverId ? s.covers[track.coverId] : undefined));
  useEffect(() => {
    let alive = true;
    if (!url) {
      applyPalette(DEFAULT_PALETTE);
      return;
    }
    extractPalette(url)
      .then((p) => alive && applyPalette(p))
      .catch(() => alive && applyPalette(DEFAULT_PALETTE));
    return () => {
      alive = false;
    };
  }, [url]);
  return url;
}

function useMediaSession() {
  const track = useCurrentTrack();
  const url = useStore((s) => (track?.coverId ? s.covers[track.coverId] : undefined));
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    const s = useStore.getState;
    navigator.mediaSession.setActionHandler("play", () => s().togglePlay());
    navigator.mediaSession.setActionHandler("pause", () => s().togglePlay());
    navigator.mediaSession.setActionHandler("previoustrack", () => s().prev());
    navigator.mediaSession.setActionHandler("nexttrack", () => s().next());
    navigator.mediaSession.setActionHandler("seekto", (d) => d.seekTime != null && s().seek(d.seekTime));
  }, []);
  useEffect(() => {
    if (!("mediaSession" in navigator) || !track) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artist,
      album: track.album,
      artwork: url ? [{ src: url, sizes: "640x640", type: "image/jpeg" }] : [],
    });
  }, [track, url]);
}

function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useStore.getState();
      const target = e.target as HTMLElement;
      const typing = target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        if (s.nowPlaying) s.setNowPlaying(false);
        s.navigate({ kind: "search" });
        // focus synchronously so fast typing right after Ctrl+F lands in the box
        const el = document.querySelector<HTMLInputElement>(".search-input");
        el?.focus();
        el?.select();
        return;
      }
      if (e.key === "F11") {
        e.preventDefault();
        windowControls.isFullscreen().then((fs) => windowControls.setFullscreen(!fs));
        return;
      }
      if (typing || useUI.getState().prompt) return;
      switch (e.key) {
        case " ":
          e.preventDefault();
          s.togglePlay();
          break;
        case "ArrowRight":
          e.preventDefault();
          if (e.shiftKey) s.next();
          else s.seek(engine.currentTime + 5);
          break;
        case "ArrowLeft":
          e.preventDefault();
          if (e.shiftKey) s.prev();
          else s.seek(engine.currentTime - 5);
          break;
        case "ArrowUp":
          e.preventDefault();
          s.setVolume(s.volume + 0.05);
          break;
        case "ArrowDown":
          e.preventDefault();
          s.setVolume(s.volume - 0.05);
          break;
        case "v":
        case "V":
          if (!s.nowPlaying && s.queue.length) s.setNowPlaying(true);
          else s.cycleViz();
          break;
        case "n":
        case "N":
          if (s.queue.length || s.nowPlaying) s.setNowPlaying(!s.nowPlaying);
          break;
        case "l":
        case "L":
          if (s.nowPlaying) s.toggleLyrics();
          else if (s.queue.length) {
            useStore.setState({ showLyrics: true });
            s.setNowPlaying(true);
          }
          break;
        case "m":
        case "M":
          s.toggleMute();
          break;
        case "q":
        case "Q":
          s.toggleQueue();
          break;
        case "Escape":
          if (useUI.getState().menu) return;
          if (s.settingsOpen) s.setSettings(false);
          else if (s.nowPlaying) s.setNowPlaying(false);
          else if (s.queueOpen) s.toggleQueue();
          break;
        case "BrowserBack":
          s.back();
          break;
      }
    };
    const onMouse = (e: MouseEvent) => {
      if (e.button === 3) useStore.getState().back();
      if (e.button === 4) useStore.getState().forward();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mouseup", onMouse);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mouseup", onMouse);
    };
  }, []);
}

function MainView() {
  const view = useStore((s) => s.view);
  const key = JSON.stringify(view);
  let content: React.ReactNode;
  switch (view.kind) {
    case "songs": content = <SongsView />; break;
    case "albums": content = <AlbumsView />; break;
    case "artists": content = <ArtistsView />; break;
    case "album": content = <AlbumView id={view.id} />; break;
    case "artist": content = <ArtistView name={view.name} />; break;
    case "playlist": content = <PlaylistView id={view.id} />; break;
    case "search": content = <SearchView />; break;
    default: content = <HomeView />;
  }
  useEffect(() => {
    document.querySelector(".main-scroll")?.scrollTo({ top: 0 });
  }, [key]);
  return (
    <div className="view-anim" key={key}>
      {content}
    </div>
  );
}

export default function App() {
  const ready = useStore((s) => s.ready);
  const queueOpen = useStore((s) => s.queueOpen);
  const coverUrl = useAccentFromCover();
  useMediaSession();
  useShortcuts();

  useEffect(() => {
    void useStore.getState().init();
    const block = (e: MouseEvent) => {
      // keep the native browser menu out of the app (we have our own)
      if (!(e.target as HTMLElement).closest("input, textarea")) e.preventDefault();
    };
    window.addEventListener("contextmenu", block);
    return () => window.removeEventListener("contextmenu", block);
  }, []);

  return (
    <div className={`app ${ready ? "ready" : ""}`}>
      <div className="ambient" aria-hidden>
        {coverUrl && <img key={coverUrl} src={coverUrl} alt="" />}
        <div className="blob b1" />
        <div className="blob b2" />
        <div className="blob b3" />
        <div className="grain" />
      </div>
      <TitleBar />
      <div className={`shell ${queueOpen ? "queue-open" : ""}`}>
        <Sidebar />
        <main className="main glass">
          <div className="main-scroll">
            <div className="main-glow" />
            <Header />
            <MainView />
          </div>
        </main>
        <QueuePanel />
      </div>
      <PlayerBar />
      <NowPlaying />
      <ContextMenu />
      <Prompt />
      <SettingsModal />
      <Toasts />
    </div>
  );
}
