import { useMemo, type CSSProperties } from 'react';

const GLYPHS = ['ᚠ', 'ᚢ', 'ᚦ', 'ᚨ', 'ᚱ', 'ᚲ', 'ᚷ', 'ᚹ', 'ᚺ', 'ᚾ', 'ᛁ', 'ᛃ', 'ᛇ', 'ᛈ', 'ᛉ', 'ᛊ', 'ᛏ', 'ᛒ', 'ᛖ', 'ᛗ', 'ᛚ', 'ᛜ', 'ᛞ', 'ᛟ'];
const COLORS = ['#7dd3fc', '#c084fc', '#f472b6', '#4ade80', '#facc15'];

/** Ambient backdrop: nebula gradients plus slowly drifting rune glyphs. */
export function Background() {
  const glyphs = useMemo(
    () =>
      Array.from({ length: 22 }, (_, i) => ({
        glyph: GLYPHS[(i * 7) % GLYPHS.length],
        left: (i * 37) % 100,
        size: 18 + ((i * 13) % 30),
        duration: 26 + ((i * 11) % 30),
        delay: -((i * 5.3) % 40),
        color: COLORS[i % COLORS.length],
      })),
    [],
  );
  return (
    <div className="bg" aria-hidden="true">
      <div className="bg__nebula" />
      <div className="bg__grid" />
      {glyphs.map((g, i) => (
        <span
          key={i}
          className="bg__glyph"
          style={
            {
              left: `${g.left}%`,
              fontSize: g.size,
              animationDuration: `${g.duration}s`,
              animationDelay: `${g.delay}s`,
              color: g.color,
            } as CSSProperties
          }
        >
          {g.glyph}
        </span>
      ))}
    </div>
  );
}
