import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Crosshair,
  Hand,
  Maximize2,
  PaintBucket,
  Paintbrush,
  Pause,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ActiveTool, LevelProgress, PixelLevel } from '../game/types';
import {
  cellKey,
  computePuzzleStats,
  findHintCell,
  formatTime,
  getConnectedRegion,
  getReadableTextColor,
} from '../game/engine';
import { soundEngine } from '../game/sound';

interface PuzzleScreenProps {
  level: PixelLevel;
  progress: LevelProgress;
  soundEnabled: boolean;
  bucketCharges: number;
  hintCharges: number;
  isPaused: boolean;
  onPaintCells: (cells: Array<{ row: number; col: number }>, usedBucket: boolean) => void;
  onWrongTap: () => void;
  onUseHint: () => void;
  onTickSecond: () => void;
  onBackToGallery: () => void;
  onToggleSound: () => void;
  onOpenPause: () => void;
}

interface PooledParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface PopAnim {
  key: string;
  startTime: number;
}

interface WrongFlash {
  row: number;
  col: number;
  startTime: number;
}

const PARTICLE_POOL_SIZE = 120;

export function PuzzleScreen({
  level,
  progress,
  soundEnabled,
  bucketCharges,
  hintCharges,
  isPaused,
  onPaintCells,
  onWrongTap,
  onUseHint,
  onTickSecond,
  onBackToGallery,
  onToggleSound,
  onOpenPause,
}: PuzzleScreenProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [selectedCode, setSelectedCode] = useState<number>(level.palette[0]?.code ?? 1);
  const [activeTool, setActiveTool] = useState<ActiveTool>('brush');
  const [wrongShakeBanner, setWrongShakeBanner] = useState(false);
  const [colorCelebration, setColorCelebration] = useState<string | null>(null);

  // Camera state stored in ref for 60fps smooth drawing without React re-render overhead
  const cameraRef = useRef({
    scale: 1,
    panX: 0,
    panY: 0,
    targetScale: 1,
    targetPanX: 0,
    targetPanY: 0,
    isAnimatingCamera: false,
    baseCellSize: 28,
    viewportW: 600,
    viewportH: 500,
  });

  // Pooled particle ring buffer (Zero-GC during animation frames)
  const particlesRef = useRef<PooledParticle[]>(
    Array.from({ length: PARTICLE_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 0.45,
      size: 4,
      color: '#38BDF8',
    })),
  );
  const particleCursorRef = useRef(0);

  // Pop animations, wrong tap flash, hint radar target, completion fade
  const popAnimsRef = useRef<PopAnim[]>([]);
  const wrongFlashRef = useRef<WrongFlash | null>(null);
  const hintTargetRef = useRef<{ row: number; col: number; startTime: number } | null>(null);
  const completeRevealStartRef = useRef<number | null>(null);

  // Input state refs (multi-touch pinch + desktop pan/drag)
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStateRef = useRef<{
    initialDist: number;
    initialScale: number;
    lastMidX: number;
    lastMidY: number;
  } | null>(null);
  const isPaintingDragRef = useRef(false);
  const isPanningDragRef = useRef(false);
  const spaceHeldRef = useRef(false);
  const lastDragPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragStreakRef = useRef(0);
  const lastWrongCellRef = useRef<string | null>(null);

  // Painted set & stats
  const paintedSet = useMemo(() => new Set<string>(progress.paintedKeys), [progress.paintedKeys]);
  const stats = useMemo(
    () => computePuzzleStats(level, paintedSet),
    [level, paintedSet],
  );

  // Refs to latest props/state for event handlers & rAF loop
  const latestRef = useRef({
    level,
    paintedSet,
    selectedCode,
    activeTool,
    bucketCharges,
    stats,
    isPaused,
    onPaintCells,
    onWrongTap,
  });
  latestRef.current = {
    level,
    paintedSet,
    selectedCode,
    activeTool,
    bucketCharges,
    stats,
    isPaused,
    onPaintCells,
    onWrongTap,
  };

  // Track previous completed color codes to fire celebration burst
  const prevCompletedCodesRef = useRef<number[]>(stats.completedCodes);
  useEffect(() => {
    const prev = new Set(prevCompletedCodesRef.current);
    const newlyDone = stats.completedCodes.filter((c) => !prev.has(c));
    prevCompletedCodesRef.current = stats.completedCodes;

    if (newlyDone.length > 0 && !stats.isComplete) {
      const code = newlyDone[0];
      const entry = level.palette.find((p) => p.code === code);
      soundEngine.playColorComplete();
      if (entry) {
        setColorCelebration(`Color #${entry.code} (${entry.name}) Complete`);
        window.setTimeout(() => setColorCelebration(null), 1800);
        // Spawn celebratory burst across the center of the board
        const cam = cameraRef.current;
        spawnBurst(cam.viewportW / 2, cam.viewportH / 2, entry.hex, 22);
      }

      // Auto-advance selection to next incomplete color
      const nextIncomplete = level.palette.find(
        (p) => (stats.remainingByCode[p.code] ?? 0) > 0,
      );
      if (nextIncomplete) {
        setSelectedCode(nextIncomplete.code);
      }
    }

    if (stats.isComplete && completeRevealStartRef.current === null) {
      completeRevealStartRef.current = performance.now();
    } else if (!stats.isComplete) {
      completeRevealStartRef.current = null;
    }
  }, [stats, level.palette]);

  // Reset camera & selected color when switching levels
  useEffect(() => {
    const firstIncomplete =
      level.palette.find((p) => (stats.remainingByCode[p.code] ?? 0) > 0) ??
      level.palette[0];
    setSelectedCode(firstIncomplete?.code ?? 1);
    setActiveTool('brush');
    hintTargetRef.current = null;
    completeRevealStartRef.current = null;
    prevCompletedCodesRef.current = stats.completedCodes;
    fitCameraToBoard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level.id]);

  // Elapsed timer tick (1Hz, paused when modal open or complete)
  useEffect(() => {
    if (isPaused || stats.isComplete) return;
    const id = window.setInterval(() => {
      onTickSecond();
    }, 1000);
    return () => window.clearInterval(id);
  }, [isPaused, stats.isComplete, onTickSecond]);

  const scheduleRenderRef = useRef<() => void>(() => {});

  const spawnBurst = useCallback((x: number, y: number, color: string, count: number) => {
    const pool = particlesRef.current;
    for (let i = 0; i < count; i++) {
      const p = pool[particleCursorRef.current];
      particleCursorRef.current = (particleCursorRef.current + 1) % PARTICLE_POOL_SIZE;
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = 55 + Math.random() * 115;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.life = 0;
      p.maxLife = 0.28 + Math.random() * 0.24;
      p.size = 3 + Math.random() * 3.5;
      p.color = color;
    }
    scheduleRenderRef.current();
  }, []);

  const fitCameraToBoard = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const w = Math.max(240, rect.width);
    const h = Math.max(240, rect.height);
    const cam = cameraRef.current;
    cam.viewportW = w;
    cam.viewportH = h;
    const padding = Math.min(w, h) < 420 ? 18 : 34;
    const usable = Math.min(w - padding * 2, h - padding * 2);
    cam.baseCellSize = Math.max(10, usable / latestRef.current.level.size);
    cam.scale = 1;
    cam.panX = 0;
    cam.panY = 0;
    cam.targetScale = 1;
    cam.targetPanX = 0;
    cam.targetPanY = 0;
    cam.isAnimatingCamera = false;
    scheduleRenderRef.current();
  }, []);

  // ResizeObserver for crisp DPR sizing and responsive mobile/desktop framing
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    fitCameraToBoard();
    const ro = new ResizeObserver(() => {
      const rect = container.getBoundingClientRect();
      cameraRef.current.viewportW = Math.max(240, rect.width);
      cameraRef.current.viewportH = Math.max(240, rect.height);
      const padding = Math.min(rect.width, rect.height) < 420 ? 18 : 34;
      const usable = Math.min(rect.width - padding * 2, rect.height - padding * 2);
      cameraRef.current.baseCellSize = Math.max(10, usable / latestRef.current.level.size);
      scheduleRenderRef.current();
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, [fitCameraToBoard]);

  // Clamp pan so board never gets lost off-screen
  const clampPan = (panX: number, panY: number, scale: number) => {
    const cam = cameraRef.current;
    const boardPx = cam.baseCellSize * latestRef.current.level.size * scale;
    const maxOffsetX = Math.max(60, boardPx * 0.55);
    const maxOffsetY = Math.max(60, boardPx * 0.55);
    return {
      x: Math.max(-maxOffsetX, Math.min(maxOffsetX, panX)),
      y: Math.max(-maxOffsetY, Math.min(maxOffsetY, panY)),
    };
  };

  // Convert viewport client coordinates -> grid (row, col)
  const clientToCell = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;

    const cam = cameraRef.current;
    const size = latestRef.current.level.size;
    const cellPx = cam.baseCellSize * cam.scale;
    const boardPx = cellPx * size;
    const originX = cam.viewportW / 2 - boardPx / 2 + cam.panX;
    const originY = cam.viewportH / 2 - boardPx / 2 + cam.panY;

    const col = Math.floor((sx - originX) / cellPx);
    const row = Math.floor((sy - originY) / cellPx);
    if (row < 0 || row >= size || col < 0 || col >= size) return null;
    return {
      row,
      col,
      centerX: originX + (col + 0.5) * cellPx,
      centerY: originY + (row + 0.5) * cellPx,
    };
  };

  // Handle painting a cell (brush or bucket)
  const interactCell = useCallback(
    (clientX: number, clientY: number, isInitialTap: boolean) => {
      const {
        level: lvl,
        paintedSet: pSet,
        selectedCode: selCode,
        activeTool: tool,
        bucketCharges: buckets,
        onPaintCells: commitPaint,
        onWrongTap: commitWrong,
      } = latestRef.current;

      const hit = clientToCell(clientX, clientY);
      if (!hit) return;

      const targetCode = lvl.grid[hit.row][hit.col];
      if (targetCode === 0) return;

      const key = cellKey(hit.row, hit.col);
      if (pSet.has(key)) return;

      if (tool === 'bucket' && isInitialTap) {
        if (buckets <= 0) {
          setActiveTool('brush');
          return;
        }
        if (targetCode !== selCode) {
          // Auto-select the clicked region's color for effortless Paint Bucket feel!
          setSelectedCode(targetCode);
        }
        const region = getConnectedRegion(lvl.grid, hit.row, hit.col, pSet);
        if (region.length > 0) {
          const entry = lvl.palette.find((p) => p.code === targetCode);
          const now = performance.now();
          region.forEach((cell) => {
            popAnimsRef.current.push({ key: cellKey(cell.row, cell.col), startTime: now });
          });
          soundEngine.playBucketSplash();
          spawnBurst(hit.centerX, hit.centerY, entry?.hex ?? '#38BDF8', 18);
          commitPaint(region, true);
          setActiveTool('brush');
        }
        return;
      }

      // Standard Brush color-by-number match check
      if (targetCode === selCode) {
        const entry = lvl.palette.find((p) => p.code === selCode);
        popAnimsRef.current.push({ key, startTime: performance.now() });
        soundEngine.playPixelPop(dragStreakRef.current++);
        spawnBurst(hit.centerX, hit.centerY, entry?.hex ?? '#38BDF8', 5);
        commitPaint([{ row: hit.row, col: hit.col }], false);
        lastWrongCellRef.current = null;
        if (
          hintTargetRef.current &&
          hintTargetRef.current.row === hit.row &&
          hintTargetRef.current.col === hit.col
        ) {
          hintTargetRef.current = null;
        }
      } else if (isInitialTap || lastWrongCellRef.current !== key) {
        lastWrongCellRef.current = key;
        wrongFlashRef.current = { row: hit.row, col: hit.col, startTime: performance.now() };
        scheduleRenderRef.current();
        soundEngine.playWrongTap();
        commitWrong();
        setWrongShakeBanner(true);
        window.setTimeout(() => setWrongShakeBanner(false), 220);
      }
    },
    [spawnBurst],
  );

  // Trigger Hint / Radar power-up
  const triggerHint = useCallback(() => {
    if (hintCharges <= 0 || stats.isComplete) return;
    const target = findHintCell(level, paintedSet, selectedCode);
    if (!target) return;

    onUseHint();
    setSelectedCode(target.code);
    setActiveTool('brush');
    soundEngine.playHintPing();

    // Smoothly zoom in and pan directly onto the hinted pixel
    const cam = cameraRef.current;
    const zoomTarget = level.size >= 24 ? 2.6 : level.size >= 16 ? 2.1 : 1.75;
    const cellPx = cam.baseCellSize * zoomTarget;
    const boardPx = cellPx * level.size;
    const cellOffsetX = (target.col + 0.5) * cellPx - boardPx / 2;
    const cellOffsetY = (target.row + 0.5) * cellPx - boardPx / 2;
    const clamped = clampPan(-cellOffsetX, -cellOffsetY, zoomTarget);

    cam.targetScale = zoomTarget;
    cam.targetPanX = clamped.x;
    cam.targetPanY = clamped.y;
    cam.isAnimatingCamera = true;

    hintTargetRef.current = {
      row: target.row,
      col: target.col,
      startTime: performance.now(),
    };
    scheduleRenderRef.current();
  }, [hintCharges, stats.isComplete, level, paintedSet, selectedCode, onUseHint]);

  // Zoom button helper
  const adjustZoom = useCallback((factor: number) => {
    const cam = cameraRef.current;
    const nextScale = Math.max(0.85, Math.min(4.5, cam.scale * factor));
    const clamped = clampPan(cam.panX * (nextScale / cam.scale), cam.panY * (nextScale / cam.scale), nextScale);
    cam.targetScale = nextScale;
    cam.targetPanX = clamped.x;
    cam.targetPanY = clamped.y;
    cam.isAnimatingCamera = true;
    scheduleRenderRef.current();
  }, []);

  // Keyboard shortcuts: 1-9, 0 select colors; Space pan; B bucket; H hint; P/Esc pause
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (latestRef.current.isPaused) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        onOpenPause();
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        spaceHeldRef.current = true;
        return;
      }

      if (e.key >= '1' && e.key <= '9') {
        const code = Number(e.key);
        if (code <= latestRef.current.level.palette.length) {
          setSelectedCode(code);
          setActiveTool('brush');
          soundEngine.playButtonClick();
        }
        return;
      }

      if (e.key === '0' && latestRef.current.level.palette.length >= 10) {
        setSelectedCode(10);
        setActiveTool('brush');
        soundEngine.playButtonClick();
        return;
      }

      if ((e.key === 'b' || e.key === 'B') && latestRef.current.bucketCharges > 0) {
        setActiveTool((curr) => (curr === 'bucket' ? 'brush' : 'bucket'));
        soundEngine.playButtonClick();
        return;
      }

      if (e.key === 'h' || e.key === 'H') {
        triggerHint();
        return;
      }

      if (e.key === '+' || e.key === '=') {
        adjustZoom(1.25);
      } else if (e.key === '-') {
        adjustZoom(0.8);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        spaceHeldRef.current = false;
      }
    };

    const handleBlur = () => {
      spaceHeldRef.current = false;
      isPaintingDragRef.current = false;
      isPanningDragRef.current = false;
      pointersRef.current.clear();
      pinchStateRef.current = null;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [onOpenPause, triggerHint, adjustZoom]);

  // Pointer & Multi-Touch Handlers on Canvas
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (latestRef.current.isPaused || latestRef.current.stats.isComplete) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    cameraRef.current.isAnimatingCamera = false;

    // Two-finger pinch-to-zoom + two-finger drag pan
    if (pointersRef.current.size === 2) {
      isPaintingDragRef.current = false;
      isPanningDragRef.current = false;
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchStateRef.current = {
        initialDist: Math.max(10, dist),
        initialScale: cameraRef.current.scale,
        lastMidX: (pts[0].x + pts[1].x) / 2,
        lastMidY: (pts[0].y + pts[1].y) / 2,
      };
      return;
    }

    // Right-click, Middle-click, Space+Drag, or Pan Tool => Pan camera
    const shouldPan =
      e.button === 2 ||
      e.button === 1 ||
      spaceHeldRef.current ||
      latestRef.current.activeTool === 'pan';

    if (shouldPan) {
      isPanningDragRef.current = true;
      lastDragPosRef.current = { x: e.clientX, y: e.clientY };
      return;
    }

    // Single-finger / Left-click => Paint
    isPaintingDragRef.current = true;
    dragStreakRef.current = 0;
    lastWrongCellRef.current = null;
    interactCell(e.clientX, e.clientY, true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Multi-touch pinch zoom + pan
    if (pointersRef.current.size === 2 && pinchStateRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;

      const cam = cameraRef.current;
      const nextScale = Math.max(
        0.85,
        Math.min(4.5, pinchStateRef.current.initialScale * (dist / pinchStateRef.current.initialDist)),
      );
      const dx = midX - pinchStateRef.current.lastMidX;
      const dy = midY - pinchStateRef.current.lastMidY;
      pinchStateRef.current.lastMidX = midX;
      pinchStateRef.current.lastMidY = midY;

      const clamped = clampPan(cam.panX + dx, cam.panY + dy, nextScale);
      cam.scale = nextScale;
      cam.panX = clamped.x;
      cam.panY = clamped.y;
      scheduleRenderRef.current();
      return;
    }

    if (isPanningDragRef.current) {
      const dx = e.clientX - lastDragPosRef.current.x;
      const dy = e.clientY - lastDragPosRef.current.y;
      lastDragPosRef.current = { x: e.clientX, y: e.clientY };
      const cam = cameraRef.current;
      const clamped = clampPan(cam.panX + dx, cam.panY + dy, cam.scale);
      cam.panX = clamped.x;
      cam.panY = clamped.y;
      scheduleRenderRef.current();
      return;
    }

    if (isPaintingDragRef.current && latestRef.current.activeTool === 'brush') {
      interactCell(e.clientX, e.clientY, false);
    }
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchStateRef.current = null;
    }
    if (pointersRef.current.size === 0) {
      isPaintingDragRef.current = false;
      isPanningDragRef.current = false;
      lastWrongCellRef.current = null;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cam = cameraRef.current;
    cam.isAnimatingCamera = false;

    const factor = e.deltaY < 0 ? 1.14 : 0.88;
    const nextScale = Math.max(0.85, Math.min(4.5, cam.scale * factor));
    const mouseX = e.clientX - rect.left - cam.viewportW / 2;
    const mouseY = e.clientY - rect.top - cam.viewportH / 2;
    const ratio = nextScale / cam.scale;

    const nextPanX = mouseX - (mouseX - cam.panX) * ratio;
    const nextPanY = mouseY - (mouseY - cam.panY) * ratio;
    const clamped = clampPan(nextPanX, nextPanY, nextScale);

    cam.scale = nextScale;
    cam.panX = clamped.x;
    cam.panY = clamped.y;
    scheduleRenderRef.current();
  };

  // Dedicated 60fps Canvas2D Render Loop (decoupled from React reconciliation)
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const render = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const canvas = canvasRef.current;
      const cam = cameraRef.current;
      if (canvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const targetW = Math.round(cam.viewportW * dpr);
        const targetH = Math.round(cam.viewportH * dpr);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          // Smooth camera interpolation (for Hint radar & zoom buttons)
          if (cam.isAnimatingCamera) {
            const t = 1 - Math.exp(-10 * dt);
            cam.scale += (cam.targetScale - cam.scale) * t;
            cam.panX += (cam.targetPanX - cam.panX) * t;
            cam.panY += (cam.targetPanY - cam.panY) * t;
            if (
              Math.abs(cam.scale - cam.targetScale) < 0.005 &&
              Math.abs(cam.panX - cam.targetPanX) < 0.5 &&
              Math.abs(cam.panY - cam.targetPanY) < 0.5
            ) {
              cam.scale = cam.targetScale;
              cam.panX = cam.targetPanX;
              cam.panY = cam.targetPanY;
              cam.isAnimatingCamera = false;
            }
          }

          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.fillStyle = '#0B0F1A';
          ctx.fillRect(0, 0, cam.viewportW, cam.viewportH);

          const { level: lvl, paintedSet: pSet, selectedCode: selCode } = latestRef.current;
          const colorMap = new Map<number, string>(lvl.palette.map((p) => [p.code, p.hex]));

          const cellPx = cam.baseCellSize * cam.scale;
          const boardPx = cellPx * lvl.size;
          const originX = cam.viewportW / 2 - boardPx / 2 + cam.panX;
          const originY = cam.viewportH / 2 - boardPx / 2 + cam.panY;

          // Fade out gridlines and numbers cleanly when 100% complete
          let gridFade = 1;
          if (completeRevealStartRef.current !== null) {
            const elapsed = (now - completeRevealStartRef.current) / 450;
            gridFade = Math.max(0, 1 - elapsed);
          }

          // Subtle arcade frame around the puzzle grid
          ctx.fillStyle = '#0E1424';
          ctx.fillRect(originX - 8, originY - 8, boardPx + 16, boardPx + 16);
          ctx.strokeStyle = gridFade < 0.5 ? '#38BDF8' : '#23324D';
          ctx.lineWidth = 2;
          ctx.strokeRect(originX - 8, originY - 8, boardPx + 16, boardPx + 16);

          // Prune finished pop animations
          popAnimsRef.current = popAnimsRef.current.filter((a) => now - a.startTime < 220);
          const popMap = new Map<string, number>();
          for (const anim of popAnimsRef.current) {
            popMap.set(anim.key, (now - anim.startTime) / 220);
          }

          // Draw cells
          const showNumbers = cellPx >= 13 && gridFade > 0.02;
          const fontSize = Math.max(9, Math.min(18, Math.floor(cellPx * 0.48)));
          if (showNumbers) {
            ctx.font = `600 ${fontSize}px "IBM Plex Mono", monospace`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
          }

          for (let r = 0; r < lvl.size; r++) {
            for (let c = 0; c < lvl.size; c++) {
              const code = lvl.grid[r][c];
              const x = originX + c * cellPx;
              const y = originY + r * cellPx;

              // Skip off-screen cells for crisp 60fps performance
              if (
                x + cellPx < -4 ||
                y + cellPx < -4 ||
                x > cam.viewportW + 4 ||
                y > cam.viewportH + 4
              ) {
                continue;
              }

              if (code === 0) {
                // Dark negative space
                ctx.fillStyle = '#0B0F1A';
                ctx.fillRect(x, y, cellPx + 0.5, cellPx + 0.5);
                continue;
              }

              const key = cellKey(r, c);
              const isPainted = pSet.has(key);

              if (isPainted) {
                const hex = colorMap.get(code) ?? '#38BDF8';
                const popT = popMap.get(key);
                if (popT !== undefined) {
                  // Crisp elastic pop animation (0.65 -> 1.12 -> 1.0)
                  const scale =
                    popT < 0.5
                      ? 0.68 + (popT / 0.5) * 0.42
                      : 1.1 - ((popT - 0.5) / 0.5) * 0.1;
                  const drawS = cellPx * scale;
                  const dx = x + (cellPx - drawS) / 2;
                  const dy = y + (cellPx - drawS) / 2;
                  ctx.fillStyle = hex;
                  ctx.fillRect(dx, dy, drawS, drawS);
                } else {
                  ctx.fillStyle = hex;
                  ctx.fillRect(x, y, cellPx + 0.4, cellPx + 0.4);
                }
              } else {
                const isSelectedMatch = code === selCode;
                ctx.fillStyle = isSelectedMatch ? '#1B2D4A' : '#131B2E';
                ctx.fillRect(x, y, cellPx, cellPx);

                // Wrong tap micro shake + crimson flash
                const wf = wrongFlashRef.current;
                if (wf && wf.row === r && wf.col === c) {
                  const elapsed = (now - wf.startTime) / 220;
                  if (elapsed < 1) {
                    const shakeX = Math.sin(elapsed * Math.PI * 5) * 2.5 * (1 - elapsed);
                    ctx.fillStyle = `rgba(244, 63, 94, ${0.45 * (1 - elapsed)})`;
                    ctx.fillRect(x + shakeX, y, cellPx, cellPx);
                  } else {
                    wrongFlashRef.current = null;
                  }
                }

                // Crisp gridline border
                if (gridFade > 0.02) {
                  ctx.strokeStyle = isSelectedMatch
                    ? `rgba(56, 189, 248, ${0.55 * gridFade})`
                    : `rgba(38, 54, 82, ${0.85 * gridFade})`;
                  ctx.lineWidth = isSelectedMatch ? 1.2 : 1;
                  ctx.strokeRect(x + 0.5, y + 0.5, cellPx - 1, cellPx - 1);
                }

                // Readable faint number (brighter for active color)
                if (showNumbers) {
                  ctx.fillStyle = isSelectedMatch
                    ? `rgba(186, 230, 253, ${0.95 * gridFade})`
                    : `rgba(148, 163, 184, ${0.58 * gridFade})`;
                  ctx.fillText(String(code), x + cellPx / 2, y + cellPx / 2 + 0.5);
                }
              }
            }
          }

          // Hint Radar pulsing beacon
          const hint = hintTargetRef.current;
          if (hint) {
            const elapsed = (now - hint.startTime) / 1000;
            if (elapsed > 3.2) {
              hintTargetRef.current = null;
            } else {
              const cx = originX + (hint.col + 0.5) * cellPx;
              const cy = originY + (hint.row + 0.5) * cellPx;
              const pulse = (elapsed * 2.2) % 1;
              const radius = cellPx * (0.65 + pulse * 1.6);
              ctx.save();
              ctx.strokeStyle = `rgba(56, 189, 248, ${1 - pulse})`;
              ctx.lineWidth = 2.5;
              ctx.beginPath();
              ctx.arc(cx, cy, radius, 0, Math.PI * 2);
              ctx.stroke();

              ctx.strokeStyle = '#FACC15';
              ctx.lineWidth = 2;
              ctx.strokeRect(
                originX + hint.col * cellPx + 1,
                originY + hint.row * cellPx + 1,
                cellPx - 2,
                cellPx - 2,
              );
              ctx.restore();
            }
          }

          // Update & draw pooled particles
          let hasActiveParticles = false;
          const pool = particlesRef.current;
          for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
            const p = pool[i];
            if (!p.active) continue;
            p.life += dt;
            if (p.life >= p.maxLife) {
              p.active = false;
              continue;
            }
            hasActiveParticles = true;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vx *= 0.94;
            p.vy *= 0.94;
            const alpha = 1 - p.life / p.maxLife;
            ctx.fillStyle = p.color;
            ctx.globalAlpha = alpha;
            ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
          }
          ctx.globalAlpha = 1;

          const revealAnimating =
            completeRevealStartRef.current !== null &&
            now - completeRevealStartRef.current < 480;
          const needsMoreFrames =
            cam.isAnimatingCamera ||
            hasActiveParticles ||
            popAnimsRef.current.length > 0 ||
            wrongFlashRef.current !== null ||
            hintTargetRef.current !== null ||
            revealAnimating;

          if (needsMoreFrames) {
            rafId = window.requestAnimationFrame(render);
          } else {
            rafId = 0;
          }
          return;
        }
      }
      rafId = 0;
    };

    const scheduleRender = () => {
      if (rafId === 0) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(render);
      }
    };

    scheduleRenderRef.current = scheduleRender;
    scheduleRender();
    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      rafId = 0;
    };
  }, []);

  // Re-render canvas whenever puzzle state or selection updates
  useEffect(() => {
    scheduleRenderRef.current();
  }, [level.id, progress.paintedKeys, selectedCode, activeTool]);

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#0B0F1A] safe-pt safe-pb safe-px">
      {/* Compact Arcade Top HUD */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#1E2B42] bg-[#0F1626] px-3 py-2 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              soundEngine.playButtonClick();
              onBackToGallery();
            }}
            aria-label="Back to My Gallery"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#24334D] bg-[#131B2E] text-slate-200 transition-colors hover:border-sky-400/70 hover:text-sky-300"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate font-display text-sm font-bold text-slate-100 sm:text-base">
                {level.title}
              </h1>
              <span className="hidden font-mono text-xs text-slate-400 sm:inline">
                {level.size}x{level.size}
              </span>
            </div>

            {/* Compact Progress Meter */}
            <div className="mt-1 flex items-center gap-2">
              <div className="h-1.5 w-24 overflow-hidden rounded-full bg-[#1E2B42] sm:w-36">
                <div
                  className="h-full bg-sky-400 transition-all duration-150"
                  style={{ width: `${stats.percent}%` }}
                />
              </div>
              <span
                data-testid="puzzle-progress-label"
                className="font-mono text-[11px] font-semibold text-sky-300 tabular-nums"
              >
                {stats.percent}% ({stats.paintedCount}/{stats.totalPaintable})
              </span>
            </div>
          </div>
        </div>

        {/* Right HUD Counters + Sound & Pause */}
        <div className="flex shrink-0 items-center gap-2">
          <div className="hidden flex-col items-end font-mono sm:flex">
            <span className="text-[10px] text-slate-400">TIME</span>
            <span className="text-xs font-bold text-slate-100 tabular-nums">
              {formatTime(progress.elapsedSeconds)}
            </span>
          </div>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleSound();
            }}
            aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#24334D] bg-[#131B2E] text-slate-200 transition-colors hover:border-sky-400/70"
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4 text-sky-400" aria-hidden="true" />
            ) : (
              <VolumeX className="h-4 w-4 text-slate-500" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              soundEngine.playButtonClick();
              onOpenPause();
            }}
            aria-label="Pause game"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#24334D] bg-[#131B2E] text-slate-200 transition-colors hover:border-sky-400/70"
          >
            <Pause className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Interactive Full-Bleed Canvas Viewport */}
      <div
        ref={containerRef}
        className={`relative min-h-0 flex-1 overflow-hidden bg-[#0B0F1A] ${
          wrongShakeBanner ? 'animate-wrong-shake' : ''
        }`}
      >
        <canvas
          ref={canvasRef}
          data-testid="puzzle-canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUpOrCancel}
          onPointerCancel={handlePointerUpOrCancel}
          onWheel={handleWheel}
          onContextMenu={(e) => e.preventDefault()}
          aria-label={`${level.title} color-by-number puzzle grid`}
          className={`canvas-no-touch block h-full w-full ${
            activeTool === 'pan'
              ? 'cursor-grab active:cursor-grabbing'
              : activeTool === 'bucket'
                ? 'cursor-cell'
                : 'cursor-crosshair'
          }`}
        />

        {/* Transient Color Complete Celebration Banner (pointer-events-none) */}
        {colorCelebration && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 rounded-lg border border-emerald-400/60 bg-[#0D211B] px-3.5 py-1.5 font-mono text-xs font-bold text-emerald-300 shadow-lg"
          >
            {colorCelebration}
          </div>
        )}
      </div>

      {/* Unified Bottom Perimeter Dock: Tools + Power-Ups + Numbered Color Swatches */}
      <div className="shrink-0 border-t border-[#1E2B42] bg-[#0F1626] px-3 pt-2.5 pb-3 sm:px-5">
        <div className="mx-auto flex w-full max-w-[960px] flex-col gap-2.5">
          {/* Tool & Power-Up Row */}
          <div className="flex items-center justify-between gap-1.5 sm:gap-2">
            <div className="flex min-w-0 items-center gap-1 sm:gap-1.5">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playButtonClick();
                  setActiveTool('brush');
                }}
                aria-pressed={activeTool === 'brush'}
                className={`inline-flex min-h-[38px] items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 sm:min-h-[40px] sm:gap-1.5 sm:px-3 sm:text-xs ${
                  activeTool === 'brush'
                    ? 'border-sky-400 bg-[#152842] text-sky-200'
                    : 'border-[#24334D] bg-[#131B2E] text-slate-300 hover:border-slate-500'
                }`}
              >
                <Paintbrush className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Paint</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playButtonClick();
                  setActiveTool((curr) => (curr === 'pan' ? 'brush' : 'pan'));
                }}
                aria-pressed={activeTool === 'pan'}
                className={`inline-flex min-h-[38px] items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 sm:min-h-[40px] sm:gap-1.5 sm:px-3 sm:text-xs ${
                  activeTool === 'pan'
                    ? 'border-sky-400 bg-[#152842] text-sky-200'
                    : 'border-[#24334D] bg-[#131B2E] text-slate-300 hover:border-slate-500'
                }`}
              >
                <Hand className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Pan</span>
              </button>

              <button
                type="button"
                disabled={bucketCharges <= 0}
                onClick={() => {
                  soundEngine.playButtonClick();
                  setActiveTool((curr) => (curr === 'bucket' ? 'brush' : 'bucket'));
                }}
                aria-pressed={activeTool === 'bucket'}
                aria-label={`Paint Bucket flood fill, ${bucketCharges} remaining`}
                className={`inline-flex min-h-[38px] items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[40px] sm:gap-1.5 sm:px-3 sm:text-xs ${
                  activeTool === 'bucket'
                    ? 'border-amber-400 bg-[#2A2210] text-amber-200'
                    : 'border-[#24334D] bg-[#131B2E] text-amber-300 hover:border-amber-400/60'
                }`}
              >
                <PaintBucket className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Bucket</span>
                <span className="font-mono tabular-nums text-[10px] sm:text-[11px]">
                  ({bucketCharges})
                </span>
              </button>

              <button
                type="button"
                disabled={hintCharges <= 0 || stats.isComplete}
                onClick={triggerHint}
                aria-label={`Hint radar, ${hintCharges} remaining`}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#24334D] bg-[#131B2E] px-2 py-1.5 text-[11px] font-semibold text-sky-300 transition-colors hover:border-sky-400/70 whitespace-nowrap shrink-0 disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[40px] sm:gap-1.5 sm:px-3 sm:text-xs"
              >
                <Crosshair className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Hint</span>
                <span className="font-mono tabular-nums text-[10px] sm:text-[11px]">
                  ({hintCharges})
                </span>
              </button>
            </div>

            {/* Zoom Controls */}
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => adjustZoom(0.8)}
                aria-label="Zoom out"
                className="hidden h-10 w-10 items-center justify-center rounded-lg border border-[#24334D] bg-[#131B2E] text-slate-300 hover:border-sky-400/60 hover:text-sky-200 sm:flex"
              >
                <ZoomOut className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playButtonClick();
                  fitCameraToBoard();
                }}
                aria-label="Reset zoom and center board"
                className="flex h-[38px] w-[38px] items-center justify-center rounded-lg border border-[#24334D] bg-[#131B2E] text-slate-300 hover:border-sky-400/60 hover:text-sky-200 sm:h-10 sm:w-10"
              >
                <Maximize2 className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => adjustZoom(1.25)}
                aria-label="Zoom in"
                className="hidden h-10 w-10 items-center justify-center rounded-lg border border-[#24334D] bg-[#131B2E] text-slate-300 hover:border-sky-400/60 hover:text-sky-200 sm:flex"
              >
                <ZoomIn className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Numbered Color Swatches Bar */}
          <div
            role="radiogroup"
            aria-label="Color palette swatches"
            className="flex items-center gap-2 overflow-x-auto pb-0.5 arcade-scroll"
          >
            {level.palette.map((entry) => {
              const remaining = stats.remainingByCode[entry.code] ?? 0;
              const isDone = remaining === 0;
              const isSelected = selectedCode === entry.code;
              const fg = getReadableTextColor(entry.hex);

              return (
                <button
                  key={entry.code}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  aria-label={`Color ${entry.code} ${entry.name}, ${
                    isDone ? 'completed' : `${remaining} pixels remaining`
                  }`}
                  onClick={() => {
                    soundEngine.playButtonClick();
                    setSelectedCode(entry.code);
                    if (activeTool === 'pan') setActiveTool('brush');
                  }}
                  className={`relative flex min-h-[52px] min-w-[54px] shrink-0 flex-col items-center justify-center rounded-xl border-2 px-2 py-1 transition-transform active:scale-95 ${
                    isSelected
                      ? 'border-sky-300 shadow-[0_0_14px_rgba(56,189,248,0.45)]'
                      : 'border-[#24334D] hover:border-slate-500'
                  } ${isDone ? 'opacity-45' : ''}`}
                  style={{ backgroundColor: entry.hex, color: fg }}
                >
                  <span className="font-mono text-base font-bold leading-none tabular-nums">
                    {isDone ? (
                      <Check className="h-4 w-4 stroke-[3]" aria-hidden="true" />
                    ) : (
                      entry.code
                    )}
                  </span>
                  <span className="mt-1 font-mono text-[10px] font-semibold leading-none opacity-90 tabular-nums">
                    {isDone ? 'DONE' : remaining}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
