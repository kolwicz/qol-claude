import { useState } from "react";
import { Disc3, FolderPlus, Home, Library, ListMusic, Mic2, Music, Pencil, Play, Plus, Search, Settings, Trash2 } from "lucide-react";
import { useStore } from "../state/store";
import { useUI } from "../state/ui";
import type { View } from "../lib/types";
import { Cover } from "./Cover";

export const DND_TRACKS = "application/x-prism-tracks";
const DND_PLAYLIST = "application/x-prism-playlist";

function NavItem({ view, icon, label }: { view: View; icon: React.ReactNode; label: string }) {
  const active = useStore((s) => s.view.kind === view.kind);
  return (
    <button className={`nav-item ${active ? "active" : ""}`} onClick={() => useStore.getState().navigate(view)}>
      {icon}
      <span>{label}</span>
    </button>
  );
}

export function Sidebar() {
  const playlists = useStore((s) => s.playlists);
  const tracks = useStore((s) => s.tracks);
  const view = useStore((s) => s.view);
  const scanning = useStore((s) => s.scanning);
  const a = useStore.getState();
  const { openMenu, openPrompt } = useUI();
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  const newPlaylist = () =>
    openPrompt({
      title: "Create playlist",
      initial: `My Playlist #${playlists.length + 1}`,
      confirm: "Create",
      onSubmit: (name) => {
        const id = a.createPlaylist(name);
        a.navigate({ kind: "playlist", id });
      },
    });

  return (
    <aside className="sidebar">
      <nav className="side-card glass">
        <NavItem view={{ kind: "home" }} icon={<Home size={20} />} label="Home" />
        <button
          className={`nav-item ${view.kind === "search" ? "active" : ""}`}
          onClick={() => {
            a.navigate({ kind: "search" });
            setTimeout(() => document.querySelector<HTMLInputElement>(".search-input")?.focus(), 0);
          }}
        >
          <Search size={20} />
          <span>Search</span>
        </button>
      </nav>

      <section className="side-card glass library-card">
        <div className="lib-head">
          <div className="lib-title">
            <Library size={20} />
            <span>Your Library</span>
          </div>
          <div className="lib-actions">
            <button className="icon-btn sm" title="Add music folder" onClick={() => a.importFolder()}>
              <FolderPlus size={17} />
            </button>
            <button className="icon-btn sm" title="Create playlist" onClick={newPlaylist}>
              <Plus size={18} />
            </button>
          </div>
        </div>

        <div className="lib-nav">
          <NavItem view={{ kind: "songs" }} icon={<Music size={18} />} label="Songs" />
          <NavItem view={{ kind: "albums" }} icon={<Disc3 size={18} />} label="Albums" />
          <NavItem view={{ kind: "artists" }} icon={<Mic2 size={18} />} label="Artists" />
        </div>

        <div className="lib-sub">Playlists</div>
        <div className="playlist-list">
          {playlists.length === 0 && (
            <button className="playlist-empty" onClick={newPlaylist}>
              <Plus size={16} /> Create your first playlist
            </button>
          )}
          {playlists.map((p, i) => {
            const first = p.trackIds.map((id) => tracks[id]).find((t) => t?.coverId);
            const active = view.kind === "playlist" && view.id === p.id;
            return (
              <div
                key={p.id}
                className={`playlist-item ${active ? "active" : ""} ${dropTarget === p.id ? "drop" : ""} ${dragIdx === i ? "dragging" : ""}`}
                draggable
                onClick={() => a.navigate({ kind: "playlist", id: p.id })}
                onDragStart={(e) => {
                  e.dataTransfer.setData(DND_PLAYLIST, String(i));
                  e.dataTransfer.effectAllowed = "move";
                  setDragIdx(i);
                }}
                onDragEnd={() => {
                  setDragIdx(null);
                  setDropTarget(null);
                }}
                onDragOver={(e) => {
                  const types = e.dataTransfer.types;
                  if (types.includes(DND_TRACKS) || types.includes(DND_PLAYLIST)) {
                    e.preventDefault();
                    setDropTarget(p.id);
                  }
                }}
                onDragLeave={() => setDropTarget((d) => (d === p.id ? null : d))}
                onDrop={(e) => {
                  e.preventDefault();
                  setDropTarget(null);
                  const ids = e.dataTransfer.getData(DND_TRACKS);
                  if (ids) return a.addToPlaylist(p.id, JSON.parse(ids));
                  const from = e.dataTransfer.getData(DND_PLAYLIST);
                  if (from !== "") a.movePlaylist(Number(from), i);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  openMenu(e, [
                    { label: "Play", icon: <Play size={15} />, onClick: () => a.playTracks(p.trackIds, 0, p.name) },
                    {
                      label: "Rename",
                      icon: <Pencil size={15} />,
                      onClick: () => openPrompt({ title: "Rename playlist", initial: p.name, confirm: "Save", onSubmit: (n) => a.renamePlaylist(p.id, n) }),
                    },
                    { divider: true, label: "" },
                    { label: "Delete", icon: <Trash2 size={15} />, danger: true, onClick: () => a.deletePlaylist(p.id) },
                  ]);
                }}
              >
                {first ? (
                  <Cover coverId={first.coverId} size={42} radius={6} />
                ) : (
                  <div className="playlist-icon">
                    <ListMusic size={18} />
                  </div>
                )}
                <div className="playlist-meta">
                  <div className="ellipsis">{p.name}</div>
                  <small>
                    Playlist · {p.trackIds.length} song{p.trackIds.length === 1 ? "" : "s"}
                  </small>
                </div>
              </div>
            );
          })}
        </div>

        {scanning && (
          <div className="scan-progress">
            <div className="scan-label">
              Scanning… {scanning.done}/{scanning.total}
            </div>
            <div className="scan-bar">
              <div style={{ width: `${scanning.total ? (scanning.done / scanning.total) * 100 : 0}%` }} />
            </div>
          </div>
        )}
        <button className="nav-item settings-btn" onClick={() => a.setSettings(true)}>
          <Settings size={17} />
          <span>Settings</span>
        </button>
      </section>
    </aside>
  );
}
