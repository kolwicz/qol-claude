// Thin layer over Tauri so the UI also runs in a plain browser (handy for dev).
import { invoke, convertFileSrc } from "@tauri-apps/api/core";

export const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export interface ScannedFile {
  path: string;
  size: number;
  modified: number;
  lrcPath?: string | null;
}

// Browser fallback keeps picked File objects in memory (not persisted between sessions).
const browserFiles = new Map<string, File>();
const browserUrls = new Map<string, string>();

const AUDIO_RE = /\.(mp3|flac|wav|m4a|aac|ogg|opus)$/i;

export async function pickFolder(): Promise<{ folder: string; files: ScannedFile[] } | null> {
  if (isTauri) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const folder = await open({ directory: true, multiple: false, title: "Choose your music folder" });
    if (!folder || Array.isArray(folder)) return null;
    const files = await scanFolder(folder);
    return { folder, files };
  }
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    (input as HTMLInputElement & { webkitdirectory: boolean }).webkitdirectory = true;
    input.onchange = () => {
      const list = Array.from(input.files ?? []);
      if (!list.length) return resolve(null);
      const lrcs = new Set<string>();
      for (const f of list) {
        const p = (f as File & { webkitRelativePath: string }).webkitRelativePath || f.name;
        browserFiles.set(p, f);
        if (/\.lrc$/i.test(p)) lrcs.add(p.toLowerCase());
      }
      const files: ScannedFile[] = [];
      for (const [p, f] of browserFiles) {
        if (!AUDIO_RE.test(p)) continue;
        const lrc = p.replace(AUDIO_RE, ".lrc");
        files.push({
          path: p,
          size: f.size,
          modified: Math.floor(f.lastModified / 1000),
          lrcPath: lrcs.has(lrc.toLowerCase()) ? lrc : null,
        });
      }
      const folder = (list[0] as File & { webkitRelativePath: string }).webkitRelativePath.split("/")[0] || "Music";
      resolve({ folder, files });
    };
    input.click();
  });
}

export async function scanFolder(folder: string): Promise<ScannedFile[]> {
  if (!isTauri) return [];
  return invoke<ScannedFile[]>("scan_folder", { path: folder });
}

export function fileUrl(path: string): string | null {
  if (isTauri) return convertFileSrc(path);
  const cached = browserUrls.get(path);
  if (cached) return cached;
  const f = browserFiles.get(path);
  if (!f) return null;
  const url = URL.createObjectURL(f);
  browserUrls.set(path, url);
  return url;
}

export function browserFile(path: string): File | undefined {
  return browserFiles.get(path);
}

export async function readText(path: string): Promise<string | null> {
  try {
    if (isTauri) return await invoke<string>("read_text_file", { path });
    const f = browserFiles.get(path) ?? [...browserFiles.entries()].find(([k]) => k.toLowerCase() === path.toLowerCase())?.[1];
    return f ? await f.text() : null;
  } catch {
    return null;
  }
}

export interface LrclibResult {
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
  instrumental?: boolean;
}

export async function fetchLyricsOnline(artist: string, title: string, album: string, duration: number): Promise<LrclibResult | null> {
  try {
    if (isTauri) return await invoke<LrclibResult | null>("fetch_lyrics", { artist, title, album, duration });
    const q = new URLSearchParams({ artist_name: artist, track_name: title });
    const res = await fetch(`https://lrclib.net/api/search?${q}`);
    if (!res.ok) return null;
    const arr = (await res.json()) as (LrclibResult & { duration: number })[];
    arr.sort((a, b) => Math.abs(a.duration - duration) + (a.syncedLyrics ? 0 : 30) - (Math.abs(b.duration - duration) + (b.syncedLyrics ? 0 : 30)));
    return arr[0] ?? null;
  } catch {
    return null;
  }
}

// ---- window controls ----
async function win() {
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  return getCurrentWindow();
}
export const windowControls = {
  minimize: async () => isTauri && (await win()).minimize(),
  toggleMaximize: async () => isTauri && (await win()).toggleMaximize(),
  close: async () => isTauri && (await win()).close(),
  async setFullscreen(on: boolean) {
    if (isTauri) return (await win()).setFullscreen(on);
    try {
      if (on && !document.fullscreenElement) await document.documentElement.requestFullscreen();
      if (!on && document.fullscreenElement) await document.exitFullscreen();
    } catch {
      /* ignore */
    }
  },
  async isFullscreen(): Promise<boolean> {
    if (isTauri) return (await win()).isFullscreen();
    return !!document.fullscreenElement;
  },
};
