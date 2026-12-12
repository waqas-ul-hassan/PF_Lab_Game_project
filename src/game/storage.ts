import { LevelProgress, PlayerSaveData } from './types';
import { computeNextStreak, getTodayIsoDate } from './engine';

const STORAGE_KEY = 'retro-pixel-color-save-v1';

export function createDefaultSaveData(): PlayerSaveData {
  return {
    version: 1,
    soundEnabled: true,
    bucketCharges: 3,
    hintCharges: 4,
    streakDays: 1,
    lastPlayedDate: getTodayIsoDate(),
    progressByLevel: {},
    customArtworks: [],
  };
}

export function loadPlayerSave(): PlayerSaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSaveData();
    const parsed = JSON.parse(raw) as Partial<PlayerSaveData>;
    const today = getTodayIsoDate();
    const streakDays = computeNextStreak(
      parsed.lastPlayedDate ?? null,
      today,
      parsed.streakDays ?? 1,
    );

    return {
      version: 1,
      soundEnabled: parsed.soundEnabled ?? true,
      bucketCharges: typeof parsed.bucketCharges === 'number' ? parsed.bucketCharges : 3,
      hintCharges: typeof parsed.hintCharges === 'number' ? parsed.hintCharges : 4,
      streakDays,
      lastPlayedDate: today,
      progressByLevel: parsed.progressByLevel ?? {},
      customArtworks: Array.isArray(parsed.customArtworks) ? parsed.customArtworks : [],
    };
  } catch {
    return createDefaultSaveData();
  }
}

export function savePlayerData(data: PlayerSaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function getOrCreateProgress(
  save: PlayerSaveData,
  levelId: string,
): LevelProgress {
  return (
    save.progressByLevel[levelId] ?? {
      levelId,
      paintedKeys: [],
      elapsedSeconds: 0,
      correctTaps: 0,
      wrongTaps: 0,
      completed: false,
      starsEarned: 0,
    }
  );
}
