import { useEffect, useState } from "react";
import { Play } from "lucide-react";
import type { Album, Artist } from "../lib/types";
import { useStore } from "../state/store";
import { useUI } from "../state/ui";
import { extractPalette, rgbStr } from "../lib/colors";
import { Cover } from "./Cover";
import { trackMenu } from "./TrackList";
import { DND_TRACKS } from "./Sidebar";

export function PlayFab({ onClick, size = 48 }: { onClick(e: React.MouseEvent): void; size?: number }) {
  return (
    <button
      className="play-fab"
      style={{ width: size, height: size }}
      onClick={(e) => {
        e.stopPropagation();
        onClick(e);
      }}
      title="Play"
    >
      <Play size={size * 0.42} fill="currentColor" />
    </button>
  );
}

export function AlbumCard({ album, i = 0 }: { album: Album; i?: number }) {
  const a = useStore.getState();
  const openMenu = useUI((u) => u.openMenu);
  return (
    <div
      className="card"
      style={{ animationDelay: `${Math.min(i, 20) * 25}ms` }}
      onClick={() => a.navigate({ kind: "album", id: album.id })}
      onContextMenu={(e) => {
        e.preventDefault();
        openMenu(e, trackMenu(album.trackIds));
      }}
      draggable
      onDragStart={(e) => e.dataTransfer.setData(DND_TRACKS, JSON.stringify(album.trackIds))}
    >
      <div className="card-art">
        <Cover coverId={album.coverId} seed={album.name} size="100%" radius={10} />
        <PlayFab onClick={() => a.playTracks(album.trackIds, 0, album.name)} />
      </div>
      <div className="card-title ellipsis">{album.name}</div>
      <div className="card-sub ellipsis">
        {album.year ? `${album.year} · ` : ""}
        {album.artist}
      </div>
    </div>
  );
}

export function ArtistCard({ artist, i = 0 }: { artist: Artist; i?: number }) {
  const a = useStore.getState();
  return (
    <div className="card" style={{ animationDelay: `${Math.min(i, 20) * 25}ms` }} onClick={() => a.navigate({ kind: "artist", name: artist.name })}>
      <div className="card-art">
        <Cover coverId={artist.coverId} seed={artist.name} size="100%" round />
        <PlayFab onClick={() => a.playTracks(artist.trackIds, 0, artist.name)} />
      </div>
      <div className="card-title ellipsis">{artist.name}</div>
      <div className="card-sub">Artist</div>
    </div>
  );
}

/** Pulls a hero colour out of a cover for page headers. */
export function useCoverColor(coverId?: string) {
  const url = useStore((s) => (coverId ? s.covers[coverId] : undefined));
  const [color, setColor] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    if (!url) return setColor(null);
    extractPalette(url)
      .then((p) => alive && setColor(rgbStr(p.primary)))
      .catch(() => alive && setColor(null));
    return () => {
      alive = false;
    };
  }, [url]);
  return color;
}
