import { create } from "zustand";
import type { Playlist, RepeatMode, Track, View, VizMode } from "../lib/types";
import { VIZ_MODES } from "../lib/types";
import { db } from "../lib/db";
import { engine } from "../audio/engine";
import { fileUrl, isTauri, pickFolder, scanFolder, type ScannedFile } from "../lib/platform";
import { pool, readTrack } from "../lib/scan";
import { hash, moveItem, shuffleArray, uid } from "../lib/util";

export interface Toast {
  id: number;
  text: string;
}

interface State {
  ready: boolean;
  tracks: Record<string, Track>;
  folders: string[];
  playlists: Playlist[];
  covers: Record<string, string>;
  scanning: { done: number; total: number; folder: string } | null;

  queue: string[];
  originalQueue: string[] | null;
  queueIndex: number;
  queueLabel: string;
  isPlaying: boolean;
  buffering: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  volume: number;
  muted: boolean;

  view: View;
  history: View[];
  future: View[];
  nowPlaying: boolean;
  queueOpen: boolean;
  settingsOpen: boolean;
  vizMode: VizMode;
  showLyrics: boolean;
  onlineLyrics: boolean;
  search: string;
  toasts: Toast[];
}

interface Actions {
  init(): Promise<void>;
  importFolder(): Promise<void>;
  rescanFolder(folder: string): Promise<void>;
  removeFolder(folder: string): void;

  playTracks(ids: string[], startIndex?: number, label?: string): void;
  togglePlay(): void;
  next(auto?: boolean): void;
  prev(): void;
  seek(t: number): void;
  setVolume(v: number): void;
  toggleMute(): void;
  toggleShuffle(): void;
  cycleRepeat(): void;
  playNext(ids: string[]): void;
  addToQueue(ids: string[]): void;
  removeFromQueue(index: number): void;
  moveInQueue(from: number, to: number): void;
  jumpTo(index: number): void;

  createPlaylist(name?: string, ids?: string[]): string;
  renamePlaylist(id: string, name: string): void;
  deletePlaylist(id: string): void;
  addToPlaylist(id: string, ids: string[]): void;
  removeFromPlaylist(id: string, index: number): void;
  movePlaylistItem(id: string, from: number, to: number): void;
  movePlaylist(from: number, to: number): void;

  navigate(v: View): void;
  back(): void;
  forward(): void;
  setNowPlaying(open: boolean): void;
  toggleQueue(): void;
  setSettings(open: boolean): void;
  setVizMode(m: VizMode): void;
  cycleViz(): void;
  toggleLyrics(): void;
  setOnlineLyrics(on: boolean): void;
  setSearch(q: string): void;
  toast(text: string): void;
}

export type Store = State & Actions;

let toastId = 0;

