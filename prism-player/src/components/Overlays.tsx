import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronRight, FolderOpen, RefreshCw, Trash2, X } from "lucide-react";
import { useStore } from "../state/store";
import { useUI, type MenuItem } from "../state/ui";
import { isTauri } from "../lib/platform";

function MenuList({ items, x, y, onDone }: { items: MenuItem[]; x: number; y: number; onDone(): void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x, y });
  const [sub, setSub] = useState<{ i: number; x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    const r = ref.current!.getBoundingClientRect();
    setPos({
      x: Math.min(x, window.innerWidth - r.width - 8),
      y: Math.min(y, window.innerHeight - r.height - 8),
    });
  }, [x, y]);
  return (
    <>
      <div className="ctx-menu glass-strong" ref={ref} style={{ left: pos.x, top: pos.y }} onContextMenu={(e) => e.preventDefault()}>
        {items.map((it, i) =>
          it.divider ? (
            <div key={i} className="ctx-divider" />
          ) : (
            <button
              key={i}
              className={`ctx-item ${it.danger ? "danger" : ""} ${sub?.i === i ? "open" : ""}`}
              onMouseEnter={(e) => {
                if (it.submenu) {
                  const r = e.currentTarget.getBoundingClientRect();
                  const left = r.right + 220 > window.innerWidth ? r.left - 224 : r.right + 4;
                  setSub({ i, x: left, y: r.top - 6 });
                } else setSub(null);
              }}
              onClick={() => {
                if (it.submenu) return;
                it.onClick?.();
                onDone();
              }}
            >
              <span className="ctx-icon">{it.icon}</span>
              <span className="ctx-label">{it.label}</span>
              {it.submenu && <ChevronRight size={15} />}
            </button>
          ),
        )}
      </div>
      {sub && items[sub.i]?.submenu && <MenuList items={items[sub.i].submenu!} x={sub.x} y={sub.y} onDone={onDone} />}
    </>
  );
}

export function ContextMenu() {
  const menu = useUI((u) => u.menu);
  const close = useUI((u) => u.closeMenu);
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest(".ctx-menu")) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("blur", close);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("blur", close);
      window.removeEventListener("resize", close);
    };
  }, [menu, close]);
  if (!menu) return null;
  return <MenuList key={`${menu.x},${menu.y}`} items={menu.items} x={menu.x} y={menu.y} onDone={close} />;
}

export function Prompt() {
  const p = useUI((u) => u.prompt);
  const close = useUI((u) => u.closePrompt);
  const [val, setVal] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (p) {
      setVal(p.initial);
      setTimeout(() => inputRef.current?.select(), 30);
    }
  }, [p]);
  if (!p) return null;
  const submit = () => {
    if (!val.trim()) return;
    p.onSubmit(val.trim());
    close();
  };
  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal glass-strong">
        <div className="modal-head">
          <h3>{p.title}</h3>
          <button className="icon-btn sm" onClick={close}>
            <X size={18} />
          </button>
        </div>
        <input
          ref={inputRef}
          className="text-input"
          value={val}
          onChange={(e) => setVal(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") submit();
            if (e.key === "Escape") close();
            e.stopPropagation();
          }}
          maxLength={100}
        />
        <div className="modal-actions">
          <button className="btn ghost" onClick={close}>
            Cancel
          </button>
          <button className="btn primary" onClick={submit}>
            {p.confirm}
          </button>
        </div>
      </div>
    </div>
  );
}

export function Toasts() {
  const toasts = useStore((s) => s.toasts);
  return (
    <div className="toasts">
      {toasts.map((t) => (
        <div key={t.id} className="toast glass-strong">
          {t.text}
        </div>
      ))}
    </div>
  );
}

export function SettingsModal() {
  const open = useStore((s) => s.settingsOpen);
  const folders = useStore((s) => s.folders);
  const online = useStore((s) => s.onlineLyrics);
  const count = useStore((s) => Object.keys(s.tracks).length);
  const scanning = useStore((s) => s.scanning);
  const a = useStore.getState();
  if (!open) return null;
  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && a.setSettings(false)}>
      <div className="modal settings glass-strong">
        <div className="modal-head">
          <h3>Settings</h3>
          <button className="icon-btn sm" onClick={() => a.setSettings(false)}>
            <X size={18} />
          </button>
        </div>

        <div className="set-section">
          <div className="set-title">Music folders</div>
          <div className="set-sub">{count} songs in your library</div>
          {folders.map((f) => (
            <div className="folder-row" key={f}>
              <FolderOpen size={16} />
              <span className="ellipsis" title={f}>
                {f}
              </span>
              {isTauri && (
                <button className="icon-btn sm" title="Rescan" disabled={!!scanning} onClick={() => a.rescanFolder(f)}>
                  <RefreshCw size={15} />
                </button>
              )}
              <button className="icon-btn sm" title="Remove from library" onClick={() => a.removeFolder(f)}>
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          <button className="btn primary" onClick={() => a.importFolder()} disabled={!!scanning}>
            Add folder
          </button>
        </div>

        <div className="set-section">
          <label className="toggle-row">
            <div>
              <div className="set-title">Find lyrics online</div>
              <div className="set-sub">When a song has no .lrc file or embedded lyrics, look it up on LRCLIB.</div>
            </div>
            <input type="checkbox" className="toggle" checked={online} onChange={(e) => a.setOnlineLyrics(e.target.checked)} />
          </label>
        </div>

        <div className="set-section shortcuts">
          <div className="set-title">Keyboard shortcuts</div>
          <dl>
            <dt>Space</dt><dd>Play / pause</dd>
            <dt>← / →</dt><dd>Seek 5s</dd>
            <dt>Shift + ← / →</dt><dd>Previous / next song</dd>
            <dt>↑ / ↓</dt><dd>Volume</dd>
            <dt>Ctrl + F</dt><dd>Search</dd>
            <dt>V</dt><dd>Next visualizer mode</dd>
            <dt>N</dt><dd>Now Playing</dd>
            <dt>L</dt><dd>Toggle lyrics</dd>
            <dt>F11</dt><dd>Fullscreen</dd>
            <dt>M</dt><dd>Mute</dd>
            <dt>Esc</dt><dd>Close</dd>
          </dl>
        </div>
      </div>
    </div>
  );
}
