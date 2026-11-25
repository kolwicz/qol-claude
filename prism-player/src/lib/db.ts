import { createStore, get, set, del, entries, setMany } from "idb-keyval";

// Separate object stores so big blobs never get loaded with the state.
const stateStore = createStore("prism-state", "kv");
const coverStore = createStore("prism-covers", "covers");
const lyricsStore = createStore("prism-lyrics", "lyrics");

export const db = {
  getState: <T>(key: string) => get<T>(key, stateStore),
  setState: (key: string, value: unknown) => set(key, value, stateStore),

  getAllCovers: () => entries<string, Blob>(coverStore),
  putCovers: (items: [string, Blob][]) => setMany(items, coverStore),

  getLyrics: <T>(id: string) => get<T>(id, lyricsStore),
  setLyrics: (id: string, v: unknown) => set(id, v, lyricsStore),
  delLyrics: (id: string) => del(id, lyricsStore),
};
