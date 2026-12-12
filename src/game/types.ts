export type DifficultyTier = 'easy' | 'medium' | 'hard';

export interface PaletteEntry {
  code: number; // 1..N
  name: string;
  hex: string;
}

export interface PixelLevel {
  id: string;
  cardNumber: string;
  title: string;
  theme: string;
  tier: DifficultyTier;
  size: number; // 12, 16, or 24
  palette: PaletteEntry[];
  /** 2D integer grid where 0 = dark negative space and 1..N = numbered color cells */
  grid: number[][];
}

export interface LevelProgress {
  levelId: string;
  /** Encoded cell keys "r,c" that have been correctly painted */
  paintedKeys: string[];
  elapsedSeconds: number;
  correctTaps: number;
  wrongTaps: number;
  completed: boolean;
  completedAt?: string;
  bestTimeSeconds?: number;
  starsEarned: number; // 0..3
}

export interface CustomArtwork {
  id: string;
  title: string;
  createdAt: string;
  size: number; // 16
  /** 16x16 grid of hex strings or '' for transparent/dark cell */
  cells: string[][];
}

export interface PlayerSaveData {
  version: number;
  soundEnabled: boolean;
  bucketCharges: number;
  hintCharges: number;
  streakDays: number;
  lastPlayedDate: string | null; // YYYY-MM-DD
  progressByLevel: Record<string, LevelProgress>;
  customArtworks: CustomArtwork[];
}

export interface PuzzleStats {
  totalPaintable: number;
  paintedCount: number;
  percent: number;
  remainingByCode: Record<number, number>;
  totalByCode: Record<number, number>;
  completedCodes: number[];
  isComplete: boolean;
}

export type GameShellState = 'title' | 'playing' | 'paused' | 'gameover';
export type PlayingView = 'gallery' | 'puzzle' | 'freedraw';
export type ActiveTool = 'brush' | 'pan' | 'bucket';
