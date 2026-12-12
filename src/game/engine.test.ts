import test from 'node:test';
import assert from 'node:assert/strict';
import { PIXEL_LEVELS } from './levels';
import {
  calculateAccuracy,
  calculateStars,
  cellKey,
  computeNextStreak,
  computePuzzleStats,
  findHintCell,
  formatTime,
  getConnectedRegion,
  isLevelUnlocked,
} from './engine';

test('all 12 handcrafted levels exist with exact tier counts, grid sizes, and active palettes', () => {
  assert.equal(PIXEL_LEVELS.length, 12);

  const easy = PIXEL_LEVELS.filter((l) => l.tier === 'easy');
  const medium = PIXEL_LEVELS.filter((l) => l.tier === 'medium');
  const hard = PIXEL_LEVELS.filter((l) => l.tier === 'hard');
  assert.equal(easy.length, 4);
  assert.equal(medium.length, 4);
  assert.equal(hard.length, 4);

  for (const level of PIXEL_LEVELS) {
    const expectedSize = level.tier === 'easy' ? 12 : level.tier === 'medium' ? 16 : 24;
    assert.equal(level.size, expectedSize, `${level.id} size`);
    assert.equal(level.grid.length, expectedSize, `${level.id} rows`);

    if (level.tier === 'easy') {
      assert.ok(level.palette.length >= 5 && level.palette.length <= 6, `${level.id} palette size`);
    } else if (level.tier === 'medium') {
      assert.ok(level.palette.length >= 7 && level.palette.length <= 8, `${level.id} palette size`);
    } else {
      assert.ok(level.palette.length >= 9 && level.palette.length <= 10, `${level.id} palette size`);
    }

    const usedCodes = new Set<number>();
    for (let r = 0; r < level.size; r++) {
      assert.equal(level.grid[r].length, expectedSize, `${level.id} row ${r} cols`);
      for (let c = 0; c < level.size; c++) {
        const code = level.grid[r][c];
        assert.ok(
          Number.isInteger(code) && code >= 0 && code <= level.palette.length,
          `${level.id} invalid code ${code} at (${r},${c})`,
        );
        if (code > 0) usedCodes.add(code);
      }
    }

    for (const entry of level.palette) {
      assert.ok(usedCodes.has(entry.code), `${level.id} unused palette code ${entry.code}`);
    }
  }
});

test('computePuzzleStats tracks remaining colors, completed colors, and 100% completion', () => {
  const rocket = PIXEL_LEVELS[0];
  const emptyStats = computePuzzleStats(rocket, []);
  assert.ok(emptyStats.totalPaintable > 40);
  assert.equal(emptyStats.paintedCount, 0);
  assert.equal(emptyStats.percent, 0);
  assert.equal(emptyStats.isComplete, false);
  assert.equal(emptyStats.completedCodes.length, 0);

  // Paint all cells of code 4 (Cyan Window)
  const code4Keys: string[] = [];
  for (let r = 0; r < rocket.size; r++) {
    for (let c = 0; c < rocket.size; c++) {
      if (rocket.grid[r][c] === 4) code4Keys.push(cellKey(r, c));
    }
  }
  const midStats = computePuzzleStats(rocket, code4Keys);
  assert.equal(midStats.remainingByCode[4], 0);
  assert.deepEqual(midStats.completedCodes, [4]);
  assert.equal(midStats.isComplete, false);

  // Paint all non-zero cells
  const allKeys: string[] = [];
  for (let r = 0; r < rocket.size; r++) {
    for (let c = 0; c < rocket.size; c++) {
      if (rocket.grid[r][c] !== 0) allKeys.push(cellKey(r, c));
    }
  }
  const fullStats = computePuzzleStats(rocket, allKeys);
  assert.equal(fullStats.percent, 100);
  assert.equal(fullStats.isComplete, true);
  assert.equal(fullStats.completedCodes.length, rocket.palette.length);
});

test('Paint Bucket flood-fill finds only connected matching cells and skips painted cells', () => {
  const miniGrid = [
    [0, 1, 1, 0],
    [0, 1, 2, 1],
    [0, 0, 2, 1],
    [0, 0, 0, 0],
  ];
  const painted = new Set<string>(['0,1']);
  const region = getConnectedRegion(miniGrid, 0, 2, painted);
  // (0,1) is already painted, (0,2) and (1,1) are connected through (0,1)!
  const keys = region.map((p) => cellKey(p.row, p.col)).sort();
  assert.deepEqual(keys, ['0,2', '1,1']);
});

test('Hint radar finds selected color first and falls back when selected color is complete', () => {
  const heart = PIXEL_LEVELS[1];
  const painted = new Set<string>();
  const hint = findHintCell(heart, painted, 5);
  assert.ok(hint);
  assert.equal(hint.code, 5);
  assert.equal(heart.grid[hint.row][hint.col], 5);

  // Mark all code 5 cells painted and request hint for 5 -> falls back to another incomplete code
  for (let r = 0; r < heart.size; r++) {
    for (let c = 0; c < heart.size; c++) {
      if (heart.grid[r][c] === 5) painted.add(cellKey(r, c));
    }
  }
  const fallback = findHintCell(heart, painted, 5);
  assert.ok(fallback);
  assert.notEqual(fallback.code, 5);
});

test('stars, accuracy, streaks, time formatting, and progression unlocks behave deterministically', () => {
  assert.equal(calculateAccuracy(95, 5), 95);
  assert.equal(calculateStars(95, 80, 'easy'), 3);
  assert.equal(calculateStars(82, 200, 'easy'), 2);
  assert.equal(calculateStars(60, 200, 'easy'), 1);
  assert.equal(formatTime(125), '02:05');

  assert.equal(computeNextStreak(null, '2026-12-12', 0), 1);
  assert.equal(computeNextStreak('2026-12-12', '2026-12-12', 4), 4);
  assert.equal(computeNextStreak('2026-12-11', '2026-12-12', 4), 5);
  assert.equal(computeNextStreak('2026-12-08', '2026-12-12', 4), 1);

  // Progression unlocks: Easy 1-4, Medium 1, Hard 1 start unlocked; Medium 2 starts locked
  const medium1 = PIXEL_LEVELS.find((l) => l.id === 'vintage-gameboy')!;
  const medium2 = PIXEL_LEVELS.find((l) => l.id === 'pixel-sword')!;
  assert.equal(isLevelUnlocked(medium1, PIXEL_LEVELS, {}).unlocked, true);
  assert.equal(isLevelUnlocked(medium2, PIXEL_LEVELS, {}).unlocked, false);

  // Completing Medium 1 unlocks Medium 2
  const afterMedium1 = {
    [medium1.id]: {
      levelId: medium1.id,
      paintedKeys: [],
      elapsedSeconds: 90,
      correctTaps: 100,
      wrongTaps: 0,
      completed: true,
      starsEarned: 3,
    },
  };
  assert.equal(isLevelUnlocked(medium2, PIXEL_LEVELS, afterMedium1).unlocked, true);
});
