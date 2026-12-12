import {
  CustomArtwork,
  DifficultyTier,
  LevelProgress,
  PixelLevel,
  PlayerSaveData,
  PuzzleStats,
} from './types';

export function cellKey(row: number, col: number): string {
  return `${row},${col}`;
}

export function computePuzzleStats(
  level: PixelLevel,
  paintedKeys: Iterable<string>,
): PuzzleStats {
  const paintedSet =
    paintedKeys instanceof Set ? paintedKeys : new Set<string>(paintedKeys);

  const totalByCode: Record<number, number> = {};
  const remainingByCode: Record<number, number> = {};
  for (const entry of level.palette) {
    totalByCode[entry.code] = 0;
    remainingByCode[entry.code] = 0;
  }

  let totalPaintable = 0;
  let paintedCount = 0;

  for (let r = 0; r < level.size; r++) {
    for (let c = 0; c < level.size; c++) {
      const code = level.grid[r][c];
      if (code === 0) continue;
      totalPaintable++;
      totalByCode[code] = (totalByCode[code] ?? 0) + 1;
      if (paintedSet.has(cellKey(r, c))) {
        paintedCount++;
      } else {
        remainingByCode[code] = (remainingByCode[code] ?? 0) + 1;
      }
    }
  }

  const completedCodes: number[] = [];
  for (const entry of level.palette) {
    if ((totalByCode[entry.code] ?? 0) > 0 && (remainingByCode[entry.code] ?? 0) === 0) {
      completedCodes.push(entry.code);
    }
  }

  const percent =
    totalPaintable === 0 ? 100 : Math.floor((paintedCount / totalPaintable) * 100);

  return {
    totalPaintable,
    paintedCount,
    percent: paintedCount === totalPaintable ? 100 : Math.min(99, percent),
    remainingByCode,
    totalByCode,
    completedCodes,
    isComplete: totalPaintable > 0 && paintedCount === totalPaintable,
  };
}

/**
 * Breadth-first flood-fill for the Paint Bucket power-up.
 * Returns all orthogonally connected unpainted cells sharing the target color code.
 */
export function getConnectedRegion(
  grid: number[][],
  startRow: number,
  startCol: number,
  paintedSet: Set<string>,
): Array<{ row: number; col: number }> {
  const size = grid.length;
  if (startRow < 0 || startRow >= size || startCol < 0 || startCol >= size) {
    return [];
  }
  const targetCode = grid[startRow][startCol];
  if (targetCode === 0) return [];

  const visited = new Set<string>();
  const region: Array<{ row: number; col: number }> = [];
  const queue: Array<{ row: number; col: number }> = [{ row: startRow, col: startCol }];
  visited.add(cellKey(startRow, startCol));

  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  let head = 0;
  while (head < queue.length) {
    const curr = queue[head++];
    const key = cellKey(curr.row, curr.col);
    if (!paintedSet.has(key)) {
      region.push(curr);
    }

    for (const [dr, dc] of dirs) {
      const nr = curr.row + dr;
      const nc = curr.col + dc;
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
      if (grid[nr][nc] !== targetCode) continue;
      const nKey = cellKey(nr, nc);
      if (visited.has(nKey)) continue;
      visited.add(nKey);
      queue.push({ row: nr, col: nc });
    }
  }

  return region;
}

/**
 * Finds an unpainted cell matching the selected color code (or falls back to the first
 * incomplete color code if the selected color is already complete).
 */
export function findHintCell(
  level: PixelLevel,
  paintedSet: Set<string>,
  selectedCode: number,
): { row: number; col: number; code: number } | null {
  for (let r = 0; r < level.size; r++) {
    for (let c = 0; c < level.size; c++) {
      if (level.grid[r][c] === selectedCode && !paintedSet.has(cellKey(r, c))) {
        return { row: r, col: c, code: selectedCode };
      }
    }
  }
  for (let r = 0; r < level.size; r++) {
    for (let c = 0; c < level.size; c++) {
      const code = level.grid[r][c];
      if (code !== 0 && !paintedSet.has(cellKey(r, c))) {
        return { row: r, col: c, code };
      }
    }
  }
  return null;
}

export function calculateAccuracy(correctTaps: number, wrongTaps: number): number {
  const total = correctTaps + wrongTaps;
  if (total <= 0) return 100;
  return Math.max(0, Math.min(100, Math.round((correctTaps / total) * 100)));
}

