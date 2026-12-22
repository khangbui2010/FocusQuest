/**
 * DynamicSkyBackdrop orchestrator (P8.21).
 *
 * Strictly maps Graphics Settings `sky` level to rendering backend:
 *  - `off`    -> renders NOTHING (0 canvases, 0 rAF; parent CSS gradient stays visible).
 *  - `simple` -> Canvas 2D fallback (`SkyFallbackCanvas`); if 2D fails -> CSS fallback.
 *  - `full`   -> WebGL2 shader (`ShaderOverlay`); if WebGL2 fails -> Canvas 2D -> CSS fallback.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SkyState } from '../../../core/visuals/dayNightCycle.ts';
import {
  SKY_RENDER_TUNING,
  SkySceneMood,
  getSkyUniformQuantizedKey,
  resolveSkyRenderUniforms,
} from '../../../core/visuals/skyRenderModel.ts';
import {
  SKY_FRAGMENT_SHADER,
  SKY_UNIFORM_NAMES,
  SKY_VERTEX_SHADER,
} from '../../../core/graphics/shader/skyShaderSource.ts';
import { CompiledWebGL2Program } from '../../../core/graphics/shader/webglContext.ts';
import { SkyBackendKind } from '../../../core/graphics/shader/skyPerformanceMonitor.ts';
import { SkyEffectLevel } from '../../../core/graphics/graphicsSettings.ts';
import { ShaderOverlay } from './ShaderOverlay.tsx';
import { SkyFallbackCanvas } from './SkyFallbackCanvas.tsx';

export interface DynamicSkyBackdropProps {
  readonly skyLevel: SkyEffectLevel;
  readonly skyState: SkyState;
  readonly sceneMood: SkySceneMood;
  readonly reducedMotion?: boolean;
  readonly isActive?: boolean;
  readonly daySeed?: number;
  readonly className?: string;
  /** Reports active backend (`webgl2` | `canvas2d` | `css`) for diagnostics. */
  readonly onBackendChange?: (backend: SkyBackendKind) => void;
  /** Reports rendered frame CPU time (ms) and timestamp (ms) for independent sky auto-quality. */
  readonly onFrameRendered?: (durationMs: number, atMs: number) => void;
  readonly onContextLost?: () => void;
}

function setUniform1f(
  gl: WebGL2RenderingContext,
  locs: ReadonlyMap<string, WebGLUniformLocation | null>,
  name: string,
  val: number
): void {
  const loc = locs.get(name);
  if (loc) gl.uniform1f(loc, val);
}

function setUniform2f(
  gl: WebGL2RenderingContext,
  locs: ReadonlyMap<string, WebGLUniformLocation | null>,
  name: string,
  x: number,
  y: number
): void {
  const loc = locs.get(name);
  if (loc) gl.uniform2f(loc, x, y);
}

function setUniform3f(
  gl: WebGL2RenderingContext,
  locs: ReadonlyMap<string, WebGLUniformLocation | null>,
  name: string,
  x: number,
  y: number,
  z: number
): void {
  const loc = locs.get(name);
  if (loc) gl.uniform3f(loc, x, y, z);
}

