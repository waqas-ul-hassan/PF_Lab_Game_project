import { ArrowRight, Download, Grid2X2, Star } from 'lucide-react';
import { PixelLevel } from '../game/types';
import { formatTime, renderGalleryCardDataUrl } from '../game/engine';
import { PixelThumbnail } from './PixelThumbnail';

interface VictoryGalleryCardModalProps {
  level: PixelLevel;
  elapsedSeconds: number;
  accuracy: number;
  stars: number;
  totalPixels: number;
  hasNextLevel: boolean;
  onNextLevel: () => void;
  onOpenGallery: () => void;
  onReplay: () => void;
}

export function VictoryGalleryCardModal({
  level,
  elapsedSeconds,
  accuracy,
  stars,
  totalPixels,
  hasNextLevel,
  onNextLevel,
  onOpenGallery,
  onReplay,
}: VictoryGalleryCardModalProps) {
  const handleDownloadPng = () => {
    const dataUrl = renderGalleryCardDataUrl(
      level,
      elapsedSeconds,
      accuracy,
      stars,
      totalPixels,
    );
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${level.id}-gallery-card.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${level.title} completed — Retro Gallery Card`}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#060911]/90 p-4"
    >
      <div className="my-auto w-full max-w-md rounded-2xl border-2 border-sky-400 bg-[#131B2E] p-5 shadow-[0_24px_80px_rgba(0,0,0,0.85)]">
        {/* Card top bar */}
        <div className="flex items-center justify-between font-mono text-xs">
          <span className="font-bold text-sky-400">{level.cardNumber} COLLECTED</span>
          <span className="text-slate-400">
            {level.size}x{level.size} · {level.tier.toUpperCase()}
          </span>
        </div>

        {/* Title & Stars */}
        <div className="mt-2 flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-extrabold text-slate-50">
              {level.title}
            </h2>
            <p className="text-xs text-slate-400">{level.theme}</p>
          </div>
          <div className="flex items-center gap-1 pt-1" aria-label={`${stars} out of 3 stars`}>
            {[1, 2, 3].map((n) => (
              <Star
                key={n}
                className={`h-5 w-5 ${
                  n <= stars ? 'fill-amber-400 text-amber-400' : 'text-slate-700'
                }`}
                aria-hidden="true"
              />
            ))}
          </div>
        </div>

        {/* Framed Completed Artwork Showcase (zero numbers, zero gridlines) */}
        <div className="mt-4 overflow-hidden rounded-xl border border-sky-400/50 bg-[#0B0F1A] p-3">
          <div className="mx-auto aspect-square w-full max-w-[260px]">
            <PixelThumbnail level={level} revealFull sizePx={280} />
          </div>
        </div>

        {/* Mastery Stat Tiles */}
        <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-[#23324D] bg-[#0D1322] p-3 text-center">
          <div>
            <div className="font-mono text-[10px] font-semibold text-slate-400">TIME</div>
            <div className="mt-0.5 font-mono text-base font-bold text-slate-100 tabular-nums">
              {formatTime(elapsedSeconds)}
            </div>
          </div>
          <div className="border-x border-[#1E2B42]">
            <div className="font-mono text-[10px] font-semibold text-slate-400">ACCURACY</div>
            <div className="mt-0.5 font-mono text-base font-bold text-emerald-400 tabular-nums">
              {accuracy}%
            </div>
          </div>
          <div>
            <div className="font-mono text-[10px] font-semibold text-slate-400">PIXELS</div>
            <div className="mt-0.5 font-mono text-base font-bold text-sky-300 tabular-nums">
              {totalPixels}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={handleDownloadPng}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-sky-400/60 bg-[#15253E] px-4 py-2.5 text-sm font-semibold text-sky-200 transition-colors hover:bg-[#1C3252]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Download PNG</span>
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenGallery}
              className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-[#263856] bg-[#0E1525] px-3 py-2.5 text-sm font-semibold text-slate-200 transition-colors hover:border-slate-500"
            >
              <Grid2X2 className="h-4 w-4" aria-hidden="true" />
              <span>My Gallery</span>
            </button>

            <button
              type="button"
              data-start="true"
              onClick={hasNextLevel ? onNextLevel : onReplay}
              className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-sky-400 px-3 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-sky-300"
            >
              <span>{hasNextLevel ? 'Next Puzzle' : 'Replay'}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
