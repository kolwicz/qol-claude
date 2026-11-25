# Prism

A glassy desktop music player for your local library — Spotify-style layout, four live audio
visualizers, and synced lyrics. Built with Tauri 2 + React + TypeScript (Vite).

## Features

- **Library**: pick a folder (scanned recursively) of MP3 / FLAC / WAV / M4A (also AAC, OGG, Opus).
  Tags, cover art and duration come from `music-metadata`. Songs, Albums, Artists views.
- **Playlists**: create, rename, delete, drag songs to reorder, drag songs (or whole albums) onto a
  playlist in the sidebar to add them, drag playlists to reorder them.
- **Player**: play/pause, next/prev, shuffle, repeat (off / all / one), seek, volume, queue panel
  (reorder, remove, jump). Windows media keys + overlay via the Media Session API.
- **Search** across songs, albums and artists.
- **Now Playing**: fullscreen mode with the visualizer behind everything. Modes (click or press `V`):
  1. **Orbit** – circular spectrum around a spinning record, shockwave rings on the beat
  2. **Nebula** – 26k-particle Three.js galaxy that swirls with the mids and explodes on the bass
  3. **Ribbons** – flowing light ribbons + oscilloscope thread with motion trails
  4. **Neon** – retro LED spectrum bars, synthwave sun and grid, neon bloom
- Colours are pulled from the current album art and glide between songs; bass-spike beat
  detection drives camera shake, flashes and zoom pulses.
- **Synced lyrics**: a `.lrc` file next to the song (same name), embedded lyrics (ID3 SYLT/USLT etc.),
  or — optional, on by default — a lookup on [LRCLIB](https://lrclib.net). Click a line to seek.
- Library, playlists, volume, queue and last position are remembered between sessions.

## Shortcuts

| Key | Action |
| --- | --- |
| Space | Play / pause |
| ← / → | Seek 5s (Shift: previous / next song) |
| ↑ / ↓ | Volume |
| Ctrl + F | Search |
| V | Next visualizer (opens Now Playing) |
| N | Toggle Now Playing |
| L | Toggle lyrics |
| Q | Toggle queue |
| M | Mute |
| F11 | Fullscreen |
| Esc | Close |

## Build the Windows .exe

Prerequisites (Windows): [Node.js 20+](https://nodejs.org), [Rust](https://rustup.rs) and the
Microsoft C++ Build Tools (WebView2 is already part of Windows 10/11).

```bash
cd prism-player
npm install
npm run tauri build
```

The installer lands in `src-tauri/target/release/bundle/nsis/Prism_1.0.0_x64-setup.exe`
(an `.msi` is in `bundle/msi/`, and the bare app is `src-tauri/target/release/prism-player.exe`).

For development with hot reload: `npm run tauri dev`.

There's also a GitHub Actions workflow (`.github/workflows/prism-windows.yml`) that builds the
installer on `windows-latest` and uploads it as a downloadable artifact.

Running `npm run dev` alone opens the UI in a normal browser — handy for UI work; folders are
picked with the browser's directory picker there and aren't remembered after a reload.

## How it's put together

```
src/
  audio/engine.ts        <audio> → MediaElementSource → Analyser (+ Gain → speakers)
  viz/analysis.ts        per-frame FFT bands, smoothing, bass-spike beat detection
  viz/VisualizerHost.tsx single rAF loop, writes beat FX straight to the DOM (no React renders)
  viz/{orbit,nebula,ribbons,retro}.ts
  lib/scan.ts            metadata + cover extraction (covers stored as small JPEG blobs in IndexedDB)
  lib/colors.ts          album-art palette extraction → CSS custom properties
  lib/lyrics.ts          LRC parser
  state/store.ts         zustand store: library, playlists, queue, playback, persistence
src-tauri/src/lib.rs     folder scan, .lrc reading, LRCLIB lookup
```
