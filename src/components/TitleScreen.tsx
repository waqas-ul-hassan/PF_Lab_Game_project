import { useEffect, useState } from 'react';
import { Grid2X2, Paintbrush, Play, Volume2, VolumeX } from 'lucide-react';
import { PIXEL_LEVELS } from '../game/levels';
import { PlayerSaveData } from '../game/types';
import { getPlayerSummary } from '../game/engine';
import { PixelThumbnail } from './PixelThumbnail';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleScreenProps {
  saveData: PlayerSaveData;
  onPlayNow: () => void;
  onOpenGallery: () => void;
  onOpenFreeDraw: () => void;
  onToggleSound: () => void;
}

const SHOWCASE_IDS = ['cyber-samurai', 'neon-arcade', 'pixel-dragon', 'retro-rocket'];

export function TitleScreen({
  saveData,
  onPlayNow,
  onOpenGallery,
  onOpenFreeDraw,
  onToggleSound,
}: TitleScreenProps) {
  const [showcaseIndex, setShowcaseIndex] = useState(0);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  const showcaseLevels = SHOWCASE_IDS.map(
    (id) => PIXEL_LEVELS.find((l) => l.id === id) ?? PIXEL_LEVELS[0],
  );
  const activeCard = showcaseLevels[showcaseIndex % showcaseLevels.length];
  const summary = getPlayerSummary(saveData);

  // Subtle auto-cycle of the centerpiece arcade card
  useEffect(() => {
    const timer = window.setInterval(() => {
      setShowcaseIndex((idx) => (idx + 1) % showcaseLevels.length);
    }, 4200);
    return () => window.clearInterval(timer);
  }, [showcaseLevels.length]);

  // Enter / Space title-to-start handshake
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
        e.preventDefault();
        onPlayNow();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onPlayNow]);

  const handleCardMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: ny * -8, y: nx * 8 });
  };

  return (
    <div className="relative flex h-[100dvh] w-full flex-col justify-between overflow-hidden bg-[#0B0F1A] safe-pt safe-pb safe-px">
      {/* Subtle architectural dot-grid field */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-25"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, rgba(56, 189, 248, 0.35) 1px, transparent 0)',
          backgroundSize: '28px 28px',
        }}
      />

      {/* Compact top utility bar (Sound toggle + PWA install) */}
      <div className="relative z-10 mx-auto flex w-full max-w-[1280px] items-center justify-between px-5 pt-4 sm:px-8 sm:pt-6">
        <div className="flex items-center gap-4 font-mono text-xs text-slate-400 tabular-nums">
          <span>{summary.completedCount}/12 Cards</span>
          <span aria-hidden="true">·</span>
          <span>{summary.totalStars} ★</span>
          <span aria-hidden="true">·</span>
          <span>{summary.streakDays}d Streak</span>
        </div>

        <div className="flex items-center gap-2">
          <PWAInstallButton />
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleSound();
            }}
            aria-label={saveData.soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#23324D] bg-[#131B2E] text-slate-200 transition-colors hover:border-sky-400/70 hover:text-sky-300"
          >
            {saveData.soundEnabled ? (
              <Volume2 className="h-4 w-4 text-sky-400" aria-hidden="true" />
            ) : (
              <VolumeX className="h-4 w-4 text-slate-500" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Main split stage: Left negative space + SVG Title Emblem + CTA, Right Interactive Centerpiece Card */}
      <main className="relative z-10 mx-auto grid w-full max-w-[1280px] flex-1 grid-cols-1 items-center gap-6 px-5 py-4 sm:px-8 lg:grid-cols-12 lg:gap-10">
        {/* Left Zone: Custom SVG Emblem & <= 3 clean menu actions */}
        <div className="flex flex-col items-start justify-center lg:col-span-6">
          {/* Bespoke inline SVG retro-arcade title lockup */}
          <svg
            viewBox="0 0 420 124"
            className="h-auto w-full max-w-[390px]"
            role="img"
            aria-label="Retro Pixel Art: Color-by-Number"
          >
            {/* Pixel emblem mark */}
            <rect x="2" y="10" width="16" height="16" fill="#38BDF8" />
            <rect x="20" y="10" width="16" height="16" fill="#F43F5E" />
            <rect x="2" y="28" width="16" height="16" fill="#FACC15" />
            <rect x="20" y="28" width="16" height="16" fill="#10B981" />
            <rect x="38" y="10" width="4" height="34" fill="#23324D" />

            <text
              x="54"
              y="32"
              fill="#38BDF8"
              fontFamily="IBM Plex Mono, monospace"
              fontSize="14"
              fontWeight="700"
              letterSpacing="3.5"
            >
              ARCADE GALLERY EDITION
            </text>
            <text
              x="2"
              y="84"
              fill="#F8FAFC"
              fontFamily="Outfit, sans-serif"
              fontSize="48"
              fontWeight="800"
              letterSpacing="-1"
            >
              RETRO PIXEL
            </text>
            <text
              x="4"
              y="114"
              fill="#94A3B8"
              fontFamily="IBM Plex Mono, monospace"
              fontSize="19"
              fontWeight="600"
              letterSpacing="2.2"
            >
              COLOR-BY-NUMBER
            </text>
          </svg>

          <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-400 sm:text-base">
            Paint 12 handcrafted retro pixel puzzles across three difficulty tiers, collect
            framed gallery cards, and design custom 16x16 sprites offline.
          </p>

          {/* 3 Primary Menu Actions */}
          <div className="mt-7 flex w-full max-w-sm flex-col gap-3 sm:max-w-md">
            <button
              type="button"
              data-start="true"
              onClick={onPlayNow}
              className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-xl bg-sky-400 px-6 py-3.5 font-display text-base font-bold text-slate-950 shadow-[0_0_24px_rgba(56,189,248,0.28)] transition-transform active:scale-[0.98] hover:bg-sky-300"
            >
              <Play className="h-5 w-5 fill-current" aria-hidden="true" />
              <span>Play Puzzle</span>
            </button>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={onOpenGallery}
                className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[#24334D] bg-[#131B2E] px-4 py-2.5 text-sm font-semibold text-slate-100 transition-colors hover:border-sky-400/70 hover:text-sky-200 whitespace-nowrap"
              >
                <Grid2X2 className="h-4 w-4 text-sky-400" aria-hidden="true" />
                <span>My Gallery</span>
              </button>

              <button
                type="button"
                onClick={onOpenFreeDraw}
                className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[#24334D] bg-[#131B2E] px-4 py-2.5 text-sm font-semibold text-slate-100 transition-colors hover:border-sky-400/70 hover:text-sky-200 whitespace-nowrap"
              >
                <Paintbrush className="h-4 w-4 text-amber-400" aria-hidden="true" />
                <span>Free Draw</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Zone: Interactive Centerpiece Collectible Gallery Card */}
        <div className="hidden items-center justify-center lg:col-span-6 lg:flex">
          <div
            onPointerMove={handleCardMove}
            onPointerLeave={() => setTilt({ x: 0, y: 0 })}
            onClick={() => setShowcaseIndex((i) => (i + 1) % showcaseLevels.length)}
            role="button"
            tabIndex={0}
            aria-label={`Preview next featured gallery card. Currently showing ${activeCard.title}`}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setShowcaseIndex((i) => (i + 1) % showcaseLevels.length);
              }
            }}
            className="w-full max-w-[390px] cursor-pointer rounded-2xl border-2 border-sky-400/70 bg-[#131B2E] p-5 shadow-[0_24px_60px_rgba(0,0,0,0.65)] transition-transform duration-200"
            style={{
              transform: `perspective(900px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
            }}
          >
            <div className="flex items-center justify-between font-mono text-xs">
              <span className="font-bold text-sky-400">{activeCard.cardNumber}</span>
              <span className="text-slate-400">
                {activeCard.size}x{activeCard.size} · {activeCard.tier.toUpperCase()}
              </span>
            </div>

            <div className="mt-3 aspect-square w-full overflow-hidden rounded-xl border border-[#24334D] bg-[#0B0F1A] p-2">
              <PixelThumbnail level={activeCard} revealFull sizePx={320} />
            </div>

            <div className="mt-4 flex items-end justify-between gap-2">
              <div>
                <div className="font-display text-xl font-bold text-slate-50">
                  {activeCard.title}
                </div>
                <div className="text-xs text-slate-400">{activeCard.theme}</div>
              </div>

              <div className="flex items-center gap-1.5" aria-hidden="true">
                {showcaseLevels.map((lvl, idx) => (
                  <span
                    key={lvl.id}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === showcaseIndex ? 'w-5 bg-sky-400' : 'w-1.5 bg-slate-600'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Bottom single-line flat control hint */}
      <footer className="relative z-10 mx-auto w-full max-w-[1280px] px-5 pb-4 text-center font-mono text-[11px] text-slate-500 sm:px-8 sm:text-xs">
        Drag to Paint · Pinch / Wheel to Zoom · Space+Drag to Pan · Keys 1–9, 0 Select Color · Enter to Start
      </footer>
    </div>
  );
}
