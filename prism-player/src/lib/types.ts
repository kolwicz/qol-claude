export interface Track {
  id: string;
  path: string;
  title: string;
  artist: string;
  album: string;
  albumArtist: string;
  trackNo: number;
  discNo: number;
  year?: number;
  genre?: string;
  duration: number;
  coverId?: string;
  lrcPath?: string;
  hasEmbeddedLyrics?: boolean;
  format: string;
  size: number;
  modified: number;
  addedAt: number;
  folder: string;
}

export interface Playlist {
  id: string;
  name: string;
  trackIds: string[];
  createdAt: number;
}

export interface Album {
  id: string;
  name: string;
  artist: string;
  year?: number;
  coverId?: string;
  trackIds: string[];
  duration: number;
}

export interface Artist {
  name: string;
  trackIds: string[];
  albumIds: string[];
  coverId?: string;
}

export type RepeatMode = "off" | "all" | "one";

export type View =
  | { kind: "home" }
  | { kind: "songs" }
  | { kind: "albums" }
  | { kind: "artists" }
  | { kind: "album"; id: string }
  | { kind: "artist"; name: string }
  | { kind: "playlist"; id: string }
  | { kind: "search" };

export type VizMode = "orbit" | "nebula" | "ribbons" | "retro";
export const VIZ_MODES: { id: VizMode; label: string }[] = [
  { id: "orbit", label: "Orbit" },
  { id: "nebula", label: "Nebula" },
  { id: "ribbons", label: "Ribbons" },
  { id: "retro", label: "Neon" },
];

export interface LyricLine {
  time: number; // seconds
  text: string;
}

export interface Lyrics {
  synced: boolean;
  lines: LyricLine[]; // when !synced, time is 0
  source: "lrc" | "embedded" | "lrclib" | "none";
}

export interface Palette {
  primary: [number, number, number];
  secondary: [number, number, number];
  dark: [number, number, number];
}
