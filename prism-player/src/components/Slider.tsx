import { useRef } from "react";

interface Props {
  value: number; // 0..1
  onChange(v: number): void;
  onCommit?(v: number): void;
  className?: string;
  label?: string;
  innerRef?: React.Ref<HTMLDivElement>;
}

/** Pointer-driven slider. The fill is set via a CSS variable so it can also be driven imperatively. */
export function Slider({ value, onChange, onCommit, className = "", label, innerRef }: Props) {
  const ref = useRef<HTMLDivElement | null>(null);
  const valueAt = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect();
    return Math.max(0, Math.min(1, (clientX - r.left) / r.width));
  };
  return (
    <div
      ref={(el) => {
        ref.current = el;
        if (typeof innerRef === "function") innerRef(el);
        else if (innerRef) (innerRef as React.MutableRefObject<HTMLDivElement | null>).current = el;
      }}
      className={`slider ${className}`}
      style={{ "--v": value } as React.CSSProperties}
      role="slider"
      aria-label={label}
      aria-valuenow={Math.round(value * 100)}
      onPointerDown={(e) => {
        const el = e.currentTarget;
        el.setPointerCapture(e.pointerId);
        el.classList.add("dragging");
        onChange(valueAt(e.clientX));
        const move = (ev: PointerEvent) => onChange(valueAt(ev.clientX));
        const up = (ev: PointerEvent) => {
          el.classList.remove("dragging");
          el.removeEventListener("pointermove", move);
          el.removeEventListener("pointerup", up);
          el.removeEventListener("pointercancel", up);
          onCommit?.(valueAt(ev.clientX));
        };
        el.addEventListener("pointermove", move);
        el.addEventListener("pointerup", up);
        el.addEventListener("pointercancel", up);
      }}
      onWheel={(e) => onChange(Math.max(0, Math.min(1, value - Math.sign(e.deltaY) * 0.05)))}
    >
      <div className="slider-track">
        <div className="slider-fill" />
      </div>
      <div className="slider-thumb" />
    </div>
  );
}
