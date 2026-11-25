import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Clock3, Disc3, ListEnd, ListPlus, ListStart, MoreHorizontal, Play, Plus, Trash2, User } from "lucide-react";
import type { Track } from "../lib/types";
import { fmtTime } from "../lib/util";
import { useStore } from "../state/store";
import { useUI, type MenuItem } from "../state/ui";
import { albumIdOf } from "../state/library";
import { Cover } from "./Cover";
import { MiniBars } from "./MiniBars";
import { DND_TRACKS } from "./Sidebar";

const ROW_H = 58;
const DND_ROW = "application/x-prism-row";

function useVirtual(listRef: React.RefObject<HTMLElement>, count: number) {
  const [range, setRange] = useState<[number, number]>([0, Math.min(count, 30)]);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const scroller = list.closest(".main-scroll") as HTMLElement | null;
    if (!scroller) return setRange([0, count]);
    let raf = 0;
    const calc = () => {
      raf = 0;
      const top = list.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
      const start = Math.max(0, Math.floor((scroller.scrollTop - top) / ROW_H) - 8);
      const end = Math.min(count, Math.ceil((scroller.scrollTop - top + scroller.clientHeight) / ROW_H) + 8);
      setRange((r) => (r[0] === start && r[1] === end ? r : [start, end]));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(calc);
    };
    calc();
    scroller.addEventListener("scroll", onScroll, { passive: true });
    const ro = new ResizeObserver(onScroll);
    ro.observe(scroller);
    return () => {
      scroller.removeEventListener("scroll", onScroll);
      ro.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [listRef, count]);
  return range;
}

export function trackMenu(ids: string[], extra: MenuItem[] = []): MenuItem[] {
  const s = useStore.getState();
  const t = s.tracks[ids[0]];
  const items: MenuItem[] = [
    { label: "Play", icon: <Play size={15} />, onClick: () => s.playTracks(ids, 0, t?.title ?? "") },
    { label: "Play next", icon: <ListStart size={15} />, onClick: () => s.playNext(ids) },
    { label: "Add to queue", icon: <ListEnd size={15} />, onClick: () => s.addToQueue(ids) },
    {
      label: "Add to playlist",
      icon: <ListPlus size={15} />,
      submenu: [
        {
          label: "New playlist",
          icon: <Plus size={15} />,
          onClick: () =>
            useUI.getState().openPrompt({
              title: "Create playlist",
              initial: `My Playlist #${s.playlists.length + 1}`,
              confirm: "Create",
              onSubmit: (name) => {
                s.createPlaylist(name, ids);
                s.toast(`Added to ${name}`);
              },
            }),
        },
        ...(s.playlists.length ? [{ divider: true, label: "" }] : []),
        ...s.playlists.map((p) => ({ label: p.name, onClick: () => s.addToPlaylist(p.id, ids) })),
      ],
    },
  ];
  if (t) {
    items.push(
      { divider: true, label: "" },
      { label: "Go to album", icon: <Disc3 size={15} />, onClick: () => s.navigate({ kind: "album", id: albumIdOf(t) }) },
      { label: "Go to artist", icon: <User size={15} />, onClick: () => s.navigate({ kind: "artist", name: t.artist }) },
    );
  }
  return [...items, ...extra];
}

interface RowProps {
  track: Track;
  index: number;
  number: number;
  isCurrent: boolean;
  isPlaying: boolean;
  selected: boolean;
  showAlbum: boolean;
  showCover: boolean;
  reorderable: boolean;
  dropPos: "above" | "below" | null;
  onPlay(i: number): void;
  onSelect(i: number): void;
  onMenu(e: React.MouseEvent, i: number): void;
  onDragOverRow(e: React.DragEvent, i: number): void;
  onDropRow(e: React.DragEvent, i: number): void;
  onDragStartRow(e: React.DragEvent, i: number): void;
}

const Row = memo(function Row(p: RowProps) {
  const t = p.track;
  const s = useStore.getState();
  return (
    <div
      className={`track-row ${p.isCurrent ? "current" : ""} ${p.selected ? "selected" : ""} ${p.dropPos ? `drop-${p.dropPos}` : ""}`}
      style={{ transform: `translateY(${p.index * ROW_H}px)` }}
      onDoubleClick={() => p.onPlay(p.index)}
      onClick={() => p.onSelect(p.index)}
      onContextMenu={(e) => p.onMenu(e, p.index)}
      draggable
      onDragStart={(e) => p.onDragStartRow(e, p.index)}
      onDragOver={(e) => p.onDragOverRow(e, p.index)}
      onDrop={(e) => p.onDropRow(e, p.index)}
    >
      <div className="tr-num">
        {p.isCurrent && p.isPlaying ? <MiniBars /> : <span className="num">{p.number}</span>}
        <button
          className="tr-play"
          onClick={(e) => {
            e.stopPropagation();
            if (p.isCurrent) s.togglePlay();
            else p.onPlay(p.index);
          }}
        >
          <Play size={14} fill="currentColor" />
        </button>
      </div>
      <div className="tr-title">
        {p.showCover && <Cover coverId={t.coverId} seed={t.album} size={40} radius={5} />}
        <div className="tr-text">
          <div className="tr-name ellipsis">{t.title}</div>
          <button
            className="tr-artist link ellipsis"
            onClick={(e) => {
              e.stopPropagation();
              s.navigate({ kind: "artist", name: t.artist });
            }}
          >
            {t.artist}
          </button>
        </div>
      </div>
      {p.showAlbum && (
        <div className="tr-album ellipsis">
          <button
            className="link ellipsis"
            onClick={(e) => {
              e.stopPropagation();
              s.navigate({ kind: "album", id: albumIdOf(t) });
            }}
          >
            {t.album}
          </button>
        </div>
      )}
      <div className="tr-dur">{fmtTime(t.duration)}</div>
      <button
        className="tr-more icon-btn sm"
        onClick={(e) => {
          e.stopPropagation();
          p.onMenu(e, p.index);
        }}
      >
        <MoreHorizontal size={18} />
      </button>
    </div>
  );
});

