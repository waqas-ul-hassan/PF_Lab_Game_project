import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PIXEL_LEVELS } from './game/levels';
import {
  CustomArtwork,
  GameShellState,
  PixelLevel,
  PlayerSaveData,
  PlayingView,
} from './game/types';
import {
  calculateAccuracy,
  calculateStars,
  cellKey,
  computePuzzleStats,
  isLevelUnlocked,
} from './game/engine';
import {
  getOrCreateProgress,
  loadPlayerSave,
  savePlayerData,
} from './game/storage';
import { soundEngine } from './game/sound';
import { TitleScreen } from './components/TitleScreen';
import { GalleryHub } from './components/GalleryHub';
import { PuzzleScreen } from './components/PuzzleScreen';
import { PauseModal } from './components/PauseModal';
import { VictoryGalleryCardModal } from './components/VictoryGalleryCardModal';
import { FreeDrawStudio } from './components/FreeDrawStudio';
import { OfflineIndicator } from './components/PWAInstallButton';

interface VictorySnapshot {
  levelId: string;
  elapsedSeconds: number;
  accuracy: number;
  stars: number;
  totalPixels: number;
}

export default function App() {
  const autostart = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);

  const [saveData, setSaveData] = useState<PlayerSaveData>(() => {
    const loaded = loadPlayerSave();
    soundEngine.setEnabled(loaded.soundEnabled);
    return loaded;
  });

  const [shellState, setShellState] = useState<GameShellState>(() =>
    autostart ? 'playing' : 'title',
  );
  const [playingView, setPlayingView] = useState<PlayingView>(() =>
    autostart ? 'puzzle' : 'gallery',
  );
  const [activeLevelId, setActiveLevelId] = useState<string>(() => {
    // Pick first unlocked incomplete level, else first level
    const loaded = loadPlayerSave();
    const firstOpen = PIXEL_LEVELS.find((lvl) => {
      const unlock = isLevelUnlocked(lvl, PIXEL_LEVELS, loaded.progressByLevel);
      return unlock.unlocked && !loaded.progressByLevel[lvl.id]?.completed;
    });
    return firstOpen?.id ?? PIXEL_LEVELS[0].id;
  });
  const [editingCustomArt, setEditingCustomArt] = useState<CustomArtwork | undefined>(
    undefined,
  );
  const [victorySnapshot, setVictorySnapshot] = useState<VictorySnapshot | null>(null);
  const victoryTimerRef = useRef<number | null>(null);

  // Persist save data to localStorage on every change
  useEffect(() => {
    savePlayerData(saveData);
    soundEngine.setEnabled(saveData.soundEnabled);
  }, [saveData]);

  // Mirror game state machine to document.body.dataset.state
  useEffect(() => {
    document.body.dataset.state = shellState;
  }, [shellState]);

  useEffect(() => {
    return () => {
      if (victoryTimerRef.current !== null) {
        window.clearTimeout(victoryTimerRef.current);
      }
    };
  }, []);

  const activeLevel = useMemo(
    () => PIXEL_LEVELS.find((l) => l.id === activeLevelId) ?? PIXEL_LEVELS[0],
    [activeLevelId],
  );

  const activeProgress = useMemo(
    () => getOrCreateProgress(saveData, activeLevel.id),
    [saveData, activeLevel.id],
  );

  const activeStats = useMemo(
    () => computePuzzleStats(activeLevel, activeProgress.paintedKeys),
    [activeLevel, activeProgress.paintedKeys],
  );

  const handleToggleSound = useCallback(() => {
    setSaveData((prev) => {
      const nextEnabled = !prev.soundEnabled;
      soundEngine.setEnabled(nextEnabled);
      if (nextEnabled) soundEngine.playButtonClick();
      return { ...prev, soundEnabled: nextEnabled };
    });
  }, []);

  const handlePlayNow = useCallback(() => {
    soundEngine.playButtonClick();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    // Resume first unlocked incomplete puzzle
    const candidate = PIXEL_LEVELS.find((lvl) => {
      const unlock = isLevelUnlocked(lvl, PIXEL_LEVELS, saveData.progressByLevel);
      return unlock.unlocked && !saveData.progressByLevel[lvl.id]?.completed;
    });
    setActiveLevelId(candidate?.id ?? PIXEL_LEVELS[0].id);
    setVictorySnapshot(null);
    setPlayingView('puzzle');
    setShellState('playing');
  }, [saveData.progressByLevel]);

  const handleOpenGallery = useCallback(() => {
    soundEngine.playButtonClick();
    setVictorySnapshot(null);
    setPlayingView('gallery');
    setShellState('playing');
  }, []);

  const handleOpenFreeDraw = useCallback((editArt?: CustomArtwork) => {
    soundEngine.playButtonClick();
    setEditingCustomArt(editArt);
    setVictorySnapshot(null);
    setPlayingView('freedraw');
    setShellState('playing');
  }, []);

  const handleSelectLevelFromGallery = useCallback(
    (level: PixelLevel) => {
      soundEngine.playButtonClick();
      const prog = saveData.progressByLevel[level.id];
      setActiveLevelId(level.id);
      setPlayingView('puzzle');

      if (prog?.completed) {
        const stats = computePuzzleStats(level, prog.paintedKeys);
        const acc = calculateAccuracy(prog.correctTaps, prog.wrongTaps);
        setVictorySnapshot({
          levelId: level.id,
          elapsedSeconds: prog.bestTimeSeconds ?? prog.elapsedSeconds,
          accuracy: acc,
          stars: prog.starsEarned || 3,
          totalPixels: stats.totalPaintable,
        });
        setShellState('gameover');
      } else {
        setVictorySnapshot(null);
        setShellState('playing');
      }
    },
    [saveData.progressByLevel],
  );

  const handlePaintCells = useCallback(
    (cells: Array<{ row: number; col: number }>, usedBucket: boolean) => {
      if (cells.length === 0) return;

      setSaveData((prev) => {
        const lvl = PIXEL_LEVELS.find((l) => l.id === activeLevelId) ?? PIXEL_LEVELS[0];
        const currProg = getOrCreateProgress(prev, lvl.id);
        const keySet = new Set<string>(currProg.paintedKeys);
        let added = 0;

        for (const c of cells) {
          const k = cellKey(c.row, c.col);
          if (!keySet.has(k)) {
            keySet.add(k);
            added++;
          }
        }

        if (added === 0) return prev;

        const nextKeys = Array.from(keySet);
        const nextCorrect = currProg.correctTaps + added;
        const stats = computePuzzleStats(lvl, nextKeys);
        const justCompleted = stats.isComplete && !currProg.completed;

        const accuracy = calculateAccuracy(nextCorrect, currProg.wrongTaps);
        const stars = justCompleted
          ? Math.max(
              currProg.starsEarned,
              calculateStars(accuracy, currProg.elapsedSeconds, lvl.tier),
            )
          : currProg.starsEarned;

        const bestTime = justCompleted
          ? currProg.bestTimeSeconds !== undefined
            ? Math.min(currProg.bestTimeSeconds, currProg.elapsedSeconds)
            : currProg.elapsedSeconds
          : currProg.bestTimeSeconds;

        const updatedProg = {
          ...currProg,
          paintedKeys: nextKeys,
          correctTaps: nextCorrect,
          completed: currProg.completed || justCompleted,
          completedAt: justCompleted ? new Date().toISOString() : currProg.completedAt,
          bestTimeSeconds: bestTime,
          starsEarned: stars,
        };

        // Reward +1 Paint Bucket and +1 Hint upon completing a puzzle!
        const nextBucketCharges =
          Math.max(0, prev.bucketCharges - (usedBucket ? 1 : 0)) + (justCompleted ? 1 : 0);
        const nextHintCharges = prev.hintCharges + (justCompleted ? 1 : 0);

        if (justCompleted) {
          soundEngine.playVictoryFanfare();
          const snapshot: VictorySnapshot = {
            levelId: lvl.id,
            elapsedSeconds: currProg.elapsedSeconds,
            accuracy,
            stars,
            totalPixels: stats.totalPaintable,
          };
          if (victoryTimerRef.current !== null) {
            window.clearTimeout(victoryTimerRef.current);
          }
          // Brief 520ms beat so numbers & grid lines visibly dissolve before card showcase
          victoryTimerRef.current = window.setTimeout(() => {
            setVictorySnapshot(snapshot);
            setShellState('gameover');
          }, 520);
        }

        return {
          ...prev,
          bucketCharges: nextBucketCharges,
          hintCharges: nextHintCharges,
          progressByLevel: {
            ...prev.progressByLevel,
            [lvl.id]: updatedProg,
          },
        };
      });
    },
    [activeLevelId],
  );

  const handleWrongTap = useCallback(() => {
    setSaveData((prev) => {
      const currProg = getOrCreateProgress(prev, activeLevelId);
      return {
        ...prev,
        progressByLevel: {
          ...prev.progressByLevel,
          [activeLevelId]: {
            ...currProg,
            wrongTaps: currProg.wrongTaps + 1,
          },
        },
      };
    });
  }, [activeLevelId]);

  const handleUseHint = useCallback(() => {
    setSaveData((prev) => ({
      ...prev,
      hintCharges: Math.max(0, prev.hintCharges - 1),
    }));
  }, []);

  const handleTickSecond = useCallback(() => {
    setSaveData((prev) => {
      const currProg = getOrCreateProgress(prev, activeLevelId);
      if (currProg.completed) return prev;
      return {
        ...prev,
        progressByLevel: {
          ...prev.progressByLevel,
          [activeLevelId]: {
            ...currProg,
            elapsedSeconds: currProg.elapsedSeconds + 1,
          },
        },
      };
    });
  }, [activeLevelId]);

  const handleRestartPuzzle = useCallback(() => {
    soundEngine.playButtonClick();
    setSaveData((prev) => {
      const currProg = getOrCreateProgress(prev, activeLevelId);
      return {
        ...prev,
        progressByLevel: {
          ...prev.progressByLevel,
          [activeLevelId]: {
            ...currProg,
            paintedKeys: [],
            elapsedSeconds: 0,
            correctTaps: 0,
            wrongTaps: 0,
            completed: false,
          },
        },
      };
    });
    setVictorySnapshot(null);
    setShellState('playing');
  }, [activeLevelId]);

  const handleNextLevel = useCallback(() => {
    soundEngine.playButtonClick();
    const idx = PIXEL_LEVELS.findIndex((l) => l.id === activeLevelId);
    const nextLvl =
      PIXEL_LEVELS.slice(idx + 1).find((l) => {
        const unlock = isLevelUnlocked(l, PIXEL_LEVELS, saveData.progressByLevel);
        return unlock.unlocked;
      }) ?? PIXEL_LEVELS[(idx + 1) % PIXEL_LEVELS.length];

    setActiveLevelId(nextLvl.id);
    setVictorySnapshot(null);
    setPlayingView('puzzle');
    setShellState('playing');
  }, [activeLevelId, saveData.progressByLevel]);

  const handleSaveCustomArt = useCallback((art: CustomArtwork) => {
    setSaveData((prev) => {
      const exists = prev.customArtworks.some((a) => a.id === art.id);
      const nextList = exists
        ? prev.customArtworks.map((a) => (a.id === art.id ? art : a))
        : [art, ...prev.customArtworks];
      return { ...prev, customArtworks: nextList };
    });
    setEditingCustomArt(art);
  }, []);

  const handleDeleteCustomArt = useCallback((id: string) => {
    soundEngine.playButtonClick();
    setSaveData((prev) => ({
      ...prev,
      customArtworks: prev.customArtworks.filter((a) => a.id !== id),
    }));
  }, []);

  const victoryLevel = victorySnapshot
    ? PIXEL_LEVELS.find((l) => l.id === victorySnapshot.levelId) ?? activeLevel
    : activeLevel;

  const hasNextUnlocked = useMemo(() => {
    const idx = PIXEL_LEVELS.findIndex((l) => l.id === activeLevel.id);
    return idx < PIXEL_LEVELS.length - 1;
  }, [activeLevel.id]);

  return (
    <>
      {shellState === 'title' && (
        <TitleScreen
          saveData={saveData}
          onPlayNow={handlePlayNow}
          onOpenGallery={handleOpenGallery}
          onOpenFreeDraw={() => handleOpenFreeDraw()}
          onToggleSound={handleToggleSound}
        />
      )}

      {shellState !== 'title' && playingView === 'gallery' && (
        <GalleryHub
          saveData={saveData}
          onSelectLevel={handleSelectLevelFromGallery}
          onOpenFreeDraw={handleOpenFreeDraw}
          onDeleteCustomArt={handleDeleteCustomArt}
          onBackToTitle={() => {
            soundEngine.playButtonClick();
            setShellState('title');
          }}
          onToggleSound={handleToggleSound}
        />
      )}

      {shellState !== 'title' && playingView === 'freedraw' && (
        <FreeDrawStudio
          initialArtwork={editingCustomArt}
          onSaveArtwork={handleSaveCustomArt}
          onBackToGallery={handleOpenGallery}
        />
      )}

      {shellState !== 'title' && playingView === 'puzzle' && (
        <PuzzleScreen
          level={activeLevel}
          progress={activeProgress}
          soundEnabled={saveData.soundEnabled}
          bucketCharges={saveData.bucketCharges}
          hintCharges={saveData.hintCharges}
          isPaused={shellState === 'paused' || shellState === 'gameover'}
          onPaintCells={handlePaintCells}
          onWrongTap={handleWrongTap}
          onUseHint={handleUseHint}
          onTickSecond={handleTickSecond}
          onBackToGallery={handleOpenGallery}
          onToggleSound={handleToggleSound}
          onOpenPause={() => setShellState('paused')}
        />
      )}

      {shellState === 'paused' && playingView === 'puzzle' && (
        <PauseModal
          level={activeLevel}
          percent={activeStats.percent}
          elapsedSeconds={activeProgress.elapsedSeconds}
          onResume={() => {
            soundEngine.playButtonClick();
            setShellState('playing');
          }}
          onRestart={handleRestartPuzzle}
          onGoGallery={handleOpenGallery}
          onGoTitle={() => {
            soundEngine.playButtonClick();
            setShellState('title');
          }}
        />
      )}

      {shellState === 'gameover' && victorySnapshot && (
        <VictoryGalleryCardModal
          level={victoryLevel}
          elapsedSeconds={victorySnapshot.elapsedSeconds}
          accuracy={victorySnapshot.accuracy}
          stars={victorySnapshot.stars}
          totalPixels={victorySnapshot.totalPixels}
          hasNextLevel={hasNextUnlocked}
          onNextLevel={handleNextLevel}
          onOpenGallery={handleOpenGallery}
          onReplay={handleRestartPuzzle}
        />
      )}

      <OfflineIndicator />
    </>
  );
}
