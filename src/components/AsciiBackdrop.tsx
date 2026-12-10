import { useEffect, useRef } from 'react';
import {
  fallbackComputeLut,
  fallbackGlitchProfile,
  fallbackProceduralField,
  pyEngine,
} from '../lib/pyodideEngine';
import { BUILTIN_SCENES } from '../lib/types';
import type { AtmosphereSettings } from '../lib/types';

export interface AsciiSnapshotApi {
  captureText: () => string;
  capturePngDataUrl: () => string;
}

interface AsciiBackdropProps {
  settings: AtmosphereSettings;
  customImageUrl: string | null;
  glitchSignal: number;
  pythonCodeVersion: number;
  onRegisterSnapshot?: (api: AsciiSnapshotApi) => void;
}

const GLITCH_GLYPHS = '/\\|[]{}<>#%@!?=+*^~:;01';
const PICTURE_MASK_THRESHOLD = 0.085;

export default function AsciiBackdrop({
  settings,
  customImageUrl,
  glitchSignal,
  pythonCodeVersion,
  onRegisterSnapshot,
}: AsciiBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const lutRef = useRef<string[]>(
    fallbackComputeLut(settings.ramp, settings.contrast, settings.gamma)
  );
  const currentGridRef = useRef<Float32Array>(new Float32Array(0));
  const previousGridRef = useRef<Float32Array>(new Float32Array(0));
  const gridDimsRef = useRef<{ cols: number; rows: number }>({ cols: 0, rows: 0 });
  const latestTextFrameRef = useRef<string>('');
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const glitchStateRef = useRef<{
    active: boolean;
    startTime: number;
    duration: number;
    seed: number;
    profileCache: [number, number, number][];
  }>({
    active: false,
    startTime: 0,
    duration: 500,
    seed: 1,
    profileCache: [],
  });

  const pointerRef = useRef<{
    x: number;
    y: number;
    active: boolean;
    glowStrength: number;
  }>({
    x: -1000,
    y: -1000,
    active: false,
    glowStrength: 0,
  });

  // Update Python-generated luminance LUT whenever ramp/contrast/gamma/Python code changes
  useEffect(() => {
    let cancelled = false;
    pyEngine
      .computeLut(settings.ramp, settings.contrast, settings.gamma)
      .then((lut) => {
        if (!cancelled) lutRef.current = lut;
      });
    return () => {
      cancelled = true;
    };
  }, [settings.ramp, settings.contrast, settings.gamma, pythonCodeVersion]);

  // Trigger glitch transition strictly on scene/page changes or manual glitch action
  useEffect(() => {
    if (glitchSignal === 0) return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const seed = Math.floor(Math.random() * 9999) + 1;
    glitchStateRef.current = {
      active: true,
      startTime: performance.now(),
      duration: prefersReduced ? 200 : 500,
      seed,
      profileCache: fallbackGlitchProfile(
        Math.max(12, gridDimsRef.current.rows),
        0.5,
        settingsRef.current.glitchIntensity,
        seed
      ),
    };
    if (gridDimsRef.current.rows > 0) {
      pyEngine
        .computeGlitchProfile(
          gridDimsRef.current.rows,
          0.48,
          settingsRef.current.glitchIntensity,
          seed
        )
        .then((profile) => {
          if (glitchStateRef.current.seed === seed) {
            glitchStateRef.current.profileCache = profile;
          }
        });
    }
  }, [glitchSignal]);

  // Register PNG & Raw ASCII snapshot exporters
  useEffect(() => {
    if (!onRegisterSnapshot) return;
    onRegisterSnapshot({
      captureText: () => latestTextFrameRef.current,
      capturePngDataUrl: () => canvasRef.current?.toDataURL('image/png') || '',
    });
  }, [onRegisterSnapshot]);

  // Sample active image scene into normalized luminance Float32Array
  useEffect(() => {
    const sampleImageScene = (img: HTMLImageElement, cols: number, rows: number) => {
      if (cols <= 0 || rows <= 0) return;
      const off = document.createElement('canvas');
      off.width = cols;
      off.height = rows;
      const octx = off.getContext('2d', { willReadFrequently: true });
      if (!octx) return;

      const canvasAspect = (cols * 0.62) / rows;
      const imgAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
      let sx = 0;
      let sy = 0;
      let sw = img.naturalWidth;
      let sh = img.naturalHeight;
      if (imgAspect > canvasAspect) {
        sw = img.naturalHeight * canvasAspect;
        sx = (img.naturalWidth - sw) * 0.5;
      } else {
        sh = img.naturalWidth / canvasAspect;
        sy = (img.naturalHeight - sh) * 0.5;
      }

      octx.fillStyle = '#000000';
      octx.fillRect(0, 0, cols, rows);
      octx.drawImage(img, sx, sy, sw, sh, 0, 0, cols, rows);
      const { data } = octx.getImageData(0, 0, cols, rows);
      const nextGrid = new Float32Array(cols * rows);
      for (let i = 0; i < cols * rows; i++) {
        const p = i * 4;
        nextGrid[i] = (0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]) / 255;
      }
      if (currentGridRef.current.length === nextGrid.length) {
        previousGridRef.current = new Float32Array(currentGridRef.current);
      } else {
        previousGridRef.current = new Float32Array(nextGrid.length);
      }
      currentGridRef.current = nextGrid;
    };

    const loadSceneSource = () => {
      const { cols, rows } = gridDimsRef.current;
      if (cols <= 0 || rows <= 0) return;

      const sceneId = settings.sceneId;
      if (sceneId === 'proc_interference' || sceneId === 'proc_tunnel') {
        if (currentGridRef.current.length === cols * rows) {
          previousGridRef.current = new Float32Array(currentGridRef.current);
        }
        currentGridRef.current = fallbackProceduralField(cols, rows, performance.now() * 0.001, sceneId);
        return;
      }

      const url =
        sceneId === 'custom' && customImageUrl
          ? customImageUrl
          : BUILTIN_SCENES.find((s) => s.id === sceneId)?.imageUrl || BUILTIN_SCENES[0].imageUrl!;

      const cached = imageCacheRef.current.get(url);
      if (cached && cached.complete && cached.naturalWidth > 0) {
        sampleImageScene(cached, cols, rows);
        return;
      }

      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        imageCacheRef.current.set(url, img);
        sampleImageScene(img, gridDimsRef.current.cols, gridDimsRef.current.rows);
      };
      img.onerror = () => {
        currentGridRef.current = fallbackProceduralField(
          gridDimsRef.current.cols,
          gridDimsRef.current.rows,
          0,
          'proc_interference'
        );
      };
      img.src = url;
    };

    const timer = window.setTimeout(loadSceneSource, 10);
    return () => window.clearTimeout(timer);
  }, [settings.sceneId, settings.cellSize, customImageUrl]);

  // Main 60fps monochrome ASCII canvas loop (picture-only grey -> white reactivity)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let lastProcPyFetch = 0;
    let pyProcGrid: Float32Array | null = null;
    let pyProcBusy = false;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = window.innerWidth;
      const height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const cellH = Math.max(9, Math.min(20, settingsRef.current.cellSize));
      const cellW = Math.max(6, Math.round(cellH * 0.62));
      const cols = Math.ceil(width / cellW);
      const rows = Math.ceil(height / cellH);
      gridDimsRef.current = { cols, rows };

      const sceneId = settingsRef.current.sceneId;
      if (sceneId === 'proc_interference' || sceneId === 'proc_tunnel') {
        currentGridRef.current = fallbackProceduralField(cols, rows, performance.now() * 0.001, sceneId);
        previousGridRef.current = new Float32Array(currentGridRef.current);
      } else {
        const url =
          sceneId === 'custom' && customImageUrl
            ? customImageUrl
            : BUILTIN_SCENES.find((s) => s.id === sceneId)?.imageUrl || BUILTIN_SCENES[0].imageUrl!;
        const cached = imageCacheRef.current.get(url);
        if (cached && cached.complete && cached.naturalWidth > 0) {
          const off = document.createElement('canvas');
          off.width = cols;
          off.height = rows;
          const octx = off.getContext('2d', { willReadFrequently: true });
          if (octx) {
            const canvasAspect = (cols * 0.62) / rows;
            const imgAspect = cached.naturalWidth / Math.max(1, cached.naturalHeight);
            let sx = 0;
            let sy = 0;
            let sw = cached.naturalWidth;
            let sh = cached.naturalHeight;
            if (imgAspect > canvasAspect) {
              sw = cached.naturalHeight * canvasAspect;
              sx = (cached.naturalWidth - sw) * 0.5;
            } else {
              sh = cached.naturalWidth / canvasAspect;
              sy = (cached.naturalHeight - sh) * 0.5;
            }
            octx.fillStyle = '#000000';
            octx.fillRect(0, 0, cols, rows);
            octx.drawImage(cached, sx, sy, sw, sh, 0, 0, cols, rows);
            const { data } = octx.getImageData(0, 0, cols, rows);
            const nextGrid = new Float32Array(cols * rows);
            for (let i = 0; i < cols * rows; i++) {
              const p = i * 4;
              nextGrid[i] = (0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]) / 255;
            }
            currentGridRef.current = nextGrid;
            previousGridRef.current = new Float32Array(nextGrid);
          }
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const p = pointerRef.current;
      p.x = e.clientX;
      p.y = e.clientY;
      p.active = true;
    };

    const onPointerLeave = () => {
      pointerRef.current.active = false;
    };

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave);

    const render = (now: number) => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      const s = settingsRef.current;
      const cellH = Math.max(9, Math.min(20, s.cellSize));
      const cellW = Math.max(6, Math.round(cellH * 0.62));
      const { cols, rows } = gridDimsRef.current;

      const ptr = pointerRef.current;
      ptr.glowStrength += ((ptr.active ? 1 : 0) - ptr.glowStrength) * 0.16;

      const t = now * (prefersReduced ? 0.00025 : 0.001);
      const isProcedural = s.sceneId === 'proc_interference' || s.sceneId === 'proc_tunnel';

      if (isProcedural && cols > 0 && rows > 0) {
        if (pyEngine.getStatus() === 'ready' && !pyProcBusy && now - lastProcPyFetch > 90 && cols * rows <= 15000) {
          pyProcBusy = true;
          lastProcPyFetch = now;
          pyEngine
            .computeProceduralField(cols, rows, t, s.sceneId)
            .then((g) => {
              pyProcGrid = g;
              pyProcBusy = false;
            })
            .catch(() => {
              pyProcBusy = false;
            });
        }
        if (pyProcGrid && pyProcGrid.length === cols * rows) {
          currentGridRef.current = pyProcGrid;
        } else {
          currentGridRef.current = fallbackProceduralField(cols, rows, t, s.sceneId);
        }
      }

      const gState = glitchStateRef.current;
      let glitchProgress = 0;
      let glitchEnvelope = 0;
      if (gState.active) {
        glitchProgress = (now - gState.startTime) / gState.duration;
        if (glitchProgress >= 1) {
          gState.active = false;
          glitchProgress = 0;
          glitchEnvelope = 0;
        } else {
          glitchEnvelope = Math.sin(glitchProgress * Math.PI);
        }
      }

      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, width, height);

      const grid = currentGridRef.current;
      const prevGrid = previousGridRef.current;
      const lut = lutRef.current;
      if (grid.length !== cols * rows || cols === 0 || rows === 0) {
        rafId = requestAnimationFrame(render);
        return;
      }

      ctx.font = `500 ${cellH}px "IBM Plex Mono", monospace`;
      ctx.textBaseline = 'top';

      const radius = s.mouseRadius;
      const radiusSq = radius * radius;
      const opacityScale = s.backdropOpacity;
      const hoverGain = s.mouseMode === 'subtle' ? 0.55 : 1.0;
      const captureLines: string[] = [];

      for (let r = 0; r < rows; r++) {
        const py = r * cellH;
        const rowOffset = r * cols;

        let tearShift = 0;
        let rowCorrupt = 0;
        let rowInvert = false;

        if (gState.active && !prefersReduced) {
          const prof = gState.profileCache[r];
          if (prof) {
            const phaseWave = Math.sin(glitchProgress * Math.PI);
            tearShift = Math.round(prof[0] * phaseWave);
            rowCorrupt = prof[1] * phaseWave;
            rowInvert = prof[2] === 1 && glitchProgress > 0.2 && glitchProgress < 0.78;
          }
        }

        let lineStr = '';

        for (let c = 0; c < cols; c++) {
          const px = c * cellW;
          const srcCol = gState.active ? (c + tearShift + cols * 4) % cols : c;
          let baseLum = grid[rowOffset + srcCol];

          if (gState.active && glitchProgress < 0.55 && prevGrid.length === grid.length) {
            const bandGate = ((r * 7 + gState.seed) % 10) / 10;
            if (glitchProgress < bandGate * 0.55) {
              baseLum = prevGrid[rowOffset + srcCol];
            }
          }

          // Strict picture mask: empty dark background pixels stay pure black & non-reactive
          if (baseLum < PICTURE_MASK_THRESHOLD) {
            lineStr += ' ';
            continue;
          }

          // Subtle ambient character life strictly on picture pixels
          const shimmer = prefersReduced
            ? 0
            : Math.sin(c * 0.19 + r * 0.13 + t * 1.15) * 0.035;
          const shapedLum = Math.max(PICTURE_MASK_THRESHOLD, Math.min(1, baseLum + shimmer));

          const lutIdx = Math.min(255, Math.max(0, Math.floor(shapedLum * 255)));
          let ch = lut[lutIdx] || ' ';

          // Glitch glyph burst occurs strictly during scene/page transitions on picture pixels
          if (rowCorrupt > 0.02) {
            const hash = Math.sin(c * 91.3 + r * 37.7 + now * 0.06) * 10000;
            const rand = hash - Math.floor(hash);
            if (rand < rowCorrupt * 0.5) {
              const gIdx = Math.floor(((rand * 997) % 1) * GLITCH_GLYPHS.length);
              ch = GLITCH_GLYPHS[Math.abs(gIdx) % GLITCH_GLYPHS.length];
            }
          }

          lineStr += ch;
          if (ch === ' ') continue;

          // Picture-only cursor reactivity: smooth color change from grey -> pure white and nothing else
          let whiteMix = 0;
          if (ptr.glowStrength > 0.01) {
            const dx = px + cellW * 0.5 - ptr.x;
            const dy = py + cellH * 0.5 - ptr.y;
            const distSq = dx * dx + dy * dy;
            if (distSq < radiusSq) {
              const dist = Math.sqrt(distSq);
              const tFall = 1 - dist / radius;
              whiteMix = tFall * tFall * (3 - 2 * tFall) * ptr.glowStrength * hoverGain;
            }
          }

          if (rowInvert) {
            ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(1, 0.95 * opacityScale).toFixed(3)})`;
          } else {
            // Base picture pixels are cool silver-grey (112..156); hovered picture pixels become pure white (255)
            const baseGrey = Math.round(104 + shapedLum * 54);
            const channel = Math.round(baseGrey + (255 - baseGrey) * whiteMix);
            const baseAlpha = (0.24 + shapedLum * 0.54) * opacityScale;
            const finalAlpha = Math.min(1, baseAlpha + (1 - baseAlpha) * whiteMix);
            ctx.fillStyle = `rgba(${channel}, ${channel}, ${channel}, ${finalAlpha.toFixed(3)})`;
          }

          ctx.fillText(ch, px, py);
        }

        if (r % 2 === 0 || rows <= 65) {
          captureLines.push(lineStr);
        }
      }

      if (gState.active && !prefersReduced && glitchEnvelope > 0.55) {
        const sliceY = (gState.seed * 73 + Math.floor(now * 0.4)) % Math.max(1, height - 24);
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.07 * s.glitchIntensity * glitchEnvelope).toFixed(3)})`;
        ctx.fillRect(0, sliceY, width, 1.5);
      }

      latestTextFrameRef.current = captureLines.join('\n');
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
    };
  }, [settings.cellSize, customImageUrl]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none select-none"
    />
  );
}
