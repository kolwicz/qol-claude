import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { useStore } from "../state/store";

export function Header() {
  const canBack = useStore((s) => s.history.length > 0);
  const canFwd = useStore((s) => s.future.length > 0);
  const search = useStore((s) => s.search);
  const a = useStore.getState();
  return (
    <div className="main-header">
      <div className="hist-btns">
        <button className="round-btn" disabled={!canBack} onClick={a.back} title="Back">
          <ChevronLeft size={20} />
        </button>
        <button className="round-btn" disabled={!canFwd} onClick={a.forward} title="Forward">
          <ChevronRight size={20} />
        </button>
      </div>
      <div className="search-box">
        <Search size={17} />
        <input
          className="search-input"
          placeholder="What do you want to play?"
          value={search}
          onChange={(e) => a.setSearch(e.target.value)}
          onFocus={() => a.navigate({ kind: "search" })}
          onKeyDown={(e) => {
            if (e.key === "Escape") (e.target as HTMLInputElement).blur();
          }}
          spellCheck={false}
        />
        {search && (
          <button className="icon-btn sm" onClick={() => a.setSearch("")}>
            <X size={16} />
          </button>
        )}
        <kbd>Ctrl F</kbd>
      </div>
    </div>
  );
}