export const useStore = create<Store>()((set, get) => {
  // ---------- playback internals ----------
  const loadCurrent = (autoplay: boolean, startAt = 0) => {
    const { queue, queueIndex, tracks } = get();
    const id = queue[queueIndex];
    const t = id ? tracks[id] : undefined;
    if (!t) {
      engine.pause();
      set({ isPlaying: false });
      return;
    }
    const url = fileUrl(t.path);
    if (!url) {
      get().toast(`Can't open "${t.title}" — re-import its folder`);
      set({ isPlaying: false });
      return;
    }
    engine.load(url);
    if (startAt > 0) {
      const once = () => {
        engine.seek(startAt);
        engine.audio.removeEventListener("loadedmetadata", once);
      };
      engine.audio.addEventListener("loadedmetadata", once);
    }
    if (autoplay) void engine.play();
    else set({ isPlaying: false });
  };

  const scanFiles = async (folder: string, files: ScannedFile[]) => {
    const existing = get().tracks;
    const known = new Set<string>(Object.keys(get().covers));
    // Skip unchanged files on rescan
    const todo = files.filter((f) => {
      const old = existing[hash(f.path)];
      return !old || old.modified !== f.modified || old.size !== f.size || old.lrcPath !== (f.lrcPath ?? undefined);
    });
    set({ scanning: { done: 0, total: todo.length, folder } });
    const covers: [string, Blob][] = [];
    const newTracks: Record<string, Track> = {};
    let lastFlush = performance.now();
    await pool(
      todo,
      isTauri ? 6 : 4,
      async (f) => {
        const r = await readTrack(f, folder, known);
        const prev = existing[r.track.id];
        if (prev) r.track.addedAt = prev.addedAt;
        if (!r.track.coverId && prev?.coverId && known.has(prev.coverId)) r.track.coverId = prev.coverId;
        newTracks[r.track.id] = r.track;
        if (r.cover) covers.push([r.cover.id, r.cover.blob]);
        if (r.lyrics) await db.setLyrics(r.track.id, r.lyrics);
        else if (prev?.hasEmbeddedLyrics) await db.delLyrics(r.track.id);
      },
      (done) => {
        const now = performance.now();
        if (now - lastFlush > 250 || done === todo.length) {
          lastFlush = now;
          set({ scanning: { done, total: todo.length, folder } });
        }
      },
    );
    if (covers.length) {
      await db.putCovers(covers);
      const urls = { ...get().covers };
      for (const [id, blob] of covers) urls[id] = URL.createObjectURL(blob);
      set({ covers: urls });
    }
    // Drop tracks from this folder that disappeared
    const present = new Set(files.map((f) => f.path));
    const merged: Record<string, Track> = {};
    for (const t of Object.values(get().tracks)) {
      if (t.folder === folder && !present.has(t.path)) continue;
      merged[t.id] = t;
    }
    Object.assign(merged, newTracks);
    set({ tracks: merged, scanning: null });
    return todo.length;
  };

  const pushView = (v: View) => {
    const { view, history } = get();
    if (JSON.stringify(v) === JSON.stringify(view)) return;
    set({ view: v, history: [...history.slice(-50), view], future: [] });
  };

  return {
    ready: false,
    tracks: {},
    folders: [],
    playlists: [],
    covers: {},
    scanning: null,

    queue: [],
    originalQueue: null,
    queueIndex: 0,
    queueLabel: "",
    isPlaying: false,
    buffering: false,
    shuffle: false,
    repeat: "off",
    volume: 0.7,
    muted: false,

    view: { kind: "home" },
    history: [],
    future: [],
    nowPlaying: false,
    queueOpen: false,
    settingsOpen: false,
    vizMode: "orbit",
    showLyrics: true,
    onlineLyrics: true,
    search: "",
    toasts: [],

    async init() {
      const [lib, playlists, prefs, session, coverEntries] = await Promise.all([
        db.getState<{ tracks: Record<string, Track>; folders: string[] }>("library"),
        db.getState<Playlist[]>("playlists"),
        db.getState<Partial<State>>("prefs"),
        db.getState<{ queue: string[]; originalQueue: string[] | null; queueIndex: number; queueLabel: string; position: number }>("session"),
        db.getAllCovers().catch(() => [] as [string, Blob][]),
      ]);
      const covers: Record<string, string> = {};
      for (const [id, blob] of coverEntries) covers[id] = URL.createObjectURL(blob);

      // In browser dev mode files can't be re-opened after reload; start fresh there.
      const tracks = isTauri ? lib?.tracks ?? {} : {};
      set({
        tracks,
        folders: isTauri ? lib?.folders ?? [] : [],
        playlists: playlists ?? [],
        covers,
        volume: prefs?.volume ?? 0.7,
        muted: prefs?.muted ?? false,
        shuffle: prefs?.shuffle ?? false,
        repeat: prefs?.repeat ?? "off",
        vizMode: prefs?.vizMode ?? "orbit",
        showLyrics: prefs?.showLyrics ?? true,
        onlineLyrics: prefs?.onlineLyrics ?? true,
        ready: true,
      });
      engine.setVolume(get().volume, get().muted);

      if (session && session.queue?.length && isTauri) {
        const queue = session.queue.filter((id) => tracks[id]);
        const cur = session.queue[session.queueIndex];
        const idx = Math.max(0, queue.indexOf(cur));
        set({
          queue,
          originalQueue: session.originalQueue?.filter((id) => tracks[id]) ?? null,
          queueIndex: idx,
          queueLabel: session.queueLabel ?? "",
        });
        if (queue.length) loadCurrent(false, queue[idx] === cur ? session.position : 0);
      }
    },

    async importFolder() {
      const picked = await pickFolder();
      if (!picked) return;
      const { folder, files } = picked;
      if (!files.length) {
        get().toast("No audio files found in that folder");
        return;
      }
      if (!get().folders.includes(folder)) set({ folders: [...get().folders, folder] });
      const n = await scanFiles(folder, files);
      get().toast(`Imported ${n} song${n === 1 ? "" : "s"}`);
      if (get().view.kind === "home") pushView({ kind: "songs" });
    },

    async rescanFolder(folder) {
      if (!isTauri) return;
      try {
        const files = await scanFolder(folder);
        const n = await scanFiles(folder, files);
        get().toast(n ? `Updated ${n} song${n === 1 ? "" : "s"}` : "Library is up to date");
      } catch (e) {
        get().toast(`Couldn't scan ${folder}`);
        console.error(e);
      }
    },

    removeFolder(folder) {
      const tracks: Record<string, Track> = {};
      for (const t of Object.values(get().tracks)) if (t.folder !== folder) tracks[t.id] = t;
      set({ tracks, folders: get().folders.filter((f) => f !== folder) });
    },

    // ---------- playback ----------
    playTracks(ids, startIndex = 0, label = "") {
      if (!ids.length) return;
      engine.ensureGraph();
      const start = ids[startIndex] ?? ids[0];
      if (get().shuffle) {
        const rest = shuffleArray(ids.filter((_, i) => i !== startIndex));
        set({ queue: [start, ...rest], originalQueue: ids.slice(), queueIndex: 0, queueLabel: label });
      } else {
        set({ queue: ids.slice(), originalQueue: null, queueIndex: startIndex, queueLabel: label });
      }
      loadCurrent(true);
    },

    togglePlay() {
      const { queue } = get();
      if (!queue.length) {
        const all = Object.keys(get().tracks);
        if (all.length) get().playTracks(all, 0, "Library");
        return;
      }
      if (!engine.audio.src) return loadCurrent(true);
      if (engine.paused) void engine.play();
      else engine.pause();
    },

    next(auto = false) {
      const { queue, queueIndex, repeat } = get();
      if (!queue.length) return;
      if (auto && repeat === "one") {
        engine.seek(0);
        void engine.play();
        return;
      }
      if (queueIndex + 1 < queue.length) {
        set({ queueIndex: queueIndex + 1 });
        loadCurrent(true);
      } else if (repeat !== "off" || !auto) {
        if (repeat === "off" && !auto) {
          // manual skip at end of queue without repeat: stop at the start of the last track
          engine.seek(0);
          engine.pause();
          return;
        }
        set({ queueIndex: 0 });
        loadCurrent(true);
      } else {
        engine.pause();
        engine.seek(0);
        set({ isPlaying: false });
      }
    },

    prev() {
      const { queueIndex, queue } = get();
      if (engine.currentTime > 3 || queueIndex === 0) {
        engine.seek(0);
        return;
      }
      if (!queue.length) return;
      set({ queueIndex: queueIndex - 1 });
      loadCurrent(!engine.paused || get().isPlaying);
    },

    seek(t) {
      engine.seek(t);
    },

    setVolume(v) {
      const volume = Math.max(0, Math.min(1, v));
      set({ volume, muted: volume === 0 ? get().muted : false });
      engine.setVolume(volume, get().muted);
    },

    toggleMute() {
      const muted = !get().muted;
      set({ muted });
      engine.setVolume(get().volume, muted);
    },

    toggleShuffle() {
      const { shuffle, queue, queueIndex, originalQueue } = get();
      const cur = queue[queueIndex];
      if (!shuffle) {
        const upcoming = shuffleArray(queue.filter((_, i) => i !== queueIndex));
        set({ shuffle: true, originalQueue: queue.slice(), queue: cur ? [cur, ...upcoming] : upcoming, queueIndex: 0 });
      } else {
        const base = originalQueue ?? queue;
        // keep any tracks added while shuffled
        const extra = queue.filter((id) => !base.includes(id));
        const restored = [...base, ...extra];
        set({ shuffle: false, originalQueue: null, queue: restored, queueIndex: Math.max(0, restored.indexOf(cur)) });
      }
    },

    cycleRepeat() {
      const order: RepeatMode[] = ["off", "all", "one"];
      set({ repeat: order[(order.indexOf(get().repeat) + 1) % 3] });
    },

    playNext(ids) {
      const { queue, queueIndex } = get();
      if (!queue.length) return get().playTracks(ids, 0, "Queue");
      const q = queue.slice();
      q.splice(queueIndex + 1, 0, ...ids);
      set({ queue: q, originalQueue: get().originalQueue ? [...get().originalQueue!, ...ids] : null });
      get().toast(ids.length === 1 ? "Playing next" : `${ids.length} songs playing next`);
    },

    addToQueue(ids) {
      const { queue } = get();
      if (!queue.length) return get().playTracks(ids, 0, "Queue");
      set({ queue: [...queue, ...ids], originalQueue: get().originalQueue ? [...get().originalQueue!, ...ids] : null });
      get().toast(ids.length === 1 ? "Added to queue" : `Added ${ids.length} songs to queue`);
    },

    removeFromQueue(index) {
      const { queue, queueIndex } = get();
      if (index === queueIndex) return;
      const q = queue.slice();
      q.splice(index, 1);
      set({ queue: q, queueIndex: index < queueIndex ? queueIndex - 1 : queueIndex });
    },

    moveInQueue(from, to) {
      const { queue, queueIndex } = get();
      const cur = queue[queueIndex];
      const q = moveItem(queue, from, to);
      set({ queue: q, queueIndex: q.indexOf(cur) });
    },

    jumpTo(index) {
      set({ queueIndex: index });
      loadCurrent(true);
    },

    // ---------- playlists ----------
    createPlaylist(name, ids = []) {
      const id = uid();
      const n = get().playlists.length + 1;
      set({ playlists: [...get().playlists, { id, name: name || `My Playlist #${n}`, trackIds: ids, createdAt: Date.now() }] });
      return id;
    },
    renamePlaylist(id, name) {
      set({ playlists: get().playlists.map((p) => (p.id === id ? { ...p, name: name.trim() || p.name } : p)) });
    },
    deletePlaylist(id) {
      set({ playlists: get().playlists.filter((p) => p.id !== id) });
      const v = get().view;
      if (v.kind === "playlist" && v.id === id) set({ view: { kind: "home" } });
    },
    addToPlaylist(id, ids) {
      const p = get().playlists.find((x) => x.id === id);
      if (!p) return;
      const fresh = ids.filter((t) => !p.trackIds.includes(t));
      set({ playlists: get().playlists.map((x) => (x.id === id ? { ...x, trackIds: [...x.trackIds, ...fresh] } : x)) });
      get().toast(fresh.length ? `Added to ${p.name}` : `Already in ${p.name}`);
    },
    removeFromPlaylist(id, index) {
      set({
        playlists: get().playlists.map((x) =>
          x.id === id ? { ...x, trackIds: x.trackIds.filter((_, i) => i !== index) } : x,
        ),
      });
    },
    movePlaylistItem(id, from, to) {
      set({ playlists: get().playlists.map((x) => (x.id === id ? { ...x, trackIds: moveItem(x.trackIds, from, to) } : x)) });
    },
    movePlaylist(from, to) {
      set({ playlists: moveItem(get().playlists, from, to) });
    },

    // ---------- ui ----------
    navigate(v) {
      pushView(v);
      if (get().nowPlaying) set({ nowPlaying: false });
    },
    back() {
      const { history, view, future } = get();
      if (!history.length) return;
      set({ view: history[history.length - 1], history: history.slice(0, -1), future: [view, ...future] });
    },
    forward() {
      const { history, view, future } = get();
      if (!future.length) return;
      set({ view: future[0], future: future.slice(1), history: [...history, view] });
    },
    setNowPlaying(open) {
      set({ nowPlaying: open });
    },
    toggleQueue() {
      set({ queueOpen: !get().queueOpen });
    },
    setSettings(open) {
      set({ settingsOpen: open });
    },
    setVizMode(m) {
      set({ vizMode: m });
    },
    cycleViz() {
      const i = VIZ_MODES.findIndex((m) => m.id === get().vizMode);
      set({ vizMode: VIZ_MODES[(i + 1) % VIZ_MODES.length].id });
    },
    toggleLyrics() {
      set({ showLyrics: !get().showLyrics });
    },
    setOnlineLyrics(on) {
      set({ onlineLyrics: on });
    },
    setSearch(q) {
      set({ search: q });
      if (q && get().view.kind !== "search") pushView({ kind: "search" });
    },
    toast(text) {
      const id = ++toastId;
      set({ toasts: [...get().toasts, { id, text }] });
      setTimeout(() => set({ toasts: get().toasts.filter((t) => t.id !== id) }), 2600);
    },
  };
});

