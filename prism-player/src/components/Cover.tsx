import { memo } from "react";
import { Music2 } from "lucide-react";
import { useStore } from "../state/store";

interface Props {
  coverId?: string;
  size?: number | string;
  radius?: number | string;
  className?: string;
  round?: boolean;
  seed?: string;
}

function gradFor(seed = "") {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) % 360;
  return `linear-gradient(135deg, hsl(${h} 55% 32%), hsl(${(h + 60) % 360} 60% 18%))`;
}

export const Cover = memo(function Cover({ coverId, size, radius = 8, className = "", round, seed }: Props) {
  const url = useStore((s) => (coverId ? s.covers[coverId] : undefined));
  const style: React.CSSProperties = {
    width: size,
    height: size,
    borderRadius: round ? "50%" : radius,
  };
  if (url) {
    return <img className={`cover ${className}`} src={url} style={style} alt="" draggable={false} loading="lazy" decoding="async" />;
  }
  return (
    <div className={`cover cover-fallback ${className}`} style={{ ...style, background: gradFor(seed ?? coverId) }}>
      <Music2 size={typeof size === "number" ? Math.max(14, size * 0.32) : 28} strokeWidth={1.6} />
    </div>
  );
});
