import { useState } from "react";
import { GripVertical, X } from "lucide-react";
import { useStore } from "../state/store";
import { Cover } from "./Cover";
import { MiniBars } from "./MiniBars";
import { fmtTime } from "../lib/util";

export function QueuePanel() {
  const open = useStore((s) => s.queueOpen);
  const queue = useStore((s) => s.queue);
  const index = useStore((s) => s.queueIndex);
  const tracks = useStore((s) => s.tracks);
  const label = useStore((s) => s.queueLabel);
  const isPlaying = useStore((s) => s.isPlaying);
  const a = useStore.getState();
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);

  const current = tracks[queue[index]];
  const upcoming = queue.slice(index + 1, index + 201);

  return (
    <aside className={`queue-panel glass ${open ? "open" : ""}`} aria-hidden={!open}>
      <div className="queue-head">
        <h3>Queue</h3>
        <button className="icon-btn sm" onClick={a.toggleQueue}>
          <X size={18} />
        </button>
      </div>
      <div className="queue-scroll">
        {current && (
          <>
            <div className="queue-sub">Now playing</div>
            <div className="queue-item current">
              <Cover coverId={current.coverId} seed={current.album} size={44} radius={6} />
              <div className="qi-meta">
                <div className="ellipsis accent-text">{current.title}</div>
                <small className="ellipsis">{current.artist}</small>
              </div>
              {isPlaying && <MiniBars />}
            </div>
          </>
        )}
        {upcoming.length > 0 && <div className="queue-sub">Next up{label ? ` · from ${label}` : ""}</div>}
        {upcoming.map((id, k) => {
          const qi = index + 1 + k;
          const t = tracks[id];
          if (!t) return null;
          return (
            <div
              key={`${id}-${qi}`}
              className={`queue-item ${drag === qi ? "dragging" : ""} ${over === qi ? "over" : ""}`}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData("text/plain", String(qi));
                setDrag(qi);
              }}
              onDragEnd={() => {
                setDrag(null);
                setOver(null);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(qi);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const from = Number(e.dataTransfer.getData("text/plain"));
                if (!isNaN(from) && from !== qi) a.moveInQueue(from, qi);
                setOver(null);
              }}
              onDoubleClick={() => a.jumpTo(qi)}
            >
              <GripVertical size={14} className="grip" />
              <Cover coverId={t.coverId} seed={t.album} size={40} radius={6} />
              <div className="qi-meta">
                <div className="ellipsis">{t.title}</div>
                <small className="ellipsis">
                  {t.artist} · {fmtTime(t.duration)}
                </small>
              </div>
              <button className="icon-btn sm qi-remove" onClick={() => a.removeFromQueue(qi)} title="Remove">
                <X size={15} />
              </button>
            </div>
          );
        })}
        {!current && <div className="queue-empty">Your queue is empty. Play something!</div>}
      </div>
    </aside>
  );
}
