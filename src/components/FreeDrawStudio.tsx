import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Download,
  Eraser,
  Grid3X3,
  PaintBucket,
  Paintbrush,
  Save,
  Trash2,
} from 'lucide-react';
import { FREE_DRAW_PALETTE } from '../game/levels';
import { CustomArtwork } from '../game/types';
import { renderCustomArtworkDataUrl } from '../game/engine';
import { soundEngine } from '../game/sound';

interface FreeDrawStudioProps {
  initialArtwork?: CustomArtwork;
  onSaveArtwork: (art: CustomArtwork) => void;
  onBackToGallery: () => void;
}

const STUDIO_SIZE = 16;

function createEmptyGrid(): string[][] {
  return Array.from({ length: STUDIO_SIZE }, () =>
    Array.from({ length: STUDIO_SIZE }, () => ''),
  );
}

export function FreeDrawStudio({
  initialArtwork,
  onSaveArtwork,
  onBackToGallery,
}: FreeDrawStudioProps) {
  const [title, setTitle] = useState(initialArtwork?.title ?? 'My Retro Sprite');
  const [cells, setCells] = useState<string[][]>(() =>
    initialArtwork
      ? initialArtwork.cells.map((r) => [...r])
      : createEmptyGrid(),
  );
  const [selectedHex, setSelectedHex] = useState<string>(FREE_DRAW_PALETTE[0].hex);
  const [tool, setTool] = useState<'draw' | 'erase' | 'fill'>('draw');
  const [showGrid, setShowGrid] = useState(true);
  const [isPointerDown, setIsPointerDown] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const filledCount = useMemo(() => {
    let n = 0;
    for (let r = 0; r < STUDIO_SIZE; r++) {
      for (let c = 0; c < STUDIO_SIZE; c++) {
        if (cells[r][c]) n++;
      }
    }
    return n;
  }, [cells]);

  const applyToolAt = (row: number, col: number) => {
    if (tool === 'fill') {
      const targetColor = cells[row][col];
      const nextColor = selectedHex;
      if (targetColor === nextColor) return;
      const next = cells.map((r) => [...r]);
      const queue: Array<[number, number]> = [[row, col]];
      const visited = new Set<string>([`${row},${col}`]);
      while (queue.length > 0) {
        const [cr, cc] = queue.shift()!;
        next[cr][cc] = nextColor;
        for (const [dr, dc] of [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ]) {
          const nr = cr + dr;
          const nc = cc + dc;
          if (nr < 0 || nr >= STUDIO_SIZE || nc < 0 || nc >= STUDIO_SIZE) continue;
          const key = `${nr},${nc}`;
          if (visited.has(key) || next[nr][nc] !== targetColor) continue;
          visited.add(key);
          queue.push([nr, nc]);
        }
      }
      setCells(next);
      soundEngine.playBucketSplash();
      return;
    }

    const nextValue = tool === 'erase' ? '' : selectedHex;
    setCells((prev) => {
      if (prev[row][col] === nextValue) return prev;
      const next = prev.map((r) => [...r]);
      next[row][col] = nextValue;
      soundEngine.playPixelPop((row + col) % 6);
      return next;
    });
  };

  const handleSave = () => {
    const cleanTitle = title.trim() || 'Untitled Sprite';
    const art: CustomArtwork = {
      id: initialArtwork?.id ?? `custom-${Date.now()}`,
      title: cleanTitle,
      createdAt: new Date().toISOString(),
      size: STUDIO_SIZE,
      cells: cells.map((r) => [...r]),
    };
    onSaveArtwork(art);
    soundEngine.playColorComplete();
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleDownloadPng = () => {
    const art: CustomArtwork = {
      id: initialArtwork?.id ?? 'preview',
      title: title.trim() || 'Untitled Sprite',
      createdAt: new Date().toISOString(),
      size: STUDIO_SIZE,
      cells,
    };
    const url = renderCustomArtworkDataUrl(art);
    if (!url) return;
    const link = document.createElement('a');
    link.href = url;
    link.download = `${art.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'sprite'}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div
      className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#0B0F1A] safe-pt safe-pb safe-px"
      onPointerUp={() => setIsPointerDown(false)}
    >
      {/* Top Studio Bar */}
      <div className="shrink-0 border-b border-[#1E2B42] bg-[#0F1626] px-3 py-2.5 sm:px-5">
        <div className="mx-auto flex w-full max-w-[960px] flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onBackToGallery}
              aria-label="Back to My Gallery"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#24334D] bg-[#131B2E] text-slate-200 hover:border-sky-400/70"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <div>
              <label htmlFor="freedraw-title" className="sr-only">
                Artwork Title
              </label>
              <input
                id="freedraw-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={28}
                placeholder="Sprite Title"
                className="w-40 rounded-lg border border-[#24334D] bg-[#0B0F1A] px-3 py-1.5 font-display text-sm font-bold text-slate-100 sm:w-56"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPng}
              aria-label="Download custom artwork as PNG"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#24334D] bg-[#131B2E] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-400/70 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
              <span className="hidden sm:inline">PNG</span>
            </button>

            <button
              type="button"
              onClick={handleSave}
              disabled={filledCount === 0}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-sky-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 transition-colors hover:bg-sky-300 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
            >
              {savedNotice ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Saved to Gallery</span>
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Save to Gallery</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Main 16x16 Interactive Drawing Canvas */}
      <main className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden p-4">
        <div
          data-testid="freedraw-grid"
          className="canvas-no-touch grid aspect-square w-full max-w-[440px] rounded-xl border-2 border-[#263856] bg-[#0D1322] p-2 shadow-2xl"
          style={{
            gridTemplateColumns: `repeat(${STUDIO_SIZE}, minmax(0, 1fr))`,
          }}
        >
          {cells.map((rowArr, r) =>
            rowArr.map((hex, c) => (
              <button
                key={`${r}-${c}`}
                type="button"
                aria-label={`Cell row ${r + 1} column ${c + 1}`}
                onPointerDown={(e) => {
                  e.preventDefault();
                  setIsPointerDown(true);
                  applyToolAt(r, c);
                }}
                onPointerEnter={() => {
                  if (isPointerDown && tool !== 'fill') {
                    applyToolAt(r, c);
                  }
                }}
                className={`aspect-square w-full transition-none ${
                  showGrid ? 'border border-[#1A253A]' : ''
                }`}
                style={{ backgroundColor: hex || '#0B0F1A' }}
              />
            )),
          )}
        </div>

        <div className="mt-3 font-mono text-xs text-slate-400 tabular-nums">
          Free Draw Mode · 16x16 Canvas · {filledCount} / 256 pixels painted
        </div>
      </main>

      {/* Bottom Studio Tools & Palette Dock */}
      <div className="shrink-0 border-t border-[#1E2B42] bg-[#0F1626] px-3 pt-2.5 pb-3 sm:px-5">
        <div className="mx-auto flex w-full max-w-[960px] flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTool('draw')}
                aria-pressed={tool === 'draw'}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                  tool === 'draw'
                    ? 'border-sky-400 bg-[#152842] text-sky-200'
                    : 'border-[#24334D] bg-[#131B2E] text-slate-300'
                }`}
              >
                <Paintbrush className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Draw</span>
              </button>

              <button
                type="button"
                onClick={() => setTool('fill')}
                aria-pressed={tool === 'fill'}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                  tool === 'fill'
                    ? 'border-amber-400 bg-[#2A2210] text-amber-200'
                    : 'border-[#24334D] bg-[#131B2E] text-slate-300'
                }`}
              >
                <PaintBucket className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Fill</span>
              </button>

              <button
                type="button"
                onClick={() => setTool('erase')}
                aria-pressed={tool === 'erase'}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                  tool === 'erase'
                    ? 'border-rose-400 bg-[#2E141D] text-rose-200'
                    : 'border-[#24334D] bg-[#131B2E] text-slate-300'
                }`}
              >
                <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Erase</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowGrid((g) => !g)}
                aria-pressed={showGrid}
                aria-label="Toggle grid lines"
                className={`flex h-10 w-10 items-center justify-center rounded-lg border ${
                  showGrid
                    ? 'border-sky-400/70 bg-[#152842] text-sky-200'
                    : 'border-[#24334D] bg-[#131B2E] text-slate-400'
                }`}
              >
                <Grid3X3 className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playButtonClick();
                  setCells(createEmptyGrid());
                }}
                aria-label="Clear canvas"
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#24334D] bg-[#131B2E] text-slate-300 hover:border-rose-500/70 hover:text-rose-400"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* 14-color retro arcade swatch strip */}
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 arcade-scroll">
            {FREE_DRAW_PALETTE.map((swatch) => {
              const active = selectedHex === swatch.hex && tool !== 'erase';
              return (
                <button
                  key={swatch.hex}
                  type="button"
                  aria-label={`Select color ${swatch.name}`}
                  aria-pressed={active}
                  onClick={() => {
                    setSelectedHex(swatch.hex);
                    if (tool === 'erase') setTool('draw');
                  }}
                  className={`h-11 w-11 shrink-0 rounded-xl border-2 transition-transform active:scale-95 ${
                    active
                      ? 'border-sky-300 shadow-[0_0_12px_rgba(56,189,248,0.5)]'
                      : 'border-[#24334D]'
                  }`}
                  style={{ backgroundColor: swatch.hex }}
                />
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
