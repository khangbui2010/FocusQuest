/**
 * Static GLSL ES 3.00 shaders for the Focus Quest dynamic sky (P8.21).
 *
 * Security & MV3 CSP constraints:
 *  - Pure static string constants only (zero eval, zero Function, zero dynamic GLSL concatenation).
 *  - Zero `#extension` directives beyond WebGL2 core.
 *  - Zero network textures: stars, clouds, sun, and cratered moon are all procedural.
 *  - Pixel-art friendly: crisp disks, 4-octave max fbm clouds, light 4x4 Bayer dithering + color quantization.
 */

export const SKY_UNIFORM_NAMES = Object.freeze([
  'uResolution',
  'uTopColor',
  'uBottomColor',
  'uDarknessNorm',
  'uHorizonY',
  'uTimeSeconds',
  'uSunPos',
  'uSunOpacity',
  'uSunWarmth',
  'uMoonPos',
  'uMoonOpacity',
  'uStarIntensity',
  'uCloudDensity',
  'uCloudDrift',
  'uCloudBrightness',
  'uCloudColor',
  'uDesaturate',
  'uMoodTint',
  'uMoodTintStrength',
  'uQuantizeLevels',
  'uDaySeed',
] as const);

export const SKY_VERTEX_SHADER = `#version 300 es
precision highp float;

const vec2 QUAD_VERTS[3] = vec2[3](
  vec2(-1.0, -1.0),
  vec2(3.0, -1.0),
  vec2(-1.0, 3.0)
);

out vec2 vUv;

void main() {
  vec2 pos = QUAD_VERTS[gl_VertexID];
  vUv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

export const SKY_FRAGMENT_SHADER = `#version 300 es
precision mediump float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uResolution;
uniform vec3 uTopColor;
uniform vec3 uBottomColor;
uniform float uDarknessNorm;
uniform float uHorizonY;
uniform float uTimeSeconds;

uniform vec2 uSunPos;
uniform float uSunOpacity;
uniform float uSunWarmth;

uniform vec2 uMoonPos;
uniform float uMoonOpacity;

uniform float uStarIntensity;
uniform float uCloudDensity;
uniform float uCloudDrift;
uniform float uCloudBrightness;
uniform vec3 uCloudColor;

uniform float uDesaturate;
uniform vec3 uMoodTint;
uniform float uMoodTintStrength;
uniform float uQuantizeLevels;
uniform float uDaySeed;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

// Strict <= 4 octaves fBM for lightweight MV3 popup rendering
float fbm4(vec2 p) {
  float value = 0.0;
  float amp = 0.5;
  value += amp * valueNoise(p);
  p = p * 2.03 + vec2(17.1, 31.7);
  amp *= 0.5;
  value += amp * valueNoise(p);
  p = p * 2.01 + vec2(9.2, 13.8);
  amp *= 0.5;
  value += amp * valueNoise(p);
  p = p * 2.05 + vec2(4.7, 23.1);
  amp *= 0.5;
  value += amp * valueNoise(p);
  return value;
}

float bayer4x4(vec2 px) {
  int x = int(mod(px.x, 4.0));
  int y = int(mod(px.y, 4.0));
  int idx = y * 4 + x;
  if (idx == 0) return 0.0 / 16.0;
  if (idx == 1) return 8.0 / 16.0;
  if (idx == 2) return 2.0 / 16.0;
  if (idx == 3) return 10.0 / 16.0;
  if (idx == 4) return 12.0 / 16.0;
  if (idx == 5) return 4.0 / 16.0;
  if (idx == 6) return 14.0 / 16.0;
  if (idx == 7) return 6.0 / 16.0;
  if (idx == 8) return 3.0 / 16.0;
  if (idx == 9) return 11.0 / 16.0;
  if (idx == 10) return 1.0 / 16.0;
  if (idx == 11) return 9.0 / 16.0;
  if (idx == 12) return 15.0 / 16.0;
  if (idx == 13) return 7.0 / 16.0;
  if (idx == 14) return 13.0 / 16.0;
  return 5.0 / 16.0;
}

