import type { Palette } from "./types";

type RGB = [number, number, number];

export const DEFAULT_PALETTE: Palette = {
  primary: [167, 112, 255],
  secondary: [64, 210, 255],
  dark: [22, 16, 38],
};

function rgbToHsl([r, g, b]: RGB): RGB {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return [h, s, l];
}

function hslToRgb([h, s, l]: RGB): RGB {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

function hueDist(a: number, b: number) {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

const cache = new Map<string, Palette>();

export async function extractPalette(url: string): Promise<Palette> {
  const hit = cache.get(url);
  if (hit) return hit;
  const img = new Image();
  img.decoding = "async";
  img.src = url;
  await img.decode();
  const S = 48;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, S, S);
  const data = ctx.getImageData(0, 0, S, S).data;

  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const e = buckets.get(key);
    if (e) { e.n++; e.r += r; e.g += g; e.b += b; }
    else buckets.set(key, { n: 1, r, g, b });
  }

  const cands = [...buckets.values()].map((e) => {
    const rgb: RGB = [e.r / e.n, e.g / e.n, e.b / e.n];
    const hsl = rgbToHsl(rgb);
    const [, s, l] = hsl;
    const lightPenalty = l < 0.12 || l > 0.92 ? 0.08 : 1 - Math.abs(l - 0.5) * 0.9;
    return { rgb, hsl, score: e.n * (0.15 + s * s * 1.6) * lightPenalty, n: e.n };
  });
  cands.sort((a, b) => b.score - a.score);

  const total = S * S;
  const colorful = cands.find((c) => c.hsl[1] > 0.22 && c.n > total * 0.004) ?? cands[0];
  let [h, s] = colorful.hsl;
  const grayscale = colorful.hsl[1] < 0.22;
  if (grayscale) {
    // Monochrome art: use a cool silver accent with a hint of violet.
    h = 250; s = 0.18;
  }
  const primary = hslToRgb([h, Math.max(s, grayscale ? 0.18 : 0.55), grayscale ? 0.78 : 0.64]);

  const second = cands.find((c) => c.hsl[1] > 0.22 && hueDist(c.hsl[0], h) > 35 && c.n > total * 0.003);
  const secondary = second
    ? hslToRgb([second.hsl[0], Math.max(second.hsl[1], 0.5), 0.6])
    : hslToRgb([h + (grayscale ? 0 : 42), grayscale ? 0.1 : Math.max(s, 0.5), grayscale ? 0.55 : 0.6]);
  const dark = hslToRgb([h, grayscale ? 0.06 : Math.min(0.45, s * 0.6), 0.1]);

  const p: Palette = { primary, secondary, dark };
  cache.set(url, p);
  return p;
}

export const rgbStr = (c: RGB, a = 1) => (a === 1 ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${a})`);

/** Live palette the visualizers read every frame (no React involved). */
export const livePalette: { current: Palette } = { current: DEFAULT_PALETTE };

export function applyPalette(p: Palette) {
  livePalette.current = p;
  const root = document.documentElement.style;
  root.setProperty("--accent", rgbStr(p.primary));
  root.setProperty("--accent-2", rgbStr(p.secondary));
  root.setProperty("--accent-dark", rgbStr(p.dark));
}