// ---------- wire engine events into the store ----------
engine.on("play", () => useStore.setState({ isPlaying: true }));
engine.on("pause", () => useStore.setState({ isPlaying: false }));
engine.on("waiting", () => useStore.setState({ buffering: true }));
engine.on("playing", () => useStore.setState({ buffering: false }));
engine.on("ended", () => useStore.getState().next(true));
engine.on("error", () => {
  const s = useStore.getState();
  const t = s.tracks[s.queue[s.queueIndex]];
  if (t) s.toast(`Couldn't play "${t.title}"`);
});
engine.on("loadedmetadata", () => {
  // Fix up durations that were estimated during the scan.
  const s = useStore.getState();
  const id = s.queue[s.queueIndex];
  const t = s.tracks[id];
  const d = engine.duration;
  if (t && d && Math.abs(t.duration - d) > 1) {
    useStore.setState({ tracks: { ...s.tracks, [id]: { ...t, duration: d } } });
  }
});

// ---------- persistence ----------
let prevLib: unknown, prevFolders: unknown, prevPlaylists: unknown;
let saveTimer: ReturnType<typeof setTimeout> | undefined;

function persist() {
  const s = useStore.getState();
  if (!s.ready) return;
  if (s.tracks !== prevLib || s.folders !== prevFolders) {
    prevLib = s.tracks;
    prevFolders = s.folders;
    void db.setState("library", { tracks: s.tracks, folders: s.folders });
  }
  if (s.playlists !== prevPlaylists) {
    prevPlaylists = s.playlists;
    void db.setState("playlists", s.playlists);
  }
  void db.setState("prefs", {
    volume: s.volume,
    muted: s.muted,
    shuffle: s.shuffle,
    repeat: s.repeat,
    vizMode: s.vizMode,
    showLyrics: s.showLyrics,
    onlineLyrics: s.onlineLyrics,
  });
  saveSession();
}

export function saveSession() {
  const s = useStore.getState();
  if (!s.ready) return;
  void db.setState("session", {
    queue: s.queue,
    originalQueue: s.originalQueue,
    queueIndex: s.queueIndex,
    queueLabel: s.queueLabel,
    position: engine.currentTime,
  });
}

useStore.subscribe((s, p) => {
  if (
    s.tracks === p.tracks &&
    s.playlists === p.playlists &&
    s.folders === p.folders &&
    s.volume === p.volume &&
    s.muted === p.muted &&
    s.shuffle === p.shuffle &&
    s.repeat === p.repeat &&
    s.vizMode === p.vizMode &&
    s.showLyrics === p.showLyrics &&
    s.onlineLyrics === p.onlineLyrics &&
    s.queue === p.queue &&
    s.queueIndex === p.queueIndex
  )
    return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(persist, 400);
});

setInterval(() => {
  if (!engine.paused) saveSession();
}, 5000);
window.addEventListener("beforeunload", saveSession);

// ---------- selectors ----------
export const useCurrentTrack = () =>
  useStore((s) => {
    const id = s.queue[s.queueIndex];
    return id ? s.tracks[id] : undefined;
  });