interface Props {
  ids: string[];
  label: string;
  showAlbum?: boolean;
  showCover?: boolean;
  numbers?: number[];
  playlistId?: string;
}

export function TrackList({ ids, label, showAlbum = true, showCover = true, numbers, playlistId }: Props) {
  const tracks = useStore((s) => s.tracks);
  const currentId = useStore((s) => s.queue[s.queueIndex]);
  const isPlaying = useStore((s) => s.isPlaying);
  const listRef = useRef<HTMLDivElement>(null);
  const [start, end] = useVirtual(listRef, ids.length);
  const [selected, setSelected] = useState<number | null>(null);
  const [drop, setDrop] = useState<{ i: number; pos: "above" | "below" } | null>(null);
  const openMenu = useUI((u) => u.openMenu);
  const reorderable = !!playlistId;

  useEffect(() => setSelected(null), [ids]);

  const onPlay = useCallback((i: number) => useStore.getState().playTracks(ids, i, label), [ids, label]);
  const onMenu = useCallback(
    (e: React.MouseEvent, i: number) => {
      e.preventDefault();
      setSelected(i);
      const extra: MenuItem[] = playlistId
        ? [
            { divider: true, label: "" },
            {
              label: "Remove from this playlist",
              icon: <Trash2 size={15} />,
              danger: true,
              onClick: () => useStore.getState().removeFromPlaylist(playlistId, i),
            },
          ]
        : [];
      openMenu(e, trackMenu([ids[i]], extra));
    },
    [ids, playlistId, openMenu],
  );
  const onDragStartRow = useCallback(
    (e: React.DragEvent, i: number) => {
      e.dataTransfer.setData(DND_TRACKS, JSON.stringify([ids[i]]));
      if (reorderable) e.dataTransfer.setData(DND_ROW, String(i));
      e.dataTransfer.effectAllowed = "copyMove";
      const ghost = document.createElement("div");
      ghost.className = "drag-ghost";
      ghost.textContent = tracks[ids[i]]?.title ?? "";
      document.body.appendChild(ghost);
      e.dataTransfer.setDragImage(ghost, 12, 12);
      setTimeout(() => ghost.remove(), 0);
    },
    [ids, reorderable, tracks],
  );
  const onDragOverRow = useCallback(
    (e: React.DragEvent, i: number) => {
      if (!reorderable || !e.dataTransfer.types.includes(DND_ROW)) return;
      e.preventDefault();
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const pos = e.clientY < r.top + r.height / 2 ? "above" : "below";
      setDrop((d) => (d?.i === i && d.pos === pos ? d : { i, pos }));
    },
    [reorderable],
  );
  const onDropRow = useCallback(
    (e: React.DragEvent, i: number) => {
      if (!playlistId) return;
      const raw = e.dataTransfer.getData(DND_ROW);
      setDrop(null);
      if (raw === "") return;
      e.preventDefault();
      const from = Number(raw);
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      let to = e.clientY < r.top + r.height / 2 ? i : i + 1;
      if (from < to) to--;
      if (from !== to) useStore.getState().movePlaylistItem(playlistId, from, to);
    },
    [playlistId],
  );

  const rows = [];
  for (let i = start; i < end; i++) {
    const t = tracks[ids[i]];
    if (!t) continue;
    rows.push(
      <Row
        key={`${ids[i]}-${i}`}
        track={t}
        index={i}
        number={numbers ? numbers[i] : i + 1}
        isCurrent={ids[i] === currentId}
        isPlaying={isPlaying}
        selected={selected === i}
        showAlbum={showAlbum}
        showCover={showCover}
        reorderable={reorderable}
        dropPos={drop?.i === i ? drop.pos : null}
        onPlay={onPlay}
        onSelect={setSelected}
        onMenu={onMenu}
        onDragOverRow={onDragOverRow}
        onDropRow={onDropRow}
        onDragStartRow={onDragStartRow}
      />,
    );
  }

  return (
    <div className={`tracklist ${showAlbum ? "" : "no-album"}`} onDragLeave={() => setDrop(null)}>
      <div className="track-head">
        <div className="tr-num">#</div>
        <div>Title</div>
        {showAlbum && <div>Album</div>}
        <div className="tr-dur">
          <Clock3 size={15} />
        </div>
        <div />
      </div>
      <div className="track-body" ref={listRef} style={{ height: ids.length * ROW_H }}>
        {rows}
      </div>
    </div>
  );
}