export const DynamicSkyBackdrop: React.FC<DynamicSkyBackdropProps> = ({
  skyLevel,
  skyState,
  sceneMood,
  reducedMotion = false,
  isActive = true,
  daySeed = 0,
  className = 'absolute inset-0 w-full h-full pointer-events-none z-[1]',
  onBackendChange,
  onFrameRendered,
  onContextLost,
}) => {
  const [webglFailed, setWebglFailed] = useState<boolean>(false);
  const [canvas2dFailed, setCanvas2dFailed] = useState<boolean>(false);

  // Reset fallback latches when user changes sky quality tier back up
  useEffect(() => {
    if (skyLevel === 'full') {
      setWebglFailed(false);
      setCanvas2dFailed(false);
    } else if (skyLevel === 'simple') {
      setCanvas2dFailed(false);
    }
  }, [skyLevel]);

  const activeBackend: SkyBackendKind =
    skyLevel === 'off'
      ? 'css'
      : skyLevel === 'full' && !webglFailed
      ? 'webgl2'
      : !canvas2dFailed
      ? 'canvas2d'
      : 'css';

  useEffect(() => {
    onBackendChange?.(activeBackend);
  }, [activeBackend, onBackendChange]);

  const uniforms = useMemo(
    () =>
      resolveSkyRenderUniforms(skyState, 0, {
        sceneMood,
        daySeed,
      }),
    [skyState, sceneMood, daySeed]
  );

  const staticDrawKey = useMemo(() => getSkyUniformQuantizedKey(uniforms), [uniforms]);
  const uniformsRef = useRef(uniforms);
  uniformsRef.current = uniforms;

  const handleDrawWebGL = useCallback(
    (
      gl: WebGL2RenderingContext,
      compiled: CompiledWebGL2Program,
      width: number,
      height: number,
      timeSeconds: number
    ) => {
      const u = uniformsRef.current;
      const locs = compiled.uniformLocations;
      const cloudDrift = (timeSeconds / SKY_RENDER_TUNING.CLOUD_CYCLE_SECONDS) % 1000;

      setUniform2f(gl, locs, 'uResolution', width, height);
      setUniform3f(gl, locs, 'uTopColor', u.topColor[0], u.topColor[1], u.topColor[2]);
      setUniform3f(gl, locs, 'uBottomColor', u.bottomColor[0], u.bottomColor[1], u.bottomColor[2]);
      setUniform1f(gl, locs, 'uDarknessNorm', u.darknessNorm);
      setUniform1f(gl, locs, 'uHorizonY', u.horizonY);
      setUniform1f(gl, locs, 'uTimeSeconds', timeSeconds);

      setUniform2f(gl, locs, 'uSunPos', u.sun.x, u.sun.y);
      setUniform1f(gl, locs, 'uSunOpacity', u.sun.opacity);
      setUniform1f(gl, locs, 'uSunWarmth', u.sun.horizonWarmth);

      setUniform2f(gl, locs, 'uMoonPos', u.moon.x, u.moon.y);
      setUniform1f(gl, locs, 'uMoonOpacity', u.moon.opacity);

      setUniform1f(gl, locs, 'uStarIntensity', u.starIntensity);
      setUniform1f(gl, locs, 'uCloudDensity', u.cloudDensity);
      setUniform1f(gl, locs, 'uCloudDrift', cloudDrift);
      setUniform1f(gl, locs, 'uCloudBrightness', u.cloudBrightness);
      setUniform3f(gl, locs, 'uCloudColor', u.cloudColor[0], u.cloudColor[1], u.cloudColor[2]);

      setUniform1f(gl, locs, 'uDesaturate', u.desaturate);
      setUniform3f(gl, locs, 'uMoodTint', u.moodTint[0], u.moodTint[1], u.moodTint[2]);
      setUniform1f(gl, locs, 'uMoodTintStrength', u.moodTintStrength);
      setUniform1f(gl, locs, 'uQuantizeLevels', u.quantizeLevels);
      setUniform1f(gl, locs, 'uDaySeed', u.daySeed);
    },
    []
  );

  const handleWebGLFallback = useCallback(() => {
    setWebglFailed(true);
  }, []);

  const handleCanvas2dError = useCallback(() => {
    setCanvas2dFailed(true);
  }, []);

  if (skyLevel === 'off' || activeBackend === 'css') {
    return null;
  }

  if (activeBackend === 'webgl2') {
    return (
      <ShaderOverlay
        testId="focus-scene-sky-canvas"
        backendAttr="webgl2"
        className={className}
        vertexShader={SKY_VERTEX_SHADER}
        fragmentShader={SKY_FRAGMENT_SHADER}
        uniformNames={SKY_UNIFORM_NAMES}
        onDraw={handleDrawWebGL}
        isActive={isActive}
        reducedMotion={reducedMotion}
        staticDrawKey={staticDrawKey}
        maxFps={SKY_RENDER_TUNING.MAX_FPS}
        pixelDivisor={SKY_RENDER_TUNING.PIXEL_ART_DIVISOR}
        maxPixels={SKY_RENDER_TUNING.MAX_INTERNAL_PIXELS}
        onFallback={handleWebGLFallback}
        onContextLost={onContextLost}
        onFrameRendered={onFrameRendered}
      />
    );
  }

  return (
    <SkyFallbackCanvas
      testId="focus-scene-sky-canvas"
      className={className}
      uniforms={uniforms}
      isActive={isActive}
      reducedMotion={reducedMotion}
      onError={handleCanvas2dError}
      onFrameRendered={onFrameRendered}
    />
  );
};