export function calculateStars(
  accuracy: number,
  elapsedSeconds: number,
  tier: DifficultyTier,
): number {
  const parSeconds = tier === 'easy' ? 120 : tier === 'medium' ? 240 : 480;
  if (accuracy >= 92 && elapsedSeconds <= parSeconds) return 3;
  if (accuracy >= 78) return 2;
  return 1;
}

export function formatTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getTodayIsoDate(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeNextStreak(
  lastPlayedDate: string | null,
  todayIso: string,
  currentStreak: number,
): number {
  if (!lastPlayedDate) return 1;
  if (lastPlayedDate === todayIso) return Math.max(1, currentStreak);

  const prev = new Date(`${lastPlayedDate}T00:00:00Z`).getTime();
  const curr = new Date(`${todayIso}T00:00:00Z`).getTime();
  const diffDays = Math.round((curr - prev) / 86_400_000);
  if (diffDays === 1) return Math.max(1, currentStreak) + 1;
  return 1;
}

/**
 * Unlock progression policy:
 * - All 4 Easy levels are unlocked from the start.
 * - Medium #1 and Hard #1 are unlocked so players can sample any tier immediately.
 * - Subsequent Medium levels unlock as the previous Medium level is completed (or after 2+ total completions).
 * - Subsequent Hard levels unlock sequentially as the previous Hard level is completed (or after 5+ total completions).
 */
export function isLevelUnlocked(
  level: PixelLevel,
  allLevels: PixelLevel[],
  progressByLevel: Record<string, LevelProgress>,
): { unlocked: boolean; requirementText: string } {
  const tierLevels = allLevels.filter((l) => l.tier === level.tier);
  const indexInTier = tierLevels.findIndex((l) => l.id === level.id);

  if (level.tier === 'easy' || indexInTier <= 0) {
    return { unlocked: true, requirementText: '' };
  }

  const prevLevel = tierLevels[indexInTier - 1];
  const prevDone = Boolean(progressByLevel[prevLevel.id]?.completed);
  const totalCompleted = Object.values(progressByLevel).filter((p) => p.completed).length;

  if (level.tier === 'medium') {
    const neededTotal = indexInTier + 1;
    if (prevDone || totalCompleted >= neededTotal) {
      return { unlocked: true, requirementText: '' };
    }
    return {
      unlocked: false,
      requirementText: `Complete ${prevLevel.title} or ${neededTotal} puzzles`,
    };
  }

  // Hard tier
  const neededTotal = indexInTier + 3;
  if (prevDone || totalCompleted >= neededTotal) {
    return { unlocked: true, requirementText: '' };
  }
  return {
    unlocked: false,
    requirementText: `Complete ${prevLevel.title} or ${neededTotal} puzzles`,
  };
}

export function getPlayerSummary(save: PlayerSaveData) {
  const progresses = Object.values(save.progressByLevel);
  const completedCount = progresses.filter((p) => p.completed).length;
  const totalStars = progresses.reduce((sum, p) => sum + (p.starsEarned || 0), 0);
  return {
    completedCount,
    totalStars,
    streakDays: save.streakDays,
    customCount: save.customArtworks.length,
  };
}

/**
 * Returns contrast-safe text color (#0B0F1A or #F8FAFC) for a given hex color.
 */
export function getReadableTextColor(hex: string): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.58 ? '#0B0F1A' : '#F8FAFC';
}

/**
 * Generates a high-resolution framed Retro Gallery Card PNG data URL for download.
 */