void main() {
  // Convert to top-down UV so uHorizonY and celestial positions match skyRenderModel
  vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
  float aspect = uResolution.x / max(uResolution.y, 1.0);

  // 1. Continuous sky gradient derived strictly from SKY_PHASE_SCHEDULE
  float gradT = clamp(uv.y / max(uHorizonY + 0.14, 0.25), 0.0, 1.0);
  // P8.21b: gently deepen overly bright daytime top gradients inside the shader
  // so clouds and the sun disk remain crisp without touching SKY_PHASE_SCHEDULE.
  float daylightFactor = clamp(1.0 - uDarknessNorm * 1.6, 0.0, 1.0);
  float topLuma = dot(uTopColor, vec3(0.299, 0.587, 0.114));
  float washAmount = smoothstep(0.62, 0.96, topLuma) * daylightFactor;
  vec3 crispTop = mix(uTopColor, uTopColor * vec3(0.68, 0.79, 0.94), washAmount * 0.62);
  vec3 color = mix(crispTop, uBottomColor, smoothstep(0.0, 1.0, gradT));

  // Soft horizon atmospheric glow when sun is low
  float horizonBand = exp(-abs(uv.y - uHorizonY) * 8.0);
  vec3 warmGlow = vec3(0.99, 0.62, 0.34);
  color = mix(color, warmGlow, horizonBand * uSunWarmth * uSunOpacity * 0.24);

  // 2. Procedural star grid with subtle twinkle (zero in daylight)
  if (uStarIntensity > 0.004 && uv.y < uHorizonY) {
    float horizonFade = smoothstep(uHorizonY, uHorizonY - 0.24, uv.y);
    vec2 starGrid = vec2(uv.x * 52.0 * aspect, uv.y * 52.0);
    vec2 cell = floor(starGrid);
    vec2 local = fract(starGrid) - 0.5;
    float seed = hash21(cell + vec2(uDaySeed * 0.13, uDaySeed * 0.29));
    if (seed > 0.90) {
      vec2 jitter = vec2(hash21(cell + 7.1), hash21(cell + 19.3)) * 0.44 - 0.22;
      float d = length(local - jitter);
      float starCore = step(d, seed > 0.965 ? 0.22 : 0.15);
      float twinkle = 0.68 + 0.32 * sin(uTimeSeconds * (1.2 + seed * 1.9) + seed * 62.83);
      float starBright = starCore * twinkle * horizonFade * uStarIntensity;
      vec3 starCol = mix(vec3(0.84, 0.91, 1.0), vec3(1.0, 0.96, 0.82), fract(seed * 37.0));
      color = mix(color, starCol, clamp(starBright, 0.0, 1.0));
    }
  }

  // 3. Moon (opposite 12h arc, rises right / sets left) with fixed craters
  if (uMoonOpacity > 0.004) {
    vec2 mp = (uv - uMoonPos) * vec2(aspect, 1.0);
    float md = length(mp);
    float mRadius = 0.068;
    float mGlow = exp(-md * 11.5) * 0.22 * uMoonOpacity;
    color += vec3(0.72, 0.82, 0.98) * mGlow;

    if (md <= mRadius) {
      vec3 moonCol = vec3(0.92, 0.94, 0.98);
      vec2 npos = mp / mRadius;
      // Fixed pixel-art craters (no moon phase)
      float c1 = step(length(npos - vec2(-0.28, -0.22)), 0.24);
      float c2 = step(length(npos - vec2(0.32, 0.18)), 0.20);
      float c3 = step(length(npos - vec2(-0.08, 0.36)), 0.14);
      float c4 = step(length(npos - vec2(0.18, -0.34)), 0.11);
      float crater = clamp(c1 + c2 + c3 + c4, 0.0, 1.0);
      moonCol = mix(moonCol, vec3(0.70, 0.75, 0.84), crater * 0.55);
      // Subtle lower-right shading for pixel volume
      float shade = smoothstep(0.1, 1.0, npos.x * 0.5 + npos.y * 0.65 + 0.1);
      moonCol *= (1.0 - shade * 0.12);
      color = mix(color, moonCol, uMoonOpacity);
    }
  }

  // 4. Sun (crisp golden pixel disk + tight daylight glow, stronger at dawn/dusk)
  if (uSunOpacity > 0.004) {
    vec2 sp = (uv - uSunPos) * vec2(aspect, 1.0);
    float sd = length(sp);
    float sRadius = 0.072;
    vec3 glowColor = mix(vec3(1.0, 0.95, 0.62), vec3(1.0, 0.72, 0.30), uSunWarmth);
    float glow = exp(-sd * 14.0) * (0.14 + uSunWarmth * 0.30) * uSunOpacity;
    color += glowColor * glow;

    if (sd <= sRadius * 1.16) {
      vec3 haloColor = mix(vec3(1.0, 0.98, 0.76), vec3(1.0, 0.88, 0.46), uSunWarmth);
      color = mix(color, haloColor, uSunOpacity * (0.20 + 0.22 * uSunWarmth));
    }
    if (sd <= sRadius) {
      // Bright saturated golden core so dawn sun pops sharply against orange sky
      vec3 coreColor = mix(vec3(1.0, 0.95, 0.48), vec3(1.0, 0.86, 0.30), uSunWarmth);
      float rimFactor = smoothstep(sRadius * 0.74, sRadius, sd);
      vec3 rimColor = mix(vec3(1.0, 0.88, 0.34), vec3(1.0, 0.96, 0.68), uSunWarmth);
      vec3 diskColor = mix(coreColor, rimColor, rimFactor * (0.35 + 0.45 * uSunWarmth));
      color = mix(color, diskColor, clamp(uSunOpacity * 1.08, 0.0, 1.0));
    }
  }

  // 5. Procedural pixel-art clouds (fbm <= 4 octaves, deterministic day seed, slow drift)
  if (uv.y < uHorizonY + 0.04) {
    float cloudMaskY = smoothstep(0.0, 0.16, uv.y) * smoothstep(uHorizonY + 0.04, uHorizonY - 0.14, uv.y);
    vec2 cloudUv = vec2(uv.x * aspect * 2.1 + uCloudDrift * 3.0 + uDaySeed * 3.7, uv.y * 4.4);
    // Subtle pixel-block quantization for Stardew-compatible silhouettes
    vec2 blockUv = floor(cloudUv * 12.0) / 12.0;
    float n = fbm4(blockUv);
    float threshold = mix(0.68, 0.42, clamp(uCloudDensity, 0.0, 1.0));
    float cloudShape = smoothstep(threshold, threshold + 0.14, n) * cloudMaskY;
    float cloudLit = 0.84 + 0.16 * (1.0 - smoothstep(0.1, 0.7, uv.y));
    vec3 cloudCol = uCloudColor * uCloudBrightness * cloudLit;
    float cloudAlpha = cloudShape * mix(0.72, 0.36, uDarknessNorm);
    color = mix(color, cloudCol, clamp(cloudAlpha, 0.0, 0.82));
  }

  // 6. Preserve paused / resting state palettes cleanly
  if (uDesaturate > 0.001) {
    float luma = dot(color, vec3(0.299, 0.587, 0.114));
    color = mix(color, vec3(luma), clamp(uDesaturate, 0.0, 1.0));
  }
  if (uMoodTintStrength > 0.001) {
    color = mix(color, uMoodTint, clamp(uMoodTintStrength, 0.0, 1.0));
  }

  // 7. Luminance-aware Bayer 4x4 dithering + channel quantization
  // Attenuates dot pattern in bright morning sky (P8.21b) and deep night sky (P8.23b)
  // so neither end of the luminance range shows a harsh checkerboard grid.
  float levels = max(4.0, uQuantizeLevels);
  float outLuma = dot(color, vec3(0.299, 0.587, 0.114));
  float brightFade = smoothstep(0.55, 0.92, outLuma);
  float darkFade = 1.0 - smoothstep(0.14, 0.42, outLuma);
  float effLevels = mix(levels, max(levels * 2.5, 20.0), brightFade);
  effLevels = mix(effLevels, max(levels * 3.0, 24.0), darkFade);
  float ditherAmp = mix(0.65, 0.16, brightFade);
  ditherAmp = mix(ditherAmp, 0.14, darkFade);
  float dither = (bayer4x4(gl_FragCoord.xy) - 0.5) / effLevels;
  color = clamp(color + dither * ditherAmp, 0.0, 1.0);
  color = floor(color * effLevels + 0.5) / effLevels;

  fragColor = vec4(color, 1.0);
}
`;
