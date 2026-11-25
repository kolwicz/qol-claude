import { useMemo } from "react";
import { Disc3, FolderPlus, ListMusic, Mic2, Music, Pencil, Shuffle, Sparkles, Trash2 } from "lucide-react";
import { useStore } from "../state/store";
import { useUI } from "../state/ui";
import { searchLibrary, useLibrary } from "../state/library";
import { TrackList } from "../components/TrackList";
import { AlbumCard, ArtistCard, PlayFab, useCoverColor } from "../components/Cards";
import { Cover } from "../components/Cover";
import { fmtTime, fmtTotal } from "../lib/util";
import { Logo } from "../components/Icons";

// ---------------------------------------------------------------- hero
function Hero(props: {
  kind: string;
  title: string;
  sub?: React.ReactNode;
  art: React.ReactNode;
  color?: string | null;
  onTitleClick?(): void;
}) {
  return (
    <div className="hero" style={props.color ? ({ "--hero": props.color } as React.CSSProperties) : undefined}>
      <div className="hero-art">{props.art}</div>
      <div className="hero-text">
        <div className="hero-kind">{props.kind}</div>
        <h1 className={`hero-title ${props.title.length > 28 ? "long" : ""}`} onClick={props.onTitleClick}>
          {props.title}
        </h1>
        {props.sub && <div className="hero-sub">{props.sub}</div>}
      </div>
    </div>
  );
}

function ActionRow({ ids, label, children }: { ids: string[]; label: string; children?: React.ReactNode }) {
  const a = useStore.getState();
  return (
    <div className="action-row">
      <PlayFab size={56} onClick={() => a.playTracks(ids, 0, label)} />
      <button
        className="icon-btn lg"
        title="Shuffle play"
        onClick={() => {
          if (!useStore.getState().shuffle) a.toggleShuffle();
          a.playTracks(ids, Math.floor(Math.random() * ids.length), label);
        }}
      >
        <Shuffle size={24} />
      </button>
      {children}
    </div>
  );
}

function Section({ title, children, onMore }: { title: string; children: React.ReactNode; onMore?(): void }) {
  return (
    <section className="section">
      <div className="section-head">
        <h2>{title}</h2>
        {onMore && (
          <button className="link small" onClick={onMore}>
            Show all
          </button>
        )}
      </div>
      {children}
    </section>
  );
}

