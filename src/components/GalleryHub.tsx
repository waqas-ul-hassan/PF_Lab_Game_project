import { useState } from 'react';
import {
  ArrowLeft,
  Download,
  Flame,
  Lock,
  Paintbrush,
  Star,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { PIXEL_LEVELS } from '../game/levels';
import { CustomArtwork, DifficultyTier, PixelLevel, PlayerSaveData } from '../game/types';
import {
  computePuzzleStats,
  formatTime,
  getPlayerSummary,
  isLevelUnlocked,
  renderCustomArtworkDataUrl,
} from '../game/engine';
import { PixelThumbnail } from './PixelThumbnail';
import { PWAInstallButton } from './PWAInstallButton';

interface GalleryHubProps {
  saveData: PlayerSaveData;
  onSelectLevel: (level: PixelLevel) => void;
  onOpenFreeDraw: (editArt?: CustomArtwork) => void;
  onDeleteCustomArt: (id: string) => void;
  onBackToTitle: () => void;
  onToggleSound: () => void;
}

type GalleryFilter = 'all' | DifficultyTier | 'custom';

export function GalleryHub({
  saveData,
  onSelectLevel,
  onOpenFreeDraw,
  onDeleteCustomArt,
  onBackToTitle,
  onToggleSound,
}: GalleryHubProps) {
  const [filter, setFilter] = useState<GalleryFilter>('all');
  const summary = getPlayerSummary(saveData);

  const visibleLevels =
    filter === 'custom'
      ? []
      : filter === 'all'
        ? PIXEL_LEVELS
        : PIXEL_LEVELS.filter((l) => l.tier === filter);

  const handleDownloadCustom = (art: CustomArtwork) => {
    const url = renderCustomArtworkDataUrl(art);
    if (!url) return;
    const link = document.createElement('a');
    link.href = url;
    link.download = `${art.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'pixel-art'}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#0B0F1A] safe-pt safe-pb safe-px">
      {/* Compact Arcade Top Bar */}
      <div className="shrink-0 border-b border-[#1E2B42] bg-[#0F1626] px-4 py-3 sm:px-6">
        <div className="mx-auto flex w-full max-w-[1280px] items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToTitle}
              aria-label="Return to Title Screen"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#24334D] bg-[#131B2E] text-slate-200 transition-colors hover:border-sky-400/70"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <div>
              <h1 className="font-display text-lg font-extrabold tracking-tight text-slate-50 sm:text-xl">
                My Gallery
              </h1>
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-400 tabular-nums">
                <span>{summary.completedCount}/12 Completed</span>
                <span aria-hidden="true">·</span>
                <span className="text-amber-300">{summary.totalStars}/36 ★</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-sky-300">
                  <Flame className="h-3 w-3" aria-hidden="true" />
                  {summary.streakDays}d Streak
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <PWAInstallButton />

            <button
              type="button"
              onClick={() => onOpenFreeDraw()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-sky-400 px-3.5 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-sky-300 whitespace-nowrap shrink-0"
            >
              <Paintbrush className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Free Draw</span>
            </button>

            <button
              type="button"
              onClick={onToggleSound}
              aria-label={saveData.soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#24334D] bg-[#131B2E] text-slate-200 transition-colors hover:border-sky-400/70"
            >
              {saveData.soundEnabled ? (
                <Volume2 className="h-4 w-4 text-sky-400" aria-hidden="true" />
              ) : (
                <VolumeX className="h-4 w-4 text-slate-500" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="shrink-0 border-b border-[#1A253A] bg-[#0C111E] px-4 py-2.5 sm:px-6">
        <div className="mx-auto flex w-full max-w-[1280px] items-center justify-between gap-4">
          <div
            role="tablist"
            aria-label="Filter gallery by difficulty"
            className="flex items-center gap-1.5 overflow-x-auto arcade-scroll"
          >
            {(
              [
                { id: 'all', label: 'All 12' },
                { id: 'easy', label: 'Easy 12x12' },
                { id: 'medium', label: 'Medium 16x16' },
                { id: 'hard', label: 'Hard 24x24' },
                { id: 'custom', label: `My Creations (${saveData.customArtworks.length})` },
              ] as Array<{ id: GalleryFilter; label: string }>
            ).map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(tab.id)}
                  className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#172844] text-sky-300 ring-1 ring-sky-400/60'
                      : 'text-slate-400 hover:bg-[#131B2E] hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="hidden font-mono text-xs text-slate-400 tabular-nums md:block">
            Power-Ups: {saveData.bucketCharges} Bucket · {saveData.hintCharges} Hint
          </div>
        </div>
      </div>

      {/* Scrollable Collectible Gallery Grid */}
      <main className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6 arcade-scroll">
        <div className="mx-auto w-full max-w-[1280px]">
          {filter !== 'custom' ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {visibleLevels.map((level) => {
                const prog = saveData.progressByLevel[level.id];
                const stats = computePuzzleStats(level, prog?.paintedKeys ?? []);
                const unlock = isLevelUnlocked(
                  level,
                  PIXEL_LEVELS,
                  saveData.progressByLevel,
                );
                const isCompleted = Boolean(prog?.completed);
                const isInProgress = !isCompleted && stats.paintedCount > 0;

                return (
                  <button
                    key={level.id}
                    type="button"
                    disabled={!unlock.unlocked}
                    onClick={() => onSelectLevel(level)}
                    aria-label={`${level.title}, ${level.tier} ${level.size}x${level.size}, ${
                      !unlock.unlocked
                        ? `Locked: ${unlock.requirementText}`
                        : isCompleted
                          ? `Completed with ${prog?.starsEarned ?? 3} stars`
                          : isInProgress
                            ? `In progress ${stats.percent}%`
                            : 'Ready to play'
                    }`}
                    className={`group flex flex-col rounded-2xl border p-4 text-left transition-all ${
                      !unlock.unlocked
                        ? 'cursor-not-allowed border-[#1B2436] bg-[#0F1523] opacity-65'
                        : isCompleted
                          ? 'border-sky-400/70 bg-[#131B2E] hover:border-sky-300'
                          : 'border-[#23324D] bg-[#131B2E] hover:border-sky-400/70'
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono text-[11px]">
                      <span className={isCompleted ? 'font-bold text-sky-400' : 'text-slate-400'}>
                        {level.cardNumber}
                      </span>
                      <span className="text-slate-400">
                        {level.size}x{level.size} · {level.tier.toUpperCase()}
                      </span>
                    </div>

                    {/* Pixel Art Card Preview */}
                    <div className="relative mt-2.5 aspect-square w-full overflow-hidden rounded-xl border border-[#212E47] bg-[#0B0F1A] p-2">
                      <PixelThumbnail
                        level={level}
                        paintedKeys={prog?.paintedKeys}
                        revealFull={isCompleted}
                        locked={!unlock.unlocked}
                        sizePx={220}
                      />

                      {!unlock.unlocked && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0B0F1A]/70 p-3 text-center">
                          <Lock className="h-6 w-6 text-slate-400" aria-hidden="true" />
                          <span className="mt-2 text-xs font-medium text-slate-300">
                            {unlock.requirementText}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Card Title & Status Footer */}
                    <div className="mt-3 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate font-display text-base font-bold text-slate-100 group-hover:text-white">
                          {level.title}
                        </div>
                        <div className="truncate text-xs text-slate-400">{level.theme}</div>
                      </div>

                      {isCompleted && (
                        <div className="flex shrink-0 items-center gap-0.5 pt-0.5">
                          {[1, 2, 3].map((n) => (
                            <Star
                              key={n}
                              className={`h-3.5 w-3.5 ${
                                n <= (prog?.starsEarned ?? 0)
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-slate-700'
                              }`}
                              aria-hidden="true"
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Progress Bar or Completion Time */}
                    <div className="mt-3 pt-2 border-t border-[#1E2B42]">
                      {!unlock.unlocked ? (
                        <div className="font-mono text-[11px] text-slate-500">LOCKED CARD</div>
                      ) : isCompleted ? (
                        <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                          <span className="font-semibold text-emerald-400">COMPLETED</span>
                          <span className="text-slate-400">
                            Best {formatTime(prog?.bestTimeSeconds ?? prog?.elapsedSeconds ?? 0)}
                          </span>
                        </div>
                      ) : isInProgress ? (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                            <span className="text-sky-300">IN PROGRESS</span>
                            <span className="text-slate-300">{stats.percent}%</span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1E2B42]">
                            <div
                              className="h-full bg-sky-400"
                              style={{ width: `${stats.percent}%` }}
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between font-mono text-[11px]">
                          <span className="text-slate-400">
                            {level.palette.length} colors · {stats.totalPaintable} px
                          </span>
                          <span className="font-semibold text-sky-400">PLAY</span>
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            /* My Creations (Free Draw Saved Gallery) */
            <div>
              {saveData.customArtworks.length === 0 ? (
                <div className="mx-auto mt-8 max-w-md rounded-2xl border border-[#23324D] bg-[#131B2E] p-8 text-center">
                  <Paintbrush className="mx-auto h-8 w-8 text-sky-400" aria-hidden="true" />
                  <h2 className="mt-3 font-display text-lg font-bold text-slate-100">
                    No Custom Sprites Yet
                  </h2>
                  <p className="mt-1 text-sm text-slate-400">
                    Create your own 16x16 retro pixel art in Free Draw Mode and save it directly
                    to your collectible gallery.
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenFreeDraw()}
                    className="mt-5 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-sky-400 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-sky-300"
                  >
                    <Paintbrush className="h-4 w-4" aria-hidden="true" />
                    <span>Open Free Draw Studio</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {saveData.customArtworks.map((art) => (
                    <div
                      key={art.id}
                      className="flex flex-col rounded-2xl border border-sky-400/50 bg-[#131B2E] p-4"
                    >
                      <div className="flex items-center justify-between font-mono text-[11px]">
                        <span className="font-bold text-amber-300">CUSTOM CARD</span>
                        <span className="text-slate-400">16x16</span>
                      </div>

                      <div className="mt-2.5 aspect-square w-full overflow-hidden rounded-xl border border-[#212E47] bg-[#0B0F1A] p-2">
                        <PixelThumbnail customArt={art} sizePx={220} />
                      </div>

                      <div className="mt-3 font-display text-base font-bold text-slate-100 truncate">
                        {art.title}
                      </div>
                      <div className="font-mono text-[11px] text-slate-400">
                        Saved {new Date(art.createdAt).toLocaleDateString()}
                      </div>

                      <div className="mt-3 flex items-center gap-2 border-t border-[#1E2B42] pt-3">
                        <button
                          type="button"
                          onClick={() => onOpenFreeDraw(art)}
                          className="flex-1 min-h-[38px] rounded-lg border border-[#263856] bg-[#0E1525] px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-400/70"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadCustom(art)}
                          aria-label={`Download ${art.title} PNG`}
                          className="flex h-[38px] w-[38px] items-center justify-center rounded-lg border border-[#263856] bg-[#0E1525] text-sky-300 hover:border-sky-400/70"
                        >
                          <Download className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteCustomArt(art.id)}
                          aria-label={`Delete ${art.title}`}
                          className="flex h-[38px] w-[38px] items-center justify-center rounded-lg border border-[#263856] bg-[#0E1525] text-slate-400 hover:border-rose-500/70 hover:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
