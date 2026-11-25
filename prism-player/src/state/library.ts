import { useMemo } from "react";
import type { Album, Artist, Track } from "../lib/types";
import { collator, hash, normalize } from "../lib/util";
import { useStore } from "./store";

export function sortTracks(list: Track[]) {
  return list.sort(
    (a, b) =>
      collator.compare(a.albumArtist, b.albumArtist) ||
      collator.compare(a.album, b.album) ||
      a.discNo - b.discNo ||
      a.trackNo - b.trackNo ||
      collator.compare(a.title, b.title),
  );
}

export const albumIdOf = (t: Track) => hash(`${t.albumArtist.toLowerCase()}|${t.album.toLowerCase()}`);

interface LibraryIndex {
  songs: Track[]; // sorted by title
  albums: Album[];
  albumMap: Map<string, Album>;
  artists: Artist[];
  artistMap: Map<string, Artist>;
}

let cacheKey: unknown = null;
let cacheVal: LibraryIndex | null = null;

function build(tracks: Record<string, Track>): LibraryIndex {
  const all = Object.values(tracks);
  const songs = all.slice().sort((a, b) => collator.compare(a.title, b.title));
  const albumMap = new Map<string, Album>();
  for (const t of sortTracks(all.slice())) {
    const id = albumIdOf(t);
    let a = albumMap.get(id);
    if (!a) {
      a = { id, name: t.album, artist: t.albumArtist, year: t.year, coverId: t.coverId, trackIds: [], duration: 0 };
      albumMap.set(id, a);
    }
    a.trackIds.push(t.id);
    a.duration += t.duration;
    if (!a.coverId && t.coverId) a.coverId = t.coverId;
    if (!a.year && t.year) a.year = t.year;
  }
  const albums = [...albumMap.values()].sort((a, b) => collator.compare(a.name, b.name));

  const artistMap = new Map<string, Artist>();
  for (const t of all) {
    // credit both track artist and album artist
    for (const name of new Set([t.artist, t.albumArtist])) {
      let ar = artistMap.get(name);
      if (!ar) {
        ar = { name, trackIds: [], albumIds: [] };
        artistMap.set(name, ar);
      }
      ar.trackIds.push(t.id);
      const aid = albumIdOf(t);
      if (name === t.albumArtist && !ar.albumIds.includes(aid)) ar.albumIds.push(aid);
      if (!ar.coverId && t.coverId) ar.coverId = t.coverId;
    }
  }
  for (const ar of artistMap.values()) {
    ar.trackIds = sortTracks(ar.trackIds.map((id) => tracks[id])).map((t) => t.id);
  }
  const artists = [...artistMap.values()].sort((a, b) => collator.compare(a.name, b.name));
  return { songs, albums, albumMap, artists, artistMap };
}

export function useLibrary(): LibraryIndex {
  const tracks = useStore((s) => s.tracks);
  return useMemo(() => {
    if (cacheKey === tracks && cacheVal) return cacheVal;
    cacheKey = tracks;
    cacheVal = build(tracks);
    return cacheVal;
  }, [tracks]);
}

export function searchLibrary(lib: LibraryIndex, q: string) {
  const n = normalize(q.trim());
  if (!n) return { songs: [], albums: [], artists: [] };
  const terms = n.split(/\s+/);
  const match = (s: string) => {
    const h = normalize(s);
    return terms.every((t) => h.includes(t));
  };
  const score = (s: string) => (normalize(s).startsWith(n) ? 0 : 1);
  const songs = lib.songs
    .filter((t) => match(`${t.title} ${t.artist} ${t.album}`))
    .sort((a, b) => score(a.title) - score(b.title))
    .slice(0, 200);
  const albums = lib.albums.filter((a) => match(`${a.name} ${a.artist}`)).slice(0, 24);
  const artists = lib.artists.filter((a) => match(a.name)).sort((a, b) => score(a.name) - score(b.name)).slice(0, 24);
  return { songs, albums, artists };
}
