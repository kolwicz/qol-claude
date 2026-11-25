import { parseBlob, parseWebStream, type IAudioMetadata } from "music-metadata";
import type { Lyrics, Track } from "./types";
import { browserFile, fileUrl, isTauri, type ScannedFile } from "./platform";
import { basename, dirname, extOf, hash, stripExt } from "./util";

const MIME: Record<string, string> = {
  mp3: "audio/mpeg",
  flac: "audio/flac",
  wav: "audio/wav",
  m4a: "audio/mp4",
  aac: "audio/aac",
  ogg: "audio/ogg",
  opus: "audio/opus",
};

export interface ScanResult {
  track: Track;
  cover?: { id: string; blob: Blob };
  lyrics?: Lyrics;
}

async function parse(file: ScannedFile): Promise<IAudioMetadata> {
  const ext = extOf(file.path);
  const opts = { duration: false, skipPostHeaders: true };
  if (!isTauri) {
    const f = browserFile(file.path);
    if (!f) throw new Error("missing file");
    return parseBlob(f, opts);
  }
  const ctrl = new AbortController();
  const res = await fetch(fileUrl(file.path)!, { signal: ctrl.signal });
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
  try {
    return await parseWebStream(res.body, { mimeType: MIME[ext], size: file.size }, opts);
  } finally {
    ctrl.abort(); // stop streaming the rest of the file
  }
}

async function shrinkCover(data: Uint8Array, mime: string): Promise<Blob | undefined> {
  try {
    const bmp = await createImageBitmap(new Blob([data as BlobPart], { type: mime || "image/jpeg" }));
    const size = Math.min(640, Math.max(bmp.width, bmp.height));
    const scale = size / Math.max(bmp.width, bmp.height);
    const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    return await canvas.convertToBlob({ type: "image/jpeg", quality: 0.88 });
  } catch {
    return undefined;
  }
}

export async function readTrack(file: ScannedFile, folder: string, knownCovers: Set<string>): Promise<ScanResult> {
  const name = stripExt(basename(file.path));
  const ext = extOf(file.path);
  // Filename fallback: "Artist - Title"
  const dash = name.match(/^(?:\d+[\s.-]+)?(.+?)\s+-\s+(.+)$/);
  let meta: IAudioMetadata | null = null;
  try {
    meta = await parse(file);
  } catch {
    meta = null;
  }
  const c = meta?.common;
  const title = c?.title?.trim() || (dash ? dash[2] : name);
  const artist = c?.artist?.trim() || c?.albumArtist?.trim() || (dash ? dash[1] : "Unknown Artist");
  const album = c?.album?.trim() || basename(dirname(file.path)) || "Unknown Album";
  const albumArtist = c?.albumArtist?.trim() || artist;

  const track: Track = {
    id: hash(file.path),
    path: file.path,
    title,
    artist,
    album,
    albumArtist,
    trackNo: c?.trackNumber ?? 0,
    discNo: c?.discNumber ?? 1,
    year: c?.year,
    genre: c?.genres?.[0],
    duration: meta?.format.duration ?? 0,
    lrcPath: file.lrcPath ?? undefined,
    format: (meta?.format.codec || ext).toString().toUpperCase().replace("MPEG 1 LAYER 3", "MP3"),
    size: file.size,
    modified: file.modified,
    addedAt: Date.now(),
    folder,
  };

  const result: ScanResult = { track };
  const pic = c?.picture?.[0];
  if (pic) {
    const coverId = hash(`${albumArtist.toLowerCase()}|${album.toLowerCase()}`);
    track.coverId = coverId;
    if (!knownCovers.has(coverId)) {
      knownCovers.add(coverId);
      const blob = await shrinkCover(pic.data, pic.format);
      if (blob) result.cover = { id: coverId, blob };
      else track.coverId = undefined;
    }
  }

  const lyr = c?.lyrics?.[0];
  if (lyr) {
    if (lyr.syncText?.length) {
      result.lyrics = {
        synced: true,
        source: "embedded",
        lines: lyr.syncText
          .filter((l) => l.timestamp != null)
          .map((l) => ({ time: (l.timestamp ?? 0) / 1000, text: l.text.trim() }))
          .sort((a, b) => a.time - b.time),
      };
    } else if (lyr.text) {
      result.lyrics = { synced: false, source: "embedded", lines: lyr.text.split(/\r?\n/).map((t) => ({ time: 0, text: t.trim() })) };
    }
    if (result.lyrics) track.hasEmbeddedLyrics = true;
  }
  return result;
}

/** Run an async mapper over items with limited concurrency. */
export async function pool<T, R>(items: T[], limit: number, fn: (item: T, i: number) => Promise<R>, onEach?: (done: number) => void): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0, done = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      try {
        out[i] = await fn(items[i], i);
      } catch (e) {
        console.warn("scan failed", items[i], e);
      }
      onEach?.(++done);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}
