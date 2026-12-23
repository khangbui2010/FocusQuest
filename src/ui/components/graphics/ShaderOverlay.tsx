/**
 * Reusable WebGL2 ShaderOverlay component (P8.21 — reusable foundation for P8.22).
 *
 * Manages:
 *  - Safe WebGL2 context acquisition & static shader compile/link (never throws)
 *  - ResizeObserver with DPR cap <= 2 and internal pixel cap (~400k pixels)
 *  - Single rate-limited requestAnimationFrame loop (default max 30 FPS)
 *  - Static single-frame rendering when `reducedMotion` is true
 *  - Immediate rAF stop when `!isActive`, `document.hidden`, context lost, or unmounted
 *  - Graceful fallback callback on WebGL2 unavailability or compile/link failure
 */

import React, { useEffect, useRef } from 'react';
import {
  CompiledWebGL2Program,
  WEBGL2_CONTEXT_ATTRIBUTES,
  WebGL2FailureReason,
  bindWebGLContextLossHandlers,
  createSafeShaderProgram,
  createSafeWebGL2Context,
} from '../../../core/graphics/shader/webglContext.ts';
import {
  SKY_RENDER_TUNING,
  computeSkyBufferSize,
} from '../../../core/visuals/skyRenderModel.ts';

export interface ShaderOverlayProps {
  readonly vertexShader: string;
  readonly fragmentShader: string;
  readonly uniformNames: readonly string[];
  /** Invoked per rendered frame with active GL context, compiled program, buffer size, elapsed seconds & CSS size. */
  readonly onDraw: (
    gl: WebGL2RenderingContext,
    program: CompiledWebGL2Program,
    width: number,
    height: number,
    timeSeconds: number,
    cssWidth?: number,
    cssHeight?: number
  ) => void;
  /** When true, `onDraw` performs its own viewport/scissor/drawArrays calls (single-context multi-cell). */
  readonly manualDraw?: boolean;
  /** False stops the rAF loop immediately (e.g. when owning tab is inactive). */
  readonly isActive?: boolean;
  /** When true, draws a single static frame and pauses rAF until `staticDrawKey` changes. */
  readonly reducedMotion?: boolean;
  /** Quantized signature used in reducedMotion mode to trigger static refreshes sparingly. */
  readonly staticDrawKey?: string;
  /** Minimum ms between static refreshes in reducedMotion mode (default 4000 ms). */
  readonly reducedMotionMinIntervalMs?: number;
  /** Max animation FPS (default 30 FPS for sky). */
  readonly maxFps?: number;
  /** Low-res downscale divisor relative to CSS px for pixel-art shaders (default 3). */
  readonly pixelDivisor?: number;
  /** Hard internal buffer pixel cap (default 400,000 px). */
  readonly maxPixels?: number;
  readonly className?: string;
  readonly style?: React.CSSProperties;
  readonly testId?: string;
  readonly backendAttr?: string;
  /** Optional diagnostic attribute emitted only for multi-cell work grids (> 1). */
  readonly cellCountAttr?: number;
  readonly onReady?: () => void;
  readonly onFallback?: (reason: WebGL2FailureReason) => void;
  readonly onContextLost?: () => void;
  readonly onFrameRendered?: (durationMs: number, atMs: number) => void;
}

function nowPerfMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : 0;
}

let sharedSkyClockOriginMs: number | null = null;

/**
 * Module-persistent monotonic clock (seconds) so drifting clouds never jump
 * when ShaderOverlay or SkyFallbackCanvas re-runs effects or toggles visibility.
 */
export function getSharedSkyTimeSeconds(): number {
  const now = nowPerfMs();
  if (sharedSkyClockOriginMs === null) {
    sharedSkyClockOriginMs = now;
  }
  return Math.max(0, (now - sharedSkyClockOriginMs) / 1000);
}

/** Milliseconds to wait for `webglcontextrestored` before latching fallback. */
export const WEBGL_CONTEXT_RESTORE_GRACE_MS = 2000;

