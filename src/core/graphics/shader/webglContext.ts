/**
 * Safe WebGL2 context & shader program utilities for Focus Quest (P8.21).
 *
 * Reusable foundation for P8.21 dynamic sky and future P8.22 map atmospheric shaders.
 * HARD GUARANTEES:
 *  - Never throws on missing WebGL2, driver errors, compile errors, or link errors.
 *  - Never reads or exposes GPU renderer/vendor strings (anti-fingerprinting).
 *  - Uses `alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power', preserveDrawingBuffer: false`.
 */

export type WebGL2FailureReason =
  | 'no_canvas'
  | 'webgl2_unavailable'
  | 'context_lost'
  | 'shader_compile_failed'
  | 'program_link_failed'
  | 'program_create_failed';

export type WebGL2Result<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly reason: WebGL2FailureReason; readonly detail?: string };

export const WEBGL2_CONTEXT_ATTRIBUTES: WebGLContextAttributes = Object.freeze({
  alpha: true,
  premultipliedAlpha: true,
  antialias: false,
  depth: false,
  stencil: false,
  powerPreference: 'low-power',
  preserveDrawingBuffer: false,
});

/**
 * Safely checks whether WebGL2 appears supported in the current runtime environment.
 * Never exposes GPU renderer/vendor identifiers and never throws.
 */
export function isWebGL2Supported(): boolean {
  try {
    if (typeof document === 'undefined' || typeof WebGL2RenderingContext === 'undefined') {
      return false;
    }
    const canvas = document.createElement('canvas');
    if (!canvas || typeof canvas.getContext !== 'function') {
      return false;
    }
    const gl = canvas.getContext('webgl2', WEBGL2_CONTEXT_ATTRIBUTES);
    if (!gl) return false;
    // Release probe context promptly so browser doesn't accumulate live contexts
    const loseExt = gl.getExtension?.('WEBGL_lose_context') as { loseContext?: () => void } | null;
    loseExt?.loseContext?.();
    return true;
  } catch {
    return false;
  }
}

/**
 * Safely acquires a WebGL2RenderingContext from the supplied canvas element.
 * Never throws; returns structured failure reason when unavailable.
 */
export function createSafeWebGL2Context(
  canvas: Pick<HTMLCanvasElement, 'getContext'> | null | undefined,
  attributes: WebGLContextAttributes = WEBGL2_CONTEXT_ATTRIBUTES
): WebGL2Result<WebGL2RenderingContext> {
  if (!canvas || typeof canvas.getContext !== 'function') {
    return { ok: false, reason: 'no_canvas' };
  }
  try {
    const gl = canvas.getContext('webgl2', attributes) as WebGL2RenderingContext | null;
    if (!gl) {
      return { ok: false, reason: 'webgl2_unavailable' };
    }
    if (typeof gl.isContextLost === 'function' && gl.isContextLost()) {
      return { ok: false, reason: 'context_lost' };
    }
    return { ok: true, value: gl };
  } catch {
    return { ok: false, reason: 'webgl2_unavailable' };
  }
}

/**
 * Safely compiles a single vertex or fragment shader.
 * Deletes the shader object on failure and never throws.
 */
export function compileSafeShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string
): WebGL2Result<WebGLShader> {
  try {
    if (typeof gl.isContextLost === 'function' && gl.isContextLost()) {
      return { ok: false, reason: 'context_lost' };
    }
    const shader = gl.createShader(type);
    if (!shader) {
      return { ok: false, reason: 'shader_compile_failed', detail: 'createShader returned null' };
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    const compiled = Boolean(gl.getShaderParameter(shader, gl.COMPILE_STATUS));
    if (!compiled) {
      const log = gl.getShaderInfoLog(shader) ?? 'compile error';
      gl.deleteShader(shader);
      return { ok: false, reason: 'shader_compile_failed', detail: String(log).slice(0, 200) };
    }
    return { ok: true, value: shader };
  } catch {
    return { ok: false, reason: 'shader_compile_failed' };
  }
}

export interface CompiledWebGL2Program {
  readonly program: WebGLProgram;
  readonly uniformLocations: ReadonlyMap<string, WebGLUniformLocation | null>;
  readonly dispose: () => void;
}

/**
 * Safely compiles & links a vertex + fragment shader pair, looks up uniform locations,
 * and returns a disposal handle. Never throws.
 */
export function createSafeShaderProgram(
  gl: WebGL2RenderingContext,
  vertexSource: string,
  fragmentSource: string,
  uniformNames: readonly string[] = []
): WebGL2Result<CompiledWebGL2Program> {
  let vs: WebGLShader | null = null;
  let fs: WebGLShader | null = null;
  let program: WebGLProgram | null = null;
  try {
    const vsRes = compileSafeShader(gl, gl.VERTEX_SHADER, vertexSource);
    if (!vsRes.ok) return vsRes;
    vs = vsRes.value;

    const fsRes = compileSafeShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
    if (!fsRes.ok) {
      gl.deleteShader(vs);
      return fsRes;
    }
    fs = fsRes.value;

    program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return { ok: false, reason: 'program_create_failed' };
    }

    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);

    const linked = Boolean(gl.getProgramParameter(program, gl.LINK_STATUS));
    if (!linked) {
      const log = gl.getProgramInfoLog(program) ?? 'link error';
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return { ok: false, reason: 'program_link_failed', detail: String(log).slice(0, 200) };
    }

    // Shaders can be safely detached & deleted after successful link
    gl.detachShader(program, vs);
    gl.detachShader(program, fs);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    vs = null;
    fs = null;

    const uniformLocations = new Map<string, WebGLUniformLocation | null>();
    for (const name of uniformNames) {
      uniformLocations.set(name, gl.getUniformLocation(program, name));
    }

    const activeProgram = program;
    return {
      ok: true,
      value: {
        program: activeProgram,
        uniformLocations,
        dispose: () => {
          try {
            gl.deleteProgram(activeProgram);
          } catch {
            // ignore errors during context loss teardown
          }
        },
      },
    };
  } catch {
    try {
      if (program) gl.deleteProgram(program);
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
    } catch {
      // ignore
    }
    return { ok: false, reason: 'program_link_failed' };
  }
}

/**
 * Binds `webglcontextlost` and `webglcontextrestored` handlers safely and returns an unbind function.
 */
export function bindWebGLContextLossHandlers(
  canvas: Pick<HTMLCanvasElement, 'addEventListener' | 'removeEventListener'>,
  handlers: {
    readonly onContextLost: () => void;
    readonly onContextRestored?: () => void;
  }
): () => void {
  const handleLost = (event: Event) => {
    event.preventDefault();
    handlers.onContextLost();
  };
  const handleRestored = () => {
    handlers.onContextRestored?.();
  };
  canvas.addEventListener('webglcontextlost', handleLost, false);
  canvas.addEventListener('webglcontextrestored', handleRestored, false);
  return () => {
    canvas.removeEventListener('webglcontextlost', handleLost, false);
    canvas.removeEventListener('webglcontextrestored', handleRestored, false);
  };
}
