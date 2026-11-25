import { Minus, Square, X } from "lucide-react";
import { isTauri, windowControls } from "../lib/platform";
import { Logo } from "./Icons";

export function TitleBar() {
  return (
    <div className="titlebar" data-tauri-drag-region onDoubleClick={() => windowControls.toggleMaximize()}>
      <div className="titlebar-brand" data-tauri-drag-region>
        <Logo size={16} />
        <span data-tauri-drag-region>Prism</span>
      </div>
      {isTauri && (
        <div className="win-controls">
          <button onClick={() => windowControls.minimize()} aria-label="Minimize">
            <Minus size={15} />
          </button>
          <button onClick={() => windowControls.toggleMaximize()} aria-label="Maximize">
            <Square size={12} />
          </button>
          <button className="close" onClick={() => windowControls.close()} aria-label="Close">
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