export function renderGalleryCardDataUrl(
  level: PixelLevel,
  elapsedSeconds: number,
  accuracy: number,
  stars: number,
  totalPixels: number,
): string {
  const canvas = document.createElement('canvas');
  const W = 800;
  const H = 980;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Deep retro-arcade navy backdrop
  ctx.fillStyle = '#0B0F1A';
  ctx.fillRect(0, 0, W, H);

  // Outer card frame
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, W - 48, H - 48);

  // Inner gallery card surface
  ctx.fillStyle = '#131B2E';
  ctx.fillRect(42, 42, W - 84, H - 84);
  ctx.strokeStyle = '#24334D';
  ctx.lineWidth = 2;
  ctx.strokeRect(42, 42, W - 84, H - 84);

  // Header metadata
  ctx.fillStyle = '#38BDF8';
  ctx.font = '700 18px "IBM Plex Mono", monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(level.cardNumber.toUpperCase(), 72, 68);

  ctx.fillStyle = '#94A3B8';
  ctx.textAlign = 'right';
  ctx.fillText(`${level.size}x${level.size} · ${level.tier.toUpperCase()}`, W - 72, 68);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '800 38px "Outfit", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(level.title, 72, 100);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(level.theme, 72, 148);

  // Artwork canvas frame
  const artFrameX = 96;
  const artFrameY = 196;
  const artFrameSize = 608;
  ctx.fillStyle = '#0B0F1A';
  ctx.fillRect(artFrameX, artFrameY, artFrameSize, artFrameSize);
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 2;
  ctx.strokeRect(artFrameX, artFrameY, artFrameSize, artFrameSize);

  // Pixel art rendering (gridlines & numbers removed for crisp finished showcase)
  const pad = 28;
  const drawArea = artFrameSize - pad * 2;
  const cellPx = Math.floor(drawArea / level.size);
  const offset = Math.floor((artFrameSize - cellPx * level.size) / 2);
  const colorMap = new Map<number, string>(level.palette.map((p) => [p.code, p.hex]));

  for (let r = 0; r < level.size; r++) {
    for (let c = 0; c < level.size; c++) {
      const code = level.grid[r][c];
      if (code === 0) continue;
      ctx.fillStyle = colorMap.get(code) ?? '#38BDF8';
      ctx.fillRect(
        artFrameX + offset + c * cellPx,
        artFrameY + offset + r * cellPx,
        cellPx,
        cellPx,
      );
    }
  }

  // Footer stats bar
  const statsY = 836;
  const stats = [
    { label: 'TIME', value: formatTime(elapsedSeconds) },
    { label: 'ACCURACY', value: `${accuracy}%` },
    { label: 'PIXELS', value: `${totalPixels}` },
    { label: 'RATING', value: '★'.repeat(stars) + '☆'.repeat(3 - stars) },
  ];

  const colW = (W - 144) / 4;
  stats.forEach((item, idx) => {
    const cx = 72 + idx * colW;
    ctx.fillStyle = '#64748B';
    ctx.font = '600 13px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(item.label, cx, statsY);

    ctx.fillStyle = idx === 3 ? '#FACC15' : '#F8FAFC';
    ctx.font = '700 24px "IBM Plex Mono", monospace';
    ctx.fillText(item.value, cx, statsY + 24);
  });

  ctx.fillStyle = '#475569';
  ctx.font = '500 13px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('RETRO PIXEL ART · COLLECTIBLE GALLERY CARD', W / 2, 910);

  return canvas.toDataURL('image/png');
}

/**
 * Generates a PNG data URL for a player-created 16x16 Free Draw artwork.
 */
export function renderCustomArtworkDataUrl(art: CustomArtwork): string {
  const canvas = document.createElement('canvas');
  const W = 640;
  const H = 760;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#0B0F1A';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, W - 40, H - 40);

  ctx.fillStyle = '#131B2E';
  ctx.fillRect(36, 36, W - 72, H - 72);

  ctx.fillStyle = '#38BDF8';
  ctx.font = '700 14px "IBM Plex Mono", monospace';
  ctx.fillText('FREE DRAW STUDIO · 16x16', 64, 68);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '800 30px "Outfit", sans-serif';
  ctx.fillText(art.title || 'Untitled Sprite', 64, 108);

  const boxX = 80;
  const boxY = 148;
  const boxS = 480;
  ctx.fillStyle = '#0B0F1A';
  ctx.fillRect(boxX, boxY, boxS, boxS);
  ctx.strokeStyle = '#24334D';
  ctx.lineWidth = 2;
  ctx.strokeRect(boxX, boxY, boxS, boxS);

  const cell = Math.floor(448 / art.size);
  const off = Math.floor((boxS - cell * art.size) / 2);
  for (let r = 0; r < art.size; r++) {
    for (let c = 0; c < art.size; c++) {
      const hex = art.cells[r]?.[c];
      if (!hex) continue;
      ctx.fillStyle = hex;
      ctx.fillRect(boxX + off + c * cell, boxY + off + r * cell, cell, cell);
    }
  }

  ctx.fillStyle = '#64748B';
  ctx.font = '500 13px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('RETRO PIXEL ART · CUSTOM CREATION', W / 2, 682);

  return canvas.toDataURL('image/png');
}
