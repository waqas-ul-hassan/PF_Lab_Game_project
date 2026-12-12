import { Grid2X2, Home, Play, RotateCcw } from 'lucide-react';
import { PixelLevel } from '../game/types';
import { formatTime } from '../game/engine';

interface PauseModalProps {
  level: PixelLevel;
  percent: number;
  elapsedSeconds: number;
  onResume: () => void;
  onRestart: () => void;
  onGoGallery: () => void;
  onGoTitle: () => void;
}

export function PauseModal({
  level,
  percent,
  elapsedSeconds,
  onResume,
  onRestart,
  onGoGallery,
  onGoTitle,
}: PauseModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Game Paused"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060911]/88 p-4"
    >
      <div className="w-full max-w-sm rounded-2xl border-2 border-[#2A3D5E] bg-[#131B2E] p-6 shadow-2xl">
        <div className="font-mono text-xs font-semibold text-sky-400">PAUSED</div>
        <h2 className="mt-1 font-display text-2xl font-extrabold text-slate-50">
          {level.title}
        </h2>

        <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl border border-[#23324D] bg-[#0D1322] p-3 text-center">
          <div>
            <div className="font-mono text-[10px] text-slate-400">PROGRESS</div>
            <div className="mt-0.5 font-mono text-base font-bold text-sky-300 tabular-nums">
              {percent}%
            </div>
          </div>
          <div className="border-l border-[#1E2B42]">
            <div className="font-mono text-[10px] text-slate-400">ELAPSED</div>
            <div className="mt-0.5 font-mono text-base font-bold text-slate-100 tabular-nums">
              {formatTime(elapsedSeconds)}
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-sky-400 px-4 py-2.5 font-display text-sm font-bold text-slate-950 transition-colors hover:bg-sky-300"
          >
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            <span>Resume Puzzle</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#263856] bg-[#0E1525] px-4 py-2 text-sm font-semibold text-slate-200 transition-colors hover:border-amber-400/60 hover:text-amber-200"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Restart Puzzle</span>
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onGoGallery}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#263856] bg-[#0E1525] px-3 py-2 text-xs font-semibold text-slate-300 transition-colors hover:border-slate-500"
            >
              <Grid2X2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>My Gallery</span>
            </button>

            <button
              type="button"
              onClick={onGoTitle}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#263856] bg-[#0E1525] px-3 py-2 text-xs font-semibold text-slate-300 transition-colors hover:border-slate-500"
            >
              <Home className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Title</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