export const ShaderOverlay: React.FC<ShaderOverlayProps> = ({
  vertexShader,
  fragmentShader,
  uniformNames,
  onDraw,
  manualDraw = false,
  isActive = true,
  reducedMotion = false,
  staticDrawKey = '',
  reducedMotionMinIntervalMs = 4000,
  maxFps = SKY_RENDER_TUNING.MAX_FPS,
  pixelDivisor = SKY_RENDER_TUNING.PIXEL_ART_DIVISOR,
  maxPixels = SKY_RENDER_TUNING.MAX_INTERNAL_PIXELS,
  className = 'absolute inset-0 w-full h-full pointer-events-none',
  style,
  testId = 'shader-overlay-canvas',
  backendAttr = 'webgl2',
  cellCountAttr,
  onReady,
  onFallback,
  onContextLost,
  onFrameRendered,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onDrawRef = useRef(onDraw);
  const manualDrawRef = useRef(manualDraw);
  const onReadyRef = useRef(onReady);
  const onFallbackRef = useRef(onFallback);
  const onContextLostRef = useRef(onContextLost);
  const onFrameRenderedRef = useRef(onFrameRendered);
  const staticKeyRef = useRef(staticDrawKey);
  const lastStaticDrawAtRef = useRef<number>(0);
  const lastStaticKeyRef = useRef<string | null>(null);
  const drawSingleFrameRef = useRef<(() => void) | null>(null);

  onDrawRef.current = onDraw;
  manualDrawRef.current = manualDraw;
  onReadyRef.current = onReady;
  onFallbackRef.current = onFallback;
  onContextLostRef.current = onContextLost;
  onFrameRenderedRef.current = onFrameRendered;
  staticKeyRef.current = staticDrawKey;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === 'undefined') return;

    const glRes = createSafeWebGL2Context(canvas, WEBGL2_CONTEXT_ATTRIBUTES);
    if (!glRes.ok) {
      onFallbackRef.current?.(glRes.reason);
      return;
    }
    const gl = glRes.value;

    const progRes = createSafeShaderProgram(gl, vertexShader, fragmentShader, uniformNames);
    if (!progRes.ok) {
      onFallbackRef.current?.(progRes.reason);
      return;
    }
    let activeProgram: CompiledWebGL2Program | null = progRes.value;
    let vao: WebGLVertexArrayObject | null = null;
    try {
      vao = gl.createVertexArray?.() ?? null;
    } catch {
      vao = null;
    }

    let disposed = false;
    let contextLost = false;
    let rafId: number | null = null;
    let contextLostTimerId: ReturnType<typeof setTimeout> | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let cssWidth = 360;
    let cssHeight = 180;
    let lastFrameMs = 0;
    const frameIntervalMs = 1000 / Math.max(1, Math.min(60, maxFps));

    const updateSize = () => {
      if (disposed || !canvas) return;
      const rect = canvas.getBoundingClientRect?.();
      const nextW = rect && rect.width > 0 ? rect.width : canvas.clientWidth || cssWidth;
      const nextH = rect && rect.height > 0 ? rect.height : canvas.clientHeight || cssHeight;
      cssWidth = nextW;
      cssHeight = nextH;
      const dpr = typeof window.devicePixelRatio === 'number' ? window.devicePixelRatio : 1;
      const sized = computeSkyBufferSize(cssWidth, cssHeight, dpr, {
        divisor: pixelDivisor,
        maxPixels,
      });
      if (canvas.width !== sized.width || canvas.height !== sized.height) {
        canvas.width = sized.width;
        canvas.height = sized.height;
      }
    };

    const drawOneFrame = () => {
      if (disposed || contextLost || !activeProgram) return;
      const t0 = nowPerfMs();
      try {
        if (typeof gl.isContextLost === 'function' && gl.isContextLost()) {
          contextLost = true;
          onContextLostRef.current?.();
          onFallbackRef.current?.('context_lost');
          return;
        }
        updateSize();
        const w = canvas.width || 120;
        const h = canvas.height || 60;
        if (!manualDrawRef.current) {
          gl.viewport(0, 0, w, h);
        }
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(activeProgram.program);
        if (vao) {
          gl.bindVertexArray(vao);
        }
        const elapsedSec = getSharedSkyTimeSeconds();
        onDrawRef.current(gl, activeProgram, w, h, elapsedSec, cssWidth, cssHeight);
        if (!manualDrawRef.current) {
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
        const t1 = nowPerfMs();
        onFrameRenderedRef.current?.(Math.max(0, t1 - t0), t1);
      } catch {
        onFallbackRef.current?.('context_lost');
      }
    };

    drawSingleFrameRef.current = drawOneFrame;

    const stopLoop = () => {
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
      }
      rafId = null;
    };

    const shouldRunContinuous = (): boolean => {
      if (disposed || contextLost || !isActive || reducedMotion) return false;
      if (typeof document !== 'undefined' && document.hidden) return false;
      return true;
    };

    const tick = (frameTimeMs: number) => {
      rafId = null;
      if (!shouldRunContinuous()) return;
      if (lastFrameMs === 0 || frameTimeMs - lastFrameMs >= frameIntervalMs) {
        lastFrameMs = frameTimeMs;
        drawOneFrame();
      }
      if (shouldRunContinuous() && typeof requestAnimationFrame === 'function') {
        rafId = requestAnimationFrame(tick);
      }
    };

    const handleVisibility = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        stopLoop();
      } else if (shouldRunContinuous() && rafId === null && typeof requestAnimationFrame === 'function') {
        lastFrameMs = 0;
        rafId = requestAnimationFrame(tick);
      } else if (!reducedMotion && isActive && !contextLost) {
        drawOneFrame();
      }
    };

    const clearContextLostTimer = () => {
      if (contextLostTimerId !== null) {
        clearTimeout(contextLostTimerId);
        contextLostTimerId = null;
      }
    };

    const unbindContext = bindWebGLContextLossHandlers(canvas, {
      onContextLost: () => {
        contextLost = true;
        stopLoop();
        onContextLostRef.current?.();
        clearContextLostTimer();
        // Give the browser a brief window to restore the context before latching fallback
        contextLostTimerId = setTimeout(() => {
          contextLostTimerId = null;
          if (!disposed && contextLost) {
            onFallbackRef.current?.('context_lost');
          }
        }, WEBGL_CONTEXT_RESTORE_GRACE_MS);
      },
      onContextRestored: () => {
        clearContextLostTimer();
        if (disposed) return;
        const rebuilt = createSafeShaderProgram(gl, vertexShader, fragmentShader, uniformNames);
        if (!rebuilt.ok) {
          onFallbackRef.current?.(rebuilt.reason);
          return;
        }
        activeProgram?.dispose();
        activeProgram = rebuilt.value;
        try {
          vao = gl.createVertexArray?.() ?? null;
        } catch {
          vao = null;
        }
        contextLost = false;
        drawOneFrame();
        if (shouldRunContinuous() && rafId === null && typeof requestAnimationFrame === 'function') {
          lastFrameMs = 0;
          rafId = requestAnimationFrame(tick);
        }
      },
    });

    if (typeof ResizeObserver !== 'undefined') {
      try {
        resizeObserver = new ResizeObserver(() => {
          updateSize();
          if (!shouldRunContinuous() && isActive && !contextLost) {
            drawOneFrame();
          }
        });
        resizeObserver.observe(canvas);
      } catch {
        resizeObserver = null;
      }
    }

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    onReadyRef.current?.();

    // Always render initial frame cleanly when active (static single frame for reducedMotion)
    if (isActive && !contextLost) {
      updateSize();
      drawOneFrame();
      lastStaticDrawAtRef.current = nowPerfMs();
      lastStaticKeyRef.current = staticKeyRef.current;
    }

    if (shouldRunContinuous() && typeof requestAnimationFrame === 'function') {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      drawSingleFrameRef.current = null;
      stopLoop();
      clearContextLostTimer();
      unbindContext();
      resizeObserver?.disconnect();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
      try {
        if (vao) gl.deleteVertexArray?.(vao);
      } catch {
        // ignore teardown errors
      }
      activeProgram?.dispose();
      activeProgram = null;
      // Promptly release WebGL context so repeated toggles never hit Chromium's context limit
      try {
        const alreadyLost = typeof gl.isContextLost === 'function' && gl.isContextLost();
        if (!alreadyLost) {
          const loseExt = gl.getExtension?.('WEBGL_lose_context') as
            | { loseContext?: () => void }
            | null;
          loseExt?.loseContext?.();
        }
      } catch {
        // ignore teardown errors
      }
    };
  }, [vertexShader, fragmentShader, uniformNames, isActive, reducedMotion, maxFps, pixelDivisor, maxPixels]);

  // In reducedMotion mode, refresh static frame sparingly with trailing catch-up
  useEffect(() => {
    if (!reducedMotion || !isActive) return;
    if (lastStaticKeyRef.current === staticDrawKey) return;
    const now = nowPerfMs();
    const elapsed = now - lastStaticDrawAtRef.current;
    if (elapsed >= reducedMotionMinIntervalMs) {
      lastStaticKeyRef.current = staticDrawKey;
      lastStaticDrawAtRef.current = now;
      drawSingleFrameRef.current?.();
      return;
    }
    const remaining = Math.max(0, reducedMotionMinIntervalMs - elapsed);
    const catchUpTimer = setTimeout(() => {
      if (lastStaticKeyRef.current === staticKeyRef.current) return;
      lastStaticKeyRef.current = staticKeyRef.current;
      lastStaticDrawAtRef.current = nowPerfMs();
      drawSingleFrameRef.current?.();
    }, remaining);
    return () => {
      clearTimeout(catchUpTimer);
    };
  }, [reducedMotion, isActive, staticDrawKey, reducedMotionMinIntervalMs]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid={testId}
      data-sky-backend={backendAttr}
      data-sky-cells={cellCountAttr && cellCountAttr > 1 ? cellCountAttr : undefined}
      className={className}
      style={{
        imageRendering: 'pixelated',
        ...style,
      }}
    />
  );
};