// ---------------------------------------------------------------- home
function greeting() {
  const h = new Date().getHours();
  return h < 5 ? "Late night vibes" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export function HomeView() {
  const lib = useLibrary();
  const playlists = useStore((s) => s.playlists);
  const tracks = useStore((s) => s.tracks);
  const scanning = useStore((s) => s.scanning);
  const a = useStore.getState();

  const recentAlbums = useMemo(() => {
    const added = new Map<string, number>();
    for (const al of lib.albums) added.set(al.id, Math.max(...al.trackIds.map((id) => tracks[id]?.addedAt ?? 0)));
    return lib.albums.slice().sort((x, y) => (added.get(y.id) ?? 0) - (added.get(x.id) ?? 0));
  }, [lib, tracks]);

  if (!lib.songs.length) {
    return (
      <div className="empty-hero">
        <div className="empty-orb">
          <Logo size={84} />
        </div>
        <h1>Your music, beautifully.</h1>
        <p>Point Prism at a folder of MP3, FLAC, WAV or M4A files. We'll read the tags, artwork and lyrics and build your library.</p>
        <button className="btn primary big" onClick={() => a.importFolder()} disabled={!!scanning}>
          <FolderPlus size={20} /> {scanning ? `Scanning ${scanning.done}/${scanning.total}…` : "Add music folder"}
        </button>
        <div className="empty-tips">
          <span><Sparkles size={14} /> 4 live visualizers</span>
          <span><Mic2 size={14} /> Synced lyrics</span>
          <span><ListMusic size={14} /> Playlists & queue</span>
        </div>
      </div>
    );
  }

  const quick = [
    ...playlists.slice(0, 3).map((p) => ({
      key: p.id,
      title: p.name,
      coverId: p.trackIds.map((id) => tracks[id]).find((t) => t?.coverId)?.coverId,
      ids: p.trackIds,
      go: () => a.navigate({ kind: "playlist", id: p.id }),
    })),
    ...recentAlbums.slice(0, 8).map((al) => ({
      key: al.id,
      title: al.name,
      coverId: al.coverId,
      ids: al.trackIds,
      go: () => a.navigate({ kind: "album", id: al.id }),
    })),
  ].slice(0, 8);

  return (
    <div className="page home">
      <h1 className="greeting">{greeting()}</h1>
      <div className="quick-grid">
        {quick.map((q, i) => (
          <div key={q.key} className="quick-tile" onClick={q.go} style={{ animationDelay: `${i * 30}ms` }}>
            <Cover coverId={q.coverId} seed={q.title} size={64} radius={0} />
            <span className="ellipsis">{q.title}</span>
            <PlayFab size={40} onClick={() => a.playTracks(q.ids, 0, q.title)} />
          </div>
        ))}
      </div>

      <Section title="Recently added" onMore={() => a.navigate({ kind: "albums" })}>
        <div className="card-row">
          {recentAlbums.slice(0, 12).map((al, i) => (
            <AlbumCard key={al.id} album={al} i={i} />
          ))}
        </div>
      </Section>

      <Section title="Your artists" onMore={() => a.navigate({ kind: "artists" })}>
        <div className="card-row">
          {lib.artists
            .slice()
            .sort((x, y) => y.trackIds.length - x.trackIds.length)
            .slice(0, 12)
            .map((ar, i) => (
              <ArtistCard key={ar.name} artist={ar} i={i} />
            ))}
        </div>
      </Section>
    </div>
  );
}

// ---------------------------------------------------------------- songs
export function SongsView() {
  const lib = useLibrary();
  const ids = useMemo(() => lib.songs.map((t) => t.id), [lib]);
  const total = useMemo(() => lib.songs.reduce((s, t) => s + t.duration, 0), [lib]);
  return (
    <div className="page">
      <Hero
        kind="Library"
        title="All Songs"
        color="rgb(120, 90, 255)"
        art={
          <div className="gradient-art liked">
            <Music size={72} />
          </div>
        }
        sub={
          <>
            {ids.length} songs · {fmtTotal(total)}
          </>
        }
      />
      <ActionRow ids={ids} label="All Songs" />
      <TrackList ids={ids} label="All Songs" />
    </div>
  );
}

// ---------------------------------------------------------------- albums / artists grids
export function AlbumsView() {
  const lib = useLibrary();
  return (
    <div className="page">
      <h1 className="page-title">Albums</h1>
      <div className="card-grid">
        {lib.albums.map((al, i) => (
          <AlbumCard key={al.id} album={al} i={i} />
        ))}
      </div>
    </div>
  );
}

export function ArtistsView() {
  const lib = useLibrary();
  return (
    <div className="page">
      <h1 className="page-title">Artists</h1>
      <div className="card-grid">
        {lib.artists.map((ar, i) => (
          <ArtistCard key={ar.name} artist={ar} i={i} />
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- album
export function AlbumView({ id }: { id: string }) {
  const lib = useLibrary();
  const tracks = useStore((s) => s.tracks);
  const album = lib.albumMap.get(id);
  const color = useCoverColor(album?.coverId);
  const a = useStore.getState();
  if (!album) return <div className="page muted-center">Album not found</div>;
  const numbers = album.trackIds.map((tid, i) => tracks[tid]?.trackNo || i + 1);
  return (
    <div className="page">
      <Hero
        kind="Album"
        title={album.name}
        color={color}
        art={<Cover coverId={album.coverId} seed={album.name} size="100%" radius={10} />}
        sub={
          <>
            <button className="link strong" onClick={() => a.navigate({ kind: "artist", name: album.artist })}>
              {album.artist}
            </button>
            {album.year ? ` · ${album.year}` : ""} · {album.trackIds.length} songs, {fmtTotal(album.duration)}
          </>
        }
      />
      <ActionRow ids={album.trackIds} label={album.name} />
      <TrackList ids={album.trackIds} label={album.name} showAlbum={false} showCover={false} numbers={numbers} />
    </div>
  );
}

// ---------------------------------------------------------------- artist
export function ArtistView({ name }: { name: string }) {
  const lib = useLibrary();
  const artist = lib.artistMap.get(name);
  const color = useCoverColor(artist?.coverId);
  if (!artist) return <div className="page muted-center">Artist not found</div>;
  const albums = artist.albumIds.map((id) => lib.albumMap.get(id)!).filter(Boolean);
  return (
    <div className="page">
      <Hero
        kind="Artist"
        title={artist.name}
        color={color}
        art={<Cover coverId={artist.coverId} seed={artist.name} size="100%" round />}
        sub={
          <>
            {artist.trackIds.length} songs · {albums.length} album{albums.length === 1 ? "" : "s"}
          </>
        }
      />
      <ActionRow ids={artist.trackIds} label={artist.name} />
      <Section title="Songs">
        <TrackList ids={artist.trackIds} label={artist.name} />
      </Section>
      {albums.length > 0 && (
        <Section title="Discography">
          <div className="card-grid">
            {albums.map((al, i) => (
              <AlbumCard key={al.id} album={al} i={i} />
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- playlist
function Mosaic({ ids }: { ids: string[] }) {
  const tracks = useStore((s) => s.tracks);
  const covers: string[] = [];
  for (const id of ids) {
    const c = tracks[id]?.coverId;
    if (c && !covers.includes(c)) covers.push(c);
    if (covers.length === 4) break;
  }
  if (covers.length === 0)
    return (
      <div className="gradient-art">
        <ListMusic size={72} />
      </div>
    );
  if (covers.length < 4) return <Cover coverId={covers[0]} size="100%" radius={10} />;
  return (
    <div className="mosaic">
      {covers.map((c) => (
        <Cover key={c} coverId={c} size="100%" radius={0} />
      ))}
    </div>
  );
}

export function PlaylistView({ id }: { id: string }) {
  const p = useStore((s) => s.playlists.find((x) => x.id === id));
  const tracks = useStore((s) => s.tracks);
  const openPrompt = useUI((u) => u.openPrompt);
  const firstCover = p?.trackIds.map((t) => tracks[t]).find((t) => t?.coverId)?.coverId;
  const color = useCoverColor(firstCover);
  const a = useStore.getState();
  if (!p) return <div className="page muted-center">Playlist not found</div>;
  const ids = p.trackIds.filter((t) => tracks[t]);
  const total = ids.reduce((s, t) => s + (tracks[t]?.duration ?? 0), 0);
  const rename = () => openPrompt({ title: "Rename playlist", initial: p.name, confirm: "Save", onSubmit: (n) => a.renamePlaylist(p.id, n) });
  return (
    <div className="page">
      <Hero
        kind="Playlist"
        title={p.name}
        color={color ?? "rgb(90, 110, 160)"}
        onTitleClick={rename}
        art={<Mosaic ids={ids} />}
        sub={
          <>
            {ids.length} songs{ids.length ? `, ${fmtTotal(total)}` : ""}
          </>
        }
      />
      <ActionRow ids={ids} label={p.name}>
        <button className="icon-btn lg" title="Rename" onClick={rename}>
          <Pencil size={20} />
        </button>
        <button className="icon-btn lg" title="Delete playlist" onClick={() => a.deletePlaylist(p.id)}>
          <Trash2 size={20} />
        </button>
      </ActionRow>
      {ids.length ? (
        <>
          <TrackList ids={p.trackIds} label={p.name} playlistId={p.id} />
          <p className="hint">Tip: drag songs to reorder · drag any song onto a playlist in the sidebar to add it</p>
        </>
      ) : (
        <div className="playlist-empty-state">
          <h3>Let's find something for your playlist</h3>
          <p>Right-click any song → Add to playlist, or drag songs onto it in the sidebar.</p>
          <button className="btn ghost" onClick={() => a.navigate({ kind: "songs" })}>
            Browse songs
          </button>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- search
export function SearchView() {
  const lib = useLibrary();
  const q = useStore((s) => s.search);
  const res = useMemo(() => searchLibrary(lib, q), [lib, q]);
  const a = useStore.getState();
  const songIds = useMemo(() => res.songs.map((t) => t.id), [res]);

  if (!q.trim()) {
    return (
      <div className="page">
        <h1 className="page-title">Browse</h1>
        <div className="browse-grid">
          {[
            { label: "Songs", icon: <Music size={40} />, v: { kind: "songs" as const }, c: "#7b5cff" },
            { label: "Albums", icon: <Disc3 size={40} />, v: { kind: "albums" as const }, c: "#ff5f8f" },
            { label: "Artists", icon: <Mic2 size={40} />, v: { kind: "artists" as const }, c: "#16b8a6" },
          ].map((b) => (
            <button key={b.label} className="browse-tile" style={{ background: b.c }} onClick={() => a.navigate(b.v)}>
              <span>{b.label}</span>
              {b.icon}
            </button>
          ))}
        </div>
      </div>
    );
  }

  const top = res.artists[0] && res.artists[0].name.toLowerCase().startsWith(q.toLowerCase().trim()) ? res.artists[0] : null;
  const topSong = res.songs[0];
  const nothing = !res.songs.length && !res.albums.length && !res.artists.length;

  return (
    <div className="page">
      {nothing && (
        <div className="muted-center">
          <h2>No results for “{q}”</h2>
          <p>Check the spelling or try fewer keywords.</p>
        </div>
      )}
      {(top || topSong) && (
        <div className="search-top">
          <Section title="Top result">
            {top ? (
              <div className="top-card" onClick={() => a.navigate({ kind: "artist", name: top.name })}>
                <Cover coverId={top.coverId} seed={top.name} size={96} round />
                <h2 className="ellipsis">{top.name}</h2>
                <span className="pill">Artist</span>
                <PlayFab onClick={() => a.playTracks(top.trackIds, 0, top.name)} />
              </div>
            ) : (
              <div className="top-card" onDoubleClick={() => a.playTracks(songIds, 0, `Search “${q}”`)}>
                <Cover coverId={topSong.coverId} seed={topSong.album} size={96} radius={8} />
                <h2 className="ellipsis">{topSong.title}</h2>
                <div className="muted">
                  <span className="pill">Song</span> {topSong.artist} · {fmtTime(topSong.duration)}
                </div>
                <PlayFab onClick={() => a.playTracks(songIds, 0, `Search “${q}”`)} />
              </div>
            )}
          </Section>
          {res.songs.length > 0 && (
            <Section title="Songs">
              <TrackList ids={songIds.slice(0, 4)} label={`Search “${q}”`} showAlbum={false} />
            </Section>
          )}
        </div>
      )}
      {res.artists.length > 0 && (
        <Section title="Artists">
          <div className="card-row">
            {res.artists.map((ar, i) => (
              <ArtistCard key={ar.name} artist={ar} i={i} />
            ))}
          </div>
        </Section>
      )}
      {res.albums.length > 0 && (
        <Section title="Albums">
          <div className="card-row">
            {res.albums.map((al, i) => (
              <AlbumCard key={al.id} album={al} i={i} />
            ))}
          </div>
        </Section>
      )}
      {res.songs.length > 4 && (
        <Section title={`All songs (${res.songs.length})`}>
          <TrackList ids={songIds} label={`Search “${q}”`} />
        </Section>
      )}
    </div>
  );
}
