import type { LyricLine, Lyrics } from "./types";

const TIME_RE = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;

export function parseLrc(text: string): Lyrics {
  const lines: LyricLine[] = [];
  let offset = 0;
  const plain: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const off = raw.match(/^\[offset:\s*([+-]?\d+)\]/i);
    if (off) {
      offset = parseInt(off[1], 10) / 1000;
      continue;
    }
    const stamps: number[] = [];
    let m: RegExpExecArray | null;
    TIME_RE.lastIndex = 0;
    let lastIndex = 0;
    while ((m = TIME_RE.exec(raw))) {
      const frac = m[3] ? parseInt(m[3], 10) / Math.pow(10, m[3].length) : 0;
      stamps.push(parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + frac);
      lastIndex = TIME_RE.lastIndex;
    }
    const content = raw.slice(lastIndex).replace(/<\d+:\d+(?:\.\d+)?>/g, "").trim();
    if (stamps.length) {
      for (const t of stamps) lines.push({ time: Math.max(0, t - offset), text: content });
    } else if (!/^\[[a-z]+:.*\]$/i.test(raw.trim()) && raw.trim()) {
      plain.push(raw.trim());
    }
  }
  if (lines.length) {
    lines.sort((a, b) => a.time - b.time);
    return { synced: true, lines, source: "lrc" };
  }
  return { synced: false, lines: plain.map((text) => ({ time: 0, text })), source: "lrc" };
}

export function plainToLyrics(text: string, source: Lyrics["source"]): Lyrics {
  return {
    synced: false,
    lines: text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .map((text) => ({ time: 0, text })),
    source,
  };
}

/** Binary search for the active line index at time t. */
export function activeLineAt(lines: LyricLine[], t: number): number {
  let lo = 0,
    hi = lines.length - 1,
    ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].time <= t) {
      ans = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return ans;
}
