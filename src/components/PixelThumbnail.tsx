import { useEffect, useRef } from 'react';
import { CustomArtwork, PixelLevel } from '../game/types';
import { cellKey } from '../game/engine';

interface PixelThumbnailProps {
  level?: PixelLevel;
  customArt?: CustomArtwork;
  paintedKeys?: string[];
  revealFull?: boolean;
  locked?: boolean;
  sizePx?: number;
  className?: string;
}

export function PixelThumbnail({
  level,
  customArt,
  paintedKeys,
  revealFull = false,
  locked = false,
  sizePx = 160,
  className = '',
}: PixelThumbnailProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = sizePx;
    canvas.height = sizePx;

    ctx.fillStyle = '#0B0F1A';
    ctx.fillRect(0, 0, sizePx, sizePx);

    if (customArt) {
      const pad = Math.round(sizePx * 0.08);
      const cell = (sizePx - pad * 2) / customArt.size;
      for (let r = 0; r < customArt.size; r++) {
        for (let c = 0; c < customArt.size; c++) {
          const hex = customArt.cells[r]?.[c];
          if (!hex) continue;
          ctx.fillStyle = hex;
          ctx.fillRect(
            Math.floor(pad + c * cell),
            Math.floor(pad + r * cell),
            Math.ceil(cell),
            Math.ceil(cell),
          );
        }
      }
      return;
    }

    if (!level) return;

    const pad = Math.round(sizePx * 0.08);
    const cell = (sizePx - pad * 2) / level.size;
    const colorMap = new Map<number, string>(level.palette.map((p) => [p.code, p.hex]));
    const paintedSet = new Set<string>(paintedKeys ?? []);

    for (let r = 0; r < level.size; r++) {
      for (let c = 0; c < level.size; c++) {
        const code = level.grid[r][c];
        if (code === 0) continue;

        const isPainted = revealFull || paintedSet.has(cellKey(r, c));
        if (locked) {
          ctx.fillStyle = '#1E293B';
        } else if (isPainted) {
          ctx.fillStyle = colorMap.get(code) ?? '#38BDF8';
        } else {
          // Subtle blueprint silhouette for unpainted cells
          ctx.fillStyle = '#1C2840';
        }

        ctx.fillRect(
          Math.floor(pad + c * cell),
          Math.floor(pad + r * cell),
          Math.ceil(cell) - (revealFull ? 0 : 0.4),
          Math.ceil(cell) - (revealFull ? 0 : 0.4),
        );
      }
    }
  }, [level, customArt, paintedKeys, revealFull, locked, sizePx]);

  return (
    <canvas
      ref={canvasRef}
      width={sizePx}
      height={sizePx}
      aria-hidden="true"
      className={`block h-full w-full ${className}`}
    />
  );
}
