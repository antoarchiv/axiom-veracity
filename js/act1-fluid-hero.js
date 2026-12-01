import * as THREE from 'three';

/**
 * ACT I — GPU Navier-Stokes Fluid + 3D Sculpted Particle Nexus
 * Directly inspired by AXON's real-time fluid-coupled GPGPU particle sculpture.
 *
 * Exports:
 *   initFluidHero(containerEl, { manifest, onExploreGraph, onScrollToAct2 })
 *     -> { setTheme(theme), setActive(bool), resize(), destroy() }
 */

const TAXONOMY_PRESETS = {
  all:              { id: -1, color: '#a78bfa', secondary: '#e6c280' },
  authentic:        { id: 0,  color: '#34d399', secondary: '#a7f3d0' },
  manipulated:      { id: 1,  color: '#a78bfa', secondary: '#c4b5fd' },
  false_connection: { id: 2,  color: '#f59e0b', secondary: '#fcd34d' },
  fabricated:       { id: 3,  color: '#fb7185', secondary: '#fda4af' },
  satire:           { id: 4,  color: '#38bdf8', secondary: '#7dd3fc' },
  propaganda:       { id: 5,  color: '#f97316', secondary: '#fdba74' },
  visual_reuse:     { id: 6,  color: '#e879f9', secondary: '#f0abfc' },
  imposter:         { id: 6,  color: '#e879f9', secondary: '#f0abfc' }
};

function resolvePresetKey(raw) {
  if (raw === null || raw === undefined || raw === '') return 'all';
  const s = String(raw).toLowerCase().trim();
  if (s === '-1' || s === 'all' || s.includes('all')) return 'all';
  if (s === '0' || s.includes('auth') || s.includes('verif') || s.includes('true')) return 'authentic';
  if (s === '1' || s.includes('manipul')) return 'manipulated';
  if (s === '2' || s.includes('false') || s.includes('connect')) return 'false_connection';
  if (s === '3' || s.includes('fabric') || s.includes('rumor')) return 'fabricated';
  if (s === '4' || s.includes('satir') || s.includes('parody')) return 'satire';
  if (s === '5' || s.includes('propag') || s.includes('mislead')) return 'propaganda';
  if (s === '6' || s.includes('visual') || s.includes('reuse') || s.includes('impost') || s.includes('synth')) return 'visual_reuse';
  return 'all';
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function mapClamp(v, inMin, inMax, outMin, outMax) {
  const t = clamp((v - inMin) / (inMax - inMin || 1), 0, 1);
  return outMin + t * (outMax - outMin);
}

/**
 * Probe whether a given render target texture type is FBO-complete on this GPU.
 */
function testRenderTargetSupport(renderer, type) {
  try {
    const rt = new THREE.WebGLRenderTarget(4, 4, {
      type,
      format: THREE.RGBAFormat,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: false,
      stencilBuffer: false
    });
    const prevTarget = renderer.getRenderTarget();
    renderer.setRenderTarget(rt);
    const gl = renderer.getContext();
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    renderer.setRenderTarget(prevTarget);
    rt.dispose();
    return status === gl.FRAMEBUFFER_COMPLETE;
  } catch {
    return false;
  }
}

/**
 * Generate a 64x64 procedural soft spherical matcap texture (zero external network fetches).
 */
function createProceduralMatcapTexture() {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = ((x + 0.5) / size) * 2.0 - 1.0;
      const v = ((y + 0.5) / size) * 2.0 - 1.0;
      const r2 = u * u + v * v;
      const idx = (y * size + x) * 4;
      if (r2 >= 1.0) {
        data[idx] = 128;
        data[idx + 1] = 128;
        data[idx + 2] = 128;
        data[idx + 3] = 255;
        continue;
      }
      const nz = Math.sqrt(Math.max(0, 1.0 - r2));
      // Key light top-left-front + cool rim bottom-right
      const lx = -0.38, ly = 0.48, lz = 0.79;
      const diff = Math.max(0, u * lx + v * ly + nz * lz);
      const spec = Math.pow(Math.max(0, diff), 9.0);
      const rim = Math.pow(1.0 - nz, 2.4) * 0.42;
      const lum = clamp(0.24 + diff * 0.62 + spec * 0.45 + rim, 0, 1);
      const byte = Math.round(lum * 255);
      data[idx] = byte;
      data[idx + 1] = byte;
      data[idx + 2] = Math.min(255, Math.round(lum * 255 + rim * 24));
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Sample an initial 3D position on our sculpted hollow twisted Möbius/torus veracity ring,
 * orbital filaments, or inner data-cluster sparks.
 */
function sampleNexusPoint(roleRand, uRand, vRand, wRand) {
  const TWO_PI = Math.PI * 2;
  if (roleRand < 0.80) {
    // Main sculpted hollow twisted Möbius/torus ring
    const theta = uRand * TWO_PI;
    const phi = vRand * TWO_PI;
    const majorR = 0.50 + 0.055 * Math.sin(theta * 3.0 + 0.4);
    const twist = theta * 1.5;
    // Elliptical cross-section that twists around the torus
    const rx = (0.145 + 0.032 * Math.cos(theta * 2.0)) * (0.72 + 0.48 * Math.sqrt(wRand));
    const ry = (0.072 + 0.018 * Math.sin(theta * 3.0)) * (0.72 + 0.48 * Math.sqrt(wRand));
    const lx = rx * Math.cos(phi);
    const ly = ry * Math.sin(phi);
    const tx = lx * Math.cos(twist) - ly * Math.sin(twist);
    const ty = lx * Math.sin(twist) + ly * Math.cos(twist);
    const radial = majorR + tx;
    const x = radial * Math.cos(theta);
    const y = radial * Math.sin(theta) * 0.94 + 0.06 * Math.sin(theta * 2.0);
    const z = ty + 0.095 * Math.sin(theta * 2.0 - 0.6);
    return [x, y, z];
  } else if (roleRand < 0.92) {
    // Delicate luminous orbital filaments weaving around the ring
    const strand = uRand < 0.5 ? 0 : 1;
    const t = vRand * TWO_PI;
    const r = strand === 0 ? 0.72 : 0.65;
    const tilt = strand === 0 ? 0.62 : -0.78;
    const jitter = (wRand - 0.5) * 0.022;
    const px = (r + jitter) * Math.cos(t);
    const py0 = (r + jitter) * Math.sin(t) * 0.86;
    const pz0 = Math.sin(t * 2.0 + strand * 1.8) * 0.14 + jitter;
    const py = py0 * Math.cos(tilt) - pz0 * Math.sin(tilt);
    const pz = py0 * Math.sin(tilt) + pz0 * Math.cos(tilt);
    return [px, py, pz];
  } else {
    // Inner hollow aperture data-cluster sparks
    const theta = uRand * TWO_PI;
    const phi = Math.acos(2.0 * vRand - 1.0);
    const rad = 0.08 + Math.pow(wRand, 0.7) * 0.28;
    const x = rad * Math.sin(phi) * Math.cos(theta);
    const y = rad * Math.sin(phi) * Math.sin(theta);
    const z = rad * Math.cos(phi) * 0.85;
    return [x, y, z];
  }
}

// ---------------------------------------------------------------------------
// GLSL Shaders — 2D GPU Navier-Stokes Fluid Simulation
// ---------------------------------------------------------------------------

const FULLSCREEN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FLUID_HELPERS = /* glsl */ `
  uniform float uEncoded;
  vec2 decodeVel(vec4 s) {
    return mix(s.xy, (s.xy - 0.5) * 24.0, uEncoded);
  }
  vec4 encodeVel(vec2 v) {
    return mix(vec4(v, 0.0, 1.0), vec4(clamp(v / 24.0 + 0.5, 0.0, 1.0), 0.0, 1.0), uEncoded);
  }
  float decodeScalar(vec4 s) {
    return mix(s.x, (s.x - 0.5) * 24.0, uEncoded);
  }
  vec4 encodeScalar(float v) {
    return mix(vec4(v, 0.0, 0.0, 1.0), vec4(clamp(v / 24.0 + 0.5, 0.0, 1.0), 0.0, 0.0, 1.0), uEncoded);
  }
`;

const SPLAT_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uTarget;
  uniform float uAspect;
  uniform vec2 uPointA;
  uniform vec2 uPointB;
  uniform vec3 uColor;
  uniform float uRadius;
  uniform float uIsVelocity;
  ${FLUID_HELPERS}

  float distToSegment(vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a;
    vec2 ba = b - a;
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
    return length(pa - ba * h);
  }

  void main() {
    vec2 p = vec2(vUv.x * uAspect, vUv.y);
    vec2 a = vec2(uPointA.x * uAspect, uPointA.y);
    vec2 b = vec2(uPointB.x * uAspect, uPointB.y);
    float d = distToSegment(p, a, b);
    float splat = exp(-(d * d) / max(uRadius * uRadius, 1e-5));

    if (uIsVelocity > 0.5) {
      vec2 base = decodeVel(texture2D(uTarget, vUv));
      vec2 next = base + uColor.xy * splat;
      next = clamp(next, vec2(-22.0), vec2(22.0));
      gl_FragColor = encodeVel(next);
    } else {
      vec3 base = texture2D(uTarget, vUv).rgb;
      vec3 next = clamp(base + uColor * splat, 0.0, 1.6);
      gl_FragColor = vec4(next, 1.0);
    }
  }
`;

const CURL_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uVelocity;
  uniform vec2 uTexelSize;
  ${FLUID_HELPERS}

  void main() {
    float L = decodeVel(texture2D(uVelocity, vUv - vec2(uTexelSize.x, 0.0))).y;
    float R = decodeVel(texture2D(uVelocity, vUv + vec2(uTexelSize.x, 0.0))).y;
    float T = decodeVel(texture2D(uVelocity, vUv + vec2(0.0, uTexelSize.y))).x;
    float B = decodeVel(texture2D(uVelocity, vUv - vec2(0.0, uTexelSize.y))).x;
    float vorticity = 0.5 * ((R - L) - (T - B));
    gl_FragColor = encodeScalar(vorticity);
  }
`;

const VORTICITY_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uVelocity;
  uniform sampler2D uCurl;
  uniform vec2 uTexelSize;
  uniform float uCurlStrength;
  uniform float uDt;
  ${FLUID_HELPERS}

  void main() {
    float L = decodeScalar(texture2D(uCurl, vUv - vec2(uTexelSize.x, 0.0)));
    float R = decodeScalar(texture2D(uCurl, vUv + vec2(uTexelSize.x, 0.0)));
    float T = decodeScalar(texture2D(uCurl, vUv + vec2(0.0, uTexelSize.y)));
    float B = decodeScalar(texture2D(uCurl, vUv - vec2(0.0, uTexelSize.y)));
    float C = decodeScalar(texture2D(uCurl, vUv));

    vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
    force /= (length(force) + 1e-4);
    force *= uCurlStrength * C;
    force.y *= -1.0;

    vec2 vel = decodeVel(texture2D(uVelocity, vUv));
    vel += force * uDt;
    vel = clamp(vel, vec2(-22.0), vec2(22.0));
    gl_FragColor = encodeVel(vel);
  }
`;

const DIVERGENCE_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uVelocity;
  uniform vec2 uTexelSize;
  ${FLUID_HELPERS}

  void main() {
    vec2 C = decodeVel(texture2D(uVelocity, vUv));
    float L = vUv.x - uTexelSize.x < 0.0 ? -C.x : decodeVel(texture2D(uVelocity, vUv - vec2(uTexelSize.x, 0.0))).x;
    float R = vUv.x + uTexelSize.x > 1.0 ? -C.x : decodeVel(texture2D(uVelocity, vUv + vec2(uTexelSize.x, 0.0))).x;
    float T = vUv.y + uTexelSize.y > 1.0 ? -C.y : decodeVel(texture2D(uVelocity, vUv + vec2(0.0, uTexelSize.y))).y;
    float B = vUv.y - uTexelSize.y < 0.0 ? -C.y : decodeVel(texture2D(uVelocity, vUv - vec2(0.0, uTexelSize.y))).y;
    float div = 0.5 * (R - L + T - B);
    gl_FragColor = encodeScalar(div);
  }
`;

const PRESSURE_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uPressure;
  uniform sampler2D uDivergence;
  uniform vec2 uTexelSize;
  uniform float uDissipation;
  ${FLUID_HELPERS}

  void main() {
    float L = decodeScalar(texture2D(uPressure, vUv - vec2(uTexelSize.x, 0.0)));
    float R = decodeScalar(texture2D(uPressure, vUv + vec2(uTexelSize.x, 0.0)));
    float T = decodeScalar(texture2D(uPressure, vUv + vec2(0.0, uTexelSize.y)));
    float B = decodeScalar(texture2D(uPressure, vUv - vec2(0.0, uTexelSize.y)));
    float div = decodeScalar(texture2D(uDivergence, vUv));
    float p = (L + R + B + T - div) * 0.25 * uDissipation;
    gl_FragColor = encodeScalar(p);
  }
`;

const GRADIENT_SUBTRACT_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uPressure;
  uniform sampler2D uVelocity;
  uniform vec2 uTexelSize;
  ${FLUID_HELPERS}

  void main() {
    float L = decodeScalar(texture2D(uPressure, vUv - vec2(uTexelSize.x, 0.0)));
    float R = decodeScalar(texture2D(uPressure, vUv + vec2(uTexelSize.x, 0.0)));
    float T = decodeScalar(texture2D(uPressure, vUv + vec2(0.0, uTexelSize.y)));
    float B = decodeScalar(texture2D(uPressure, vUv - vec2(0.0, uTexelSize.y)));
    vec2 vel = decodeVel(texture2D(uVelocity, vUv));
    vel -= vec2(R - L, T - B) * 0.5;
    gl_FragColor = encodeVel(vel);
  }
`;

const ADVECT_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uVelocity;
  uniform sampler2D uSource;
  uniform vec2 uTexelSize;
  uniform float uDt;
  uniform float uDissipation;
  uniform float uIsVelocity;
  ${FLUID_HELPERS}

  void main() {
    vec2 vel = decodeVel(texture2D(uVelocity, vUv));
    vec2 coord = clamp(vUv - uDt * vel * uTexelSize * 1.4, vec2(0.002), vec2(0.998));
    if (uIsVelocity > 0.5) {
      vec2 adv = decodeVel(texture2D(uSource, coord)) * uDissipation;
      gl_FragColor = encodeVel(adv);
    } else {
      vec3 adv = texture2D(uSource, coord).rgb * uDissipation;
      gl_FragColor = vec4(adv, 1.0);
    }
  }
`;

// Subtle atmospheric fluid wake veil behind particles
const FLUID_VEIL_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uDensity;
  uniform vec3 uAccentA;
  uniform vec3 uAccentB;
  uniform float uLightTheme;

  void main() {
    vec3 d = texture2D(uDensity, vUv).rgb;
    float mag = clamp(max(d.r, max(d.g, d.b)), 0.0, 1.0);
    vec3 col = mix(uAccentA, uAccentB, clamp(d.g * 0.7 + vUv.x * 0.3, 0.0, 1.0));
    float alpha = smoothstep(0.02, 0.9, mag) * mix(0.11, 0.08, uLightTheme);
    gl_FragColor = vec4(col, alpha);
  }
`;

// ---------------------------------------------------------------------------
// GLSL Shaders — GPGPU 3D Sculpted Particle Nexus
// ---------------------------------------------------------------------------

const GPGPU_COPY_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uSource;
  void main() {
    gl_FragColor = texture2D(uSource, vUv);
  }
`;

const CURL_NOISE_GLSL = /* glsl */ `
  // Analytic Bridson-style 3D sine-sum curl noise
  vec3 curlNoise(vec3 p) {
    vec3 p1 = p * 1.7 + vec3(0.0, 1.3, 2.7);
    vec3 p2 = p * 2.3 + vec3(4.1, 0.7, 1.9);
    float dPy_dz = cos(p1.z) * sin(p1.x) * 1.7 + cos(p2.z) * cos(p2.y) * 1.15;
    float dPz_dy = cos(p1.y) * sin(p1.z) * 1.7 - sin(p2.y) * sin(p2.x) * 1.15;
    float dPz_dx = cos(p1.x) * sin(p1.y) * 1.7 + cos(p2.x) * cos(p2.z) * 1.15;
    float dPx_dz = cos(p1.z) * sin(p1.y) * 1.7 - sin(p2.z) * sin(p2.y) * 1.15;
    float dPx_dy = cos(p1.y) * sin(p1.x) * 1.7 + cos(p2.y) * cos(p2.x) * 1.15;
    float dPy_dx = cos(p1.x) * sin(p1.z) * 1.7 - sin(p2.x) * sin(p2.z) * 1.15;
    vec3 c = vec3(dPz_dy - dPy_dz, dPx_dz - dPz_dx, dPy_dx - dPx_dy);
    return c / (length(c) + 1e-4);
  }
`;

const NEXUS_SDF_GLSL = /* glsl */ `
  // Hollow twisted Möbius/torus veracity ring SDF with soft front/back mirror seam
  float sdfNexus(vec3 p, float t) {
    float rOuter = length(p);
    if (rOuter > 0.92) {
      return rOuter - 0.68;
    }
    vec3 q = p;
    // Soft depth symmetry seam for smooth front/back SDF continuity
    q.z = sqrt(q.z * q.z + 0.018) - sqrt(0.011);

    // Subtle harmonic breath twist
    float ang = atan(q.y, q.x);
    float majorR = 0.50 + 0.052 * sin(ang * 3.0 + 0.4 + t * 0.25);
    vec2 local = vec2(length(q.xy) - majorR, q.z - 0.075 * sin(ang * 2.0 - 0.6));

    // Twist cross-section 1.5x around the ring
    float tw = ang * 1.5 + t * 0.14;
    float ct = cos(tw);
    float st = sin(tw);
    vec2 rotLocal = vec2(ct * local.x - st * local.y, st * local.x + ct * local.y);

    // Sculpted elliptical lobe cross-section
    vec2 radii = vec2(0.145 + 0.024 * cos(ang * 2.0), 0.078 + 0.014 * sin(ang * 3.0));
    float k0 = length(rotLocal / radii);
    float k1 = length(rotLocal / (radii * radii));
    return k0 * (k0 - 1.0) / max(k1, 1e-4);
  }

  vec3 sdfNormal(vec3 p, float t) {
    const float e = 0.0025;
    return normalize(vec3(
      sdfNexus(p + vec3(e, 0.0, 0.0), t) - sdfNexus(p - vec3(e, 0.0, 0.0), t),
      sdfNexus(p + vec3(0.0, e, 0.0), t) - sdfNexus(p - vec3(0.0, e, 0.0), t),
      sdfNexus(p + vec3(0.0, 0.0, e), t) - sdfNexus(p - vec3(0.0, 0.0, e), t)
    ) + vec3(1e-5));
  }
`;

const GPGPU_SIM_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;

  uniform sampler2D uPositionTex;
  uniform sampler2D uOriginTex;
  uniform sampler2D uRandomTex;
  uniform sampler2D uFluidVelocity;
  uniform sampler2D uFluidDensity;
  uniform mat4 uModelMatrix;
  uniform mat4 uViewProjMatrix;
  uniform vec3 uCamRight;
  uniform vec3 uCamUp;
  uniform float uTime;
  uniform float uHz;
  uniform float uMouseStrength;
  ${FLUID_HELPERS}
  ${CURL_NOISE_GLSL}
  ${NEXUS_SDF_GLSL}

  void main() {
    vec4 state = texture2D(uPositionTex, vUv);
    vec3 pos = state.xyz;
    float energy = state.w;
    vec3 origin = texture2D(uOriginTex, vUv).xyz;
    vec4 rnd = texture2D(uRandomTex, vUv);

    // Guard NaN or runaway positions
    if (length(pos) > 2.4 || pos.x != pos.x) {
      pos = origin;
      energy = 0.0;
    }

    float hz = clamp(uHz, 0.15, 2.5);
    float isMainRing = step(rnd.x, 0.80);
    float isFilament = step(0.80, rnd.x) * step(rnd.x, 0.92);

    // Subtle organic curl drift
    vec3 cNoise = curlNoise(pos * 1.45 + vec3(uTime * 0.08, -uTime * 0.06, uTime * 0.05));
    pos += cNoise * (0.0011 + 0.0006 * rnd.y) * hz;

    // Main sculpted ring follows SDF surface + tangent swirl
    if (isMainRing > 0.5) {
      float d = sdfNexus(pos, uTime);
      vec3 grad = sdfNormal(pos, uTime);
      vec3 swirl = cross(normalize(pos + vec3(1e-4)), grad);
      pos += swirl * 0.0014 * hz;
      pos -= grad * d * 0.24 * hz;
    } else if (isFilament > 0.5) {
      // Gentle orbital rotation around origin
      float a = 0.0022 * hz * (rnd.y > 0.5 ? 1.0 : -1.0);
      float ca = cos(a), sa = sin(a);
      pos.xy = mat2(ca, -sa, sa, ca) * pos.xy;
    }

    // Spring back to sculpted origin (~1.5s organic healing)
    float healRate = mix(0.032, 0.021, isMainRing);
    pos += (origin - pos) * healRate * hz;

    // Project particle into screen UV and advect by GPU Navier-Stokes fluid
    vec4 worldPos = uModelMatrix * vec4(pos, 1.0);
    vec4 clipPos = uViewProjMatrix * worldPos;
    vec2 screenUV = (clipPos.xy / max(clipPos.w, 0.001)) * 0.5 + 0.5;

    float flowEnergy = 0.0;
    if (screenUV.x >= 0.0 && screenUV.x <= 1.0 && screenUV.y >= 0.0 && screenUV.y <= 1.0) {
      vec2 fVel = decodeVel(texture2D(uFluidVelocity, screenUV));
      vec3 fDen = texture2D(uFluidDensity, screenUV).rgb;
      float densityMask = clamp(max(fDen.r, max(fDen.g, fDen.b)), 0.0, 1.5);
      vec3 flow3D = (uCamRight * fVel.x + uCamUp * fVel.y);
      float pushWeight = (0.28 + densityMask * 1.35) * uMouseStrength;
      pos += flow3D * 0.0046 * hz * pushWeight;
      flowEnergy = clamp(length(fVel) * 0.14 * (0.35 + densityMask), 0.0, 1.0);
    }

    energy = mix(energy * 0.93, max(energy * 0.93, flowEnergy), 0.45);
    gl_FragColor = vec4(pos, clamp(energy, 0.0, 1.0));
  }
`;

// Render vertex shader (supports BOTH GPGPU texture mode and analytical fallback mode!)
const PARTICLE_RENDER_VERT = /* glsl */ `
  attribute vec4 aRandom;
  attribute vec3 aOrigin;

  uniform sampler2D uPositionTex;
  uniform sampler2D uFluidVelocity;
  uniform sampler2D uFluidDensity;
  uniform float uUseGPGPU;
  uniform float uTime;
  uniform float uDpr;
  uniform float uPointScale;
  uniform float uEmphasisCluster;
  uniform vec3 uCamRight;
  uniform vec3 uCamUp;
  ${FLUID_HELPERS}
  ${CURL_NOISE_GLSL}

  varying vec4 vRandom;
  varying float vScale;
  varying float vEnergy;
  varying float vEmphasis;

  void main() {
    vec3 pos;
    float energy = 0.0;

    if (uUseGPGPU > 0.5) {
      vec4 sim = texture2D(uPositionTex, position.xy);
      pos = sim.xyz;
      energy = sim.w;
    } else {
      // Fallback analytical animation + live fluid displacement
      pos = aOrigin;
      vec3 c = curlNoise(pos * 1.6 + vec3(uTime * 0.12));
      pos += c * 0.025;
      vec4 wPos = modelMatrix * vec4(pos, 1.0);
      vec4 cPos = projectionMatrix * viewMatrix * wPos;
      vec2 suv = (cPos.xy / max(cPos.w, 0.001)) * 0.5 + 0.5;
      if (suv.x >= 0.0 && suv.x <= 1.0 && suv.y >= 0.0 && suv.y <= 1.0) {
        vec2 fVel = decodeVel(texture2D(uFluidVelocity, suv));
        vec3 fDen = texture2D(uFluidDensity, suv).rgb;
        float dm = clamp(max(fDen.r, max(fDen.g, fDen.b)), 0.0, 1.5);
        pos += (uCamRight * fVel.x + uCamUp * fVel.y) * 0.048 * (0.25 + dm);
        energy = clamp(length(fVel) * 0.16 * (0.3 + dm), 0.0, 1.0);
      }
    }

    // Rare outward halo sparks along radial fringe
    pos *= mix(1.0, 1.38, pow(aRandom.y, 90.0));

    // Taxonomy cluster emphasis
    float clusterId = floor(aRandom.w * 7.0);
    float match = 1.0 - step(0.5, abs(clusterId - uEmphasisCluster));
    float hasFilter = step(-0.5, uEmphasisCluster);
    vEmphasis = mix(1.0, mix(0.32, 1.45, match), hasFilter);

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    float dist = max(-mvPos.z, 0.25);

    float depthFade = smoothstep(1.2, 5.8, dist);
    float baseSize = mix(0.55, 1.25, aRandom.z) * mix(1.0, 1.55, energy);
    vScale = depthFade * baseSize * mix(0.85, 1.22, clamp(vEmphasis, 0.0, 1.3));
    vRandom = aRandom;
    vEnergy = energy;

    float ptSize = uPointScale * uDpr * vScale * (12.5 / dist);
    gl_PointSize = clamp(ptSize, 1.15, 18.0 * uDpr);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const PARTICLE_RENDER_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D uMatcap;
  uniform float uTime;
  uniform float uLightTheme;
  uniform vec3 uPrimaryAccent;
  uniform vec3 uSecondaryAccent;
  uniform float uFilterMix;

  varying vec4 vRandom;
  varying float vScale;
  varying float vEnergy;
  varying float vEmphasis;

  vec3 softLight(vec3 base, vec3 blend) {
    return mix(
      2.0 * base * blend + base * base * (1.0 - 2.0 * blend),
      sqrt(max(base, vec3(0.0001))) * (2.0 * blend - 1.0) + 2.0 * base * (1.0 - blend),
      step(0.5, blend)
    );
  }

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float r = length(uv);
    if (r > 0.5 || vScale < 0.08) discard;

    // Rotating sprite UV for procedural spherical matcap
    float rot = sin(uTime * 0.9 + vRandom.z * 20.0) * 0.5 + 1.0;
    float cr = cos(rot), sr = sin(rot);
    vec2 mUv = mat2(cr, -sr, sr, cr) * uv + 0.5;
    vec3 mat = texture2D(uMatcap, clamp(mUv, 0.02, 0.98)).rgb;

    // Dark theme palette: silver-white core + electric violet + champagne gold + sparse cyan/rose sparks
    vec3 darkCore = mix(vec3(0.32, 0.35, 0.44), vec3(0.92, 0.94, 1.0), pow(vRandom.x, 1.35));
    vec3 darkViolet = vec3(0.655, 0.545, 0.980);  // #a78bfa
    vec3 darkGold   = vec3(0.902, 0.761, 0.502);  // #e6c280
    vec3 darkCyan   = vec3(0.220, 0.741, 0.973);  // #38bdf8
    vec3 darkRose   = vec3(0.984, 0.443, 0.522);  // #fb7185

    vec3 darkCol = darkCore;
    darkCol = mix(darkCol, darkViolet, pow(vRandom.z, 4.5) * 0.85);
    darkCol = mix(darkCol, darkGold,   pow(vRandom.y, 6.0) * 0.80);
    darkCol = mix(darkCol, darkCyan,   step(0.945, vRandom.w) * 0.92);
    darkCol = mix(darkCol, darkRose,   step(0.965, vRandom.y) * 0.90);

    // Filter chip accent emphasis
    vec3 filterTint = mix(uPrimaryAccent, uSecondaryAccent, vRandom.y);
    darkCol = mix(darkCol, filterTint, uFilterMix * smoothstep(0.6, 1.4, vEmphasis) * 0.82);

    // Fluid stir energy flares toward electric violet & warm champagne
    darkCol = mix(darkCol, mix(uPrimaryAccent, darkGold, vRandom.z), vEnergy * 0.72);

    // Light theme palette: obsidian-ink + royal indigo + antique bronze + teal/crimson sparks
    vec3 lightInk    = mix(vec3(0.09, 0.09, 0.14), vec3(0.26, 0.27, 0.36), vRandom.x);
    vec3 lightIndigo = vec3(0.28, 0.24, 0.76);
    vec3 lightBronze = vec3(0.62, 0.42, 0.16);
    vec3 lightTeal   = vec3(0.05, 0.48, 0.56);
    vec3 lightCrim   = vec3(0.76, 0.18, 0.32);

    vec3 lightCol = lightInk;
    lightCol = mix(lightCol, lightIndigo, pow(vRandom.z, 3.8) * 0.85);
    lightCol = mix(lightCol, lightBronze, pow(vRandom.y, 5.5) * 0.82);
    lightCol = mix(lightCol, lightTeal,   step(0.94, vRandom.w) * 0.90);
    lightCol = mix(lightCol, lightCrim,   step(0.96, vRandom.y) * 0.90);
    lightCol = mix(lightCol, uPrimaryAccent * 0.72, uFilterMix * smoothstep(0.6, 1.4, vEmphasis) * 0.78);
    lightCol = mix(lightCol, lightIndigo, vEnergy * 0.65);

    vec3 baseCol = mix(darkCol, lightCol, uLightTheme);

    // Blend procedural matcap with soft-light
    vec3 shaded = mix(baseCol, softLight(baseCol, mat), 0.72);

    // Twinkling veracity sparkle
    float sparkle = 0.58 + (0.42 + sin(uTime * 3.8 + vRandom.y * 22.0)) * pow(vRandom.z, 7.0) * 2.1;
    float radialSoft = smoothstep(0.5, 0.08, r);

    if (uLightTheme < 0.5) {
      vec3 finalCol = shaded * sparkle * (0.42 + vEnergy * 0.95) * vEmphasis * radialSoft;
      gl_FragColor = vec4(finalCol, radialSoft);
    } else {
      float alpha = clamp(radialSoft * (0.58 + vEnergy * 0.35) * clamp(vEmphasis, 0.22, 1.1), 0.0, 0.92);
      gl_FragColor = vec4(shaded, alpha);
    }
  }
`;

// ---------------------------------------------------------------------------
// Main Export
// ---------------------------------------------------------------------------

export function initFluidHero(containerEl, { manifest = null, onExploreGraph, onScrollToAct2 } = {}) {
  if (!containerEl) {
    throw new Error('initFluidHero: containerEl is required');
  }

  let canvas = containerEl.querySelector('#hero-canvas');
  let createdCanvas = false;
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'hero-canvas';
    canvas.style.position = 'absolute';
    canvas.style.inset = '0';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.pointerEvents = 'none';
    containerEl.prepend(canvas);
    createdCanvas = true;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: true,
      powerPreference: 'high-performance',
      depth: true,
      stencil: false
    });
  } catch (err) {
    console.warn('[AXIOM Act I] WebGL unavailable:', err);
    return { setTheme() {}, setActive() {}, resize() {}, destroy() {} };
  }

  const getSize = () => {
    const rect = containerEl.getBoundingClientRect();
    return {
      width: Math.max(1, Math.floor(rect.width || window.innerWidth)),
      height: Math.max(1, Math.floor(rect.height || window.innerHeight))
    };
  };

  let { width, height } = getSize();
  const isMobile = () => width <= 768;
  const getDpr = () => Math.min(window.devicePixelRatio || 1, 2);

  renderer.setPixelRatio(getDpr());
  renderer.setSize(width, height, false);
  renderer.setClearColor(0x000000, 0);
  renderer.autoClear = false;

  // Detect FBO capabilities safely
  const isWebGL2 = renderer.capabilities.isWebGL2;
  const supportsHalfFloatLinear = isWebGL2 || !!renderer.extensions.get('OES_texture_half_float_linear');
  const supportsHalfFloatFBO = testRenderTargetSupport(renderer, THREE.HalfFloatType);
  const supportsFloatFBO = testRenderTargetSupport(renderer, THREE.FloatType);
  const supportsVertexTextures = (renderer.capabilities.maxVertexTextures || 0) > 0;

  const useHalfFloatFluid = supportsHalfFloatFBO && supportsHalfFloatLinear;
  const fluidType = useHalfFloatFluid ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const fluidEncoded = useHalfFloatFluid ? 0.0 : 1.0;

  // GPGPU particle sim needs float or half-float FBO + vertex texture lookup + float DataTexture upload
  const canUploadFloatTex = isWebGL2 || !!renderer.extensions.get('OES_texture_float');
  const useGPGPU = supportsVertexTextures && canUploadFloatTex && (supportsFloatFBO || supportsHalfFloatFBO);
  const gpgpuType = supportsFloatFBO ? THREE.FloatType : THREE.HalfFloatType;

  // -------------------------------------------------------------------------
  // 1. 2D GPU Navier-Stokes Fluid Simulation (128x128 vel, 256x256 density)
  // -------------------------------------------------------------------------
  const SIM_RES = 128;
  const DYE_RES = 256;

  function makeFluidRT(res, type) {
    return new THREE.WebGLRenderTarget(res, res, {
      type,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      depthBuffer: false,
      stencilBuffer: false
    });
  }

  function makePingPong(res, type) {
    let a = makeFluidRT(res, type);
    let b = makeFluidRT(res, type);
    return {
      get read() { return a; },
      get write() { return b; },
      swap() { const tmp = a; a = b; b = tmp; },
      dispose() { a.dispose(); b.dispose(); }
    };
  }

  const velocityPP = makePingPong(SIM_RES, fluidType);
  const densityPP = makePingPong(DYE_RES, fluidType);
  const pressurePP = makePingPong(SIM_RES, fluidType);
  const curlRT = makeFluidRT(SIM_RES, fluidType);
  const divergenceRT = makeFluidRT(SIM_RES, fluidType);

  const quadScene = new THREE.Scene();
  const quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const quadMesh = new THREE.Mesh(quadGeo, new THREE.MeshBasicMaterial());
  quadScene.add(quadMesh);

  const simTexel = new THREE.Vector2(1 / SIM_RES, 1 / SIM_RES);
  const dyeTexel = new THREE.Vector2(1 / DYE_RES, 1 / DYE_RES);

  const splatMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: SPLAT_FRAG,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uTarget: { value: null },
      uAspect: { value: width / height },
      uPointA: { value: new THREE.Vector2(0.5, 0.5) },
      uPointB: { value: new THREE.Vector2(0.5, 0.5) },
      uColor: { value: new THREE.Vector3(0, 0, 0) },
      uRadius: { value: 0.04 },
      uIsVelocity: { value: 1.0 },
      uEncoded: { value: fluidEncoded }
    }
  });

  const curlMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: CURL_FRAG,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uVelocity: { value: null },
      uTexelSize: { value: simTexel },
      uEncoded: { value: fluidEncoded }
    }
  });

  const vorticityMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: VORTICITY_FRAG,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uVelocity: { value: null },
      uCurl: { value: null },
      uTexelSize: { value: simTexel },
      uCurlStrength: { value: 28.0 },
      uDt: { value: 1 / 60 },
      uEncoded: { value: fluidEncoded }
    }
  });

  const divergenceMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: DIVERGENCE_FRAG,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uVelocity: { value: null },
      uTexelSize: { value: simTexel },
      uEncoded: { value: fluidEncoded }
    }
  });

  const pressureMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: PRESSURE_FRAG,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uPressure: { value: null },
      uDivergence: { value: null },
      uTexelSize: { value: simTexel },
      uDissipation: { value: 0.95 },
      uEncoded: { value: fluidEncoded }
    }
  });

  const gradSubMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: GRADIENT_SUBTRACT_FRAG,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uPressure: { value: null },
      uVelocity: { value: null },
      uTexelSize: { value: simTexel },
      uEncoded: { value: fluidEncoded }
    }
  });

  const advectMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: ADVECT_FRAG,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uVelocity: { value: null },
      uSource: { value: null },
      uTexelSize: { value: simTexel },
      uDt: { value: 1 / 60 },
      uDissipation: { value: 0.975 },
      uIsVelocity: { value: 1.0 },
      uEncoded: { value: fluidEncoded }
    }
  });

  const fluidVeilMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: FLUID_VEIL_FRAG,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: {
      uDensity: { value: densityPP.read.texture },
      uAccentA: { value: new THREE.Color('#a78bfa') },
      uAccentB: { value: new THREE.Color('#e6c280') },
      uLightTheme: { value: 0.0 }
    }
  });

  function runQuadPass(material, target) {
    quadMesh.material = material;
    renderer.setRenderTarget(target);
    renderer.render(quadScene, quadCamera);
  }

  // Initialize encoded fluid targets to neutral 0.5 if UnsignedByteType fallback
  if (fluidEncoded > 0.5) {
    const clearMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: 'precision highp float; void main(){ gl_FragColor = vec4(0.5, 0.5, 0.0, 1.0); }',
      depthTest: false,
      depthWrite: false
    });
    runQuadPass(clearMat, velocityPP.read);
    runQuadPass(clearMat, velocityPP.write);
    runQuadPass(clearMat, pressurePP.read);
    runQuadPass(clearMat, pressurePP.write);
    runQuadPass(clearMat, curlRT);
    runQuadPass(clearMat, divergenceRT);
    clearMat.dispose();
  }

  function splatFluid(ax, ay, bx, by, vx, vy, radius, dyeColor) {
    splatMat.uniforms.uAspect.value = width / Math.max(1, height);
    splatMat.uniforms.uPointA.value.set(ax, ay);
    splatMat.uniforms.uPointB.value.set(bx, by);
    splatMat.uniforms.uRadius.value = radius;

    // Velocity splat
    splatMat.uniforms.uIsVelocity.value = 1.0;
    splatMat.uniforms.uTarget.value = velocityPP.read.texture;
    splatMat.uniforms.uColor.value.set(vx, vy, 0.0);
    runQuadPass(splatMat, velocityPP.write);
    velocityPP.swap();

    // Density splat
    splatMat.uniforms.uIsVelocity.value = 0.0;
    splatMat.uniforms.uTarget.value = densityPP.read.texture;
    splatMat.uniforms.uColor.value.set(dyeColor.r, dyeColor.g, dyeColor.b);
    runQuadPass(splatMat, densityPP.write);
    densityPP.swap();
  }

  function stepFluid(dt) {
    const stepDt = Math.min(dt, 1 / 30);

    // 1. Curl
    curlMat.uniforms.uVelocity.value = velocityPP.read.texture;
    runQuadPass(curlMat, curlRT);

    // 2. Vorticity confinement
    vorticityMat.uniforms.uVelocity.value = velocityPP.read.texture;
    vorticityMat.uniforms.uCurl.value = curlRT.texture;
    vorticityMat.uniforms.uDt.value = stepDt;
    runQuadPass(vorticityMat, velocityPP.write);
    velocityPP.swap();

    // 3. Divergence
    divergenceMat.uniforms.uVelocity.value = velocityPP.read.texture;
    runQuadPass(divergenceMat, divergenceRT);

    // 4. Jacobi Pressure (5 iterations)
    pressureMat.uniforms.uDivergence.value = divergenceRT.texture;
    for (let i = 0; i < 5; i++) {
      pressureMat.uniforms.uPressure.value = pressurePP.read.texture;
      runQuadPass(pressureMat, pressurePP.write);
      pressurePP.swap();
    }

    // 5. Gradient subtract
    gradSubMat.uniforms.uPressure.value = pressurePP.read.texture;
    gradSubMat.uniforms.uVelocity.value = velocityPP.read.texture;
    runQuadPass(gradSubMat, velocityPP.write);
    velocityPP.swap();

    // 6. Advect velocity (dissipation 0.975)
    advectMat.uniforms.uIsVelocity.value = 1.0;
    advectMat.uniforms.uVelocity.value = velocityPP.read.texture;
    advectMat.uniforms.uSource.value = velocityPP.read.texture;
    advectMat.uniforms.uTexelSize.value.copy(simTexel);
    advectMat.uniforms.uDt.value = stepDt;
    advectMat.uniforms.uDissipation.value = 0.975;
    runQuadPass(advectMat, velocityPP.write);
    velocityPP.swap();

    // 7. Advect density (dissipation 0.965)
    advectMat.uniforms.uIsVelocity.value = 0.0;
    advectMat.uniforms.uVelocity.value = velocityPP.read.texture;
    advectMat.uniforms.uSource.value = densityPP.read.texture;
    advectMat.uniforms.uTexelSize.value.copy(dyeTexel);
    advectMat.uniforms.uDt.value = stepDt;
    advectMat.uniforms.uDissipation.value = 0.965;
    runQuadPass(advectMat, densityPP.write);
    densityPP.swap();
  }

  // -------------------------------------------------------------------------
  // 2. 3D Sculpted Particle Nexus (65,536 desktop / 16,384 mobile)
  // -------------------------------------------------------------------------
  const TEX_SIZE = isMobile() ? 128 : 256;
  const PARTICLE_COUNT = TEX_SIZE * TEX_SIZE;

  const originData = new Float32Array(PARTICLE_COUNT * 4);
  const initPosData = new Float32Array(PARTICLE_COUNT * 4);
  const randomData = new Float32Array(PARTICLE_COUNT * 4);

  const uvPositions = new Float32Array(PARTICLE_COUNT * 3);
  const aOrigin = new Float32Array(PARTICLE_COUNT * 3);
  const aRandom = new Float32Array(PARTICLE_COUNT * 4);

  // Deterministic PRNG for clean, repeatable gallery aesthetics
  let seed = 133791;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const r0 = rand(); // role: main ring / filament / core sparks
    const r1 = rand(); // phase / sparkle
    const r2 = rand(); // accent / size
    const r3 = rand(); // taxonomy cluster bucket 0..6

    const [ox, oy, oz] = sampleNexusPoint(r0, rand(), rand(), rand());
    // Slight organic spread on initial frame that crystallizes smoothly
    const spread = 1.0 + (rand() - 0.5) * 0.24;

    const i4 = i * 4;
    originData[i4] = ox;
    originData[i4 + 1] = oy;
    originData[i4 + 2] = oz;
    originData[i4 + 3] = 0.0;

    initPosData[i4] = ox * spread + (rand() - 0.5) * 0.08;
    initPosData[i4 + 1] = oy * spread + (rand() - 0.5) * 0.08;
    initPosData[i4 + 2] = oz * spread + (rand() - 0.5) * 0.08;
    initPosData[i4 + 3] = 0.0;

    randomData[i4] = r0;
    randomData[i4 + 1] = r1;
    randomData[i4 + 2] = r2;
    randomData[i4 + 3] = r3;

    const col = i % TEX_SIZE;
    const row = Math.floor(i / TEX_SIZE);
    const i3 = i * 3;
    uvPositions[i3] = (col + 0.5) / TEX_SIZE;
    uvPositions[i3 + 1] = (row + 0.5) / TEX_SIZE;
    uvPositions[i3 + 2] = 0;

    aOrigin[i3] = ox;
    aOrigin[i3 + 1] = oy;
    aOrigin[i3 + 2] = oz;

    aRandom[i4] = r0;
    aRandom[i4 + 1] = r1;
    aRandom[i4 + 2] = r2;
    aRandom[i4 + 3] = r3;
  }

  let posPP = null;
  let originTex = null;
  let randomTex = null;
  let simMat = null;

  if (useGPGPU) {
    const makePosRT = () => new THREE.WebGLRenderTarget(TEX_SIZE, TEX_SIZE, {
      type: gpgpuType,
      format: THREE.RGBAFormat,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      depthBuffer: false,
      stencilBuffer: false
    });

    let rtA = makePosRT();
    let rtB = makePosRT();
    posPP = {
      get read() { return rtA; },
      get write() { return rtB; },
      swap() { const tmp = rtA; rtA = rtB; rtB = tmp; },
      dispose() { rtA.dispose(); rtB.dispose(); }
    };

    originTex = new THREE.DataTexture(originData, TEX_SIZE, TEX_SIZE, THREE.RGBAFormat, THREE.FloatType);
    originTex.minFilter = THREE.NearestFilter;
    originTex.magFilter = THREE.NearestFilter;
    originTex.needsUpdate = true;

    randomTex = new THREE.DataTexture(randomData, TEX_SIZE, TEX_SIZE, THREE.RGBAFormat, THREE.FloatType);
    randomTex.minFilter = THREE.NearestFilter;
    randomTex.magFilter = THREE.NearestFilter;
    randomTex.needsUpdate = true;

    const initTex = new THREE.DataTexture(initPosData, TEX_SIZE, TEX_SIZE, THREE.RGBAFormat, THREE.FloatType);
    initTex.minFilter = THREE.NearestFilter;
    initTex.magFilter = THREE.NearestFilter;
    initTex.needsUpdate = true;

    const copyMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: GPGPU_COPY_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: { uSource: { value: initTex } }
    });
    runQuadPass(copyMat, posPP.read);
    runQuadPass(copyMat, posPP.write);
    copyMat.dispose();
    initTex.dispose();

    simMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: GPGPU_SIM_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uPositionTex: { value: posPP.read.texture },
        uOriginTex: { value: originTex },
        uRandomTex: { value: randomTex },
        uFluidVelocity: { value: velocityPP.read.texture },
        uFluidDensity: { value: densityPP.read.texture },
        uModelMatrix: { value: new THREE.Matrix4() },
        uViewProjMatrix: { value: new THREE.Matrix4() },
        uCamRight: { value: new THREE.Vector3(1, 0, 0) },
        uCamUp: { value: new THREE.Vector3(0, 1, 0) },
        uTime: { value: 0 },
        uHz: { value: 1 },
        uMouseStrength: { value: 1.0 },
        uEncoded: { value: fluidEncoded }
      }
    });
  }

  // -------------------------------------------------------------------------
  // 3. Main 3D Scene, Gaze Camera, Points & Orbital Filaments
  // -------------------------------------------------------------------------
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 100);
  const baseCamPos = new THREE.Vector3(-0.75, 0.05, 6.4);
  const lookTarget = new THREE.Vector3(0.15, 0.0, 0.0);

  const updateResponsiveLayout = () => {
    const mobile = isMobile();
    if (mobile) {
      baseCamPos.set(0.0, 0.1, 7.6);
      lookTarget.set(0.0, 0.0, 0.0);
      nexusGroup.position.set(0.0, 0.05, -0.4);
      nexusGroup.scale.set(2.85, 2.85, 3.1);
    } else {
      baseCamPos.set(-0.82, 0.04, 6.2);
      lookTarget.set(0.25, 0.0, 0.0);
      nexusGroup.position.set(0.72, 0.06, -0.6);
      nexusGroup.scale.set(3.45, 3.45, 3.85);
    }
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix();
  };

  const nexusGroup = new THREE.Group();
  nexusGroup.rotation.set(
    THREE.MathUtils.degToRad(-24.0),
    THREE.MathUtils.degToRad(28.0),
    THREE.MathUtils.degToRad(6.5)
  );
  scene.add(nexusGroup);
  updateResponsiveLayout();
  camera.position.copy(baseCamPos);
  camera.lookAt(lookTarget);

  const matcapTex = createProceduralMatcapTexture();

  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute('position', new THREE.BufferAttribute(uvPositions, 3));
  particleGeo.setAttribute('aOrigin', new THREE.BufferAttribute(aOrigin, 3));
  particleGeo.setAttribute('aRandom', new THREE.BufferAttribute(aRandom, 4));
  // Explicit bounding sphere so frustum culling never drops GPGPU points
  particleGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 5.0);

  const particleMat = new THREE.ShaderMaterial({
    vertexShader: PARTICLE_RENDER_VERT,
    fragmentShader: PARTICLE_RENDER_FRAG,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uPositionTex: { value: posPP ? posPP.read.texture : matcapTex },
      uFluidVelocity: { value: velocityPP.read.texture },
      uFluidDensity: { value: densityPP.read.texture },
      uUseGPGPU: { value: useGPGPU ? 1.0 : 0.0 },
      uMatcap: { value: matcapTex },
      uTime: { value: 0 },
      uDpr: { value: getDpr() },
      uPointScale: { value: isMobile() ? 2.8 : 2.15 },
      uLightTheme: { value: 0.0 },
      uPrimaryAccent: { value: new THREE.Color('#a78bfa') },
      uSecondaryAccent: { value: new THREE.Color('#e6c280') },
      uEmphasisCluster: { value: -1.0 },
      uFilterMix: { value: 0.0 },
      uCamRight: { value: new THREE.Vector3(1, 0, 0) },
      uCamUp: { value: new THREE.Vector3(0, 1, 0) },
      uEncoded: { value: fluidEncoded }
    }
  });

  const points = new THREE.Points(particleGeo, particleMat);
  points.frustumCulled = false;
  nexusGroup.add(points);

  // Delicate luminous orbital filament rings around the sculpted veracity nexus
  const filamentGroup = new THREE.Group();
  nexusGroup.add(filamentGroup);
  const filamentMaterials = [];
  const filamentGeometries = [];
  const ringConfigs = [
    { rx: 0.78, ry: 0.66, tiltX: 0.65, tiltY: 0.25, speed: 0.09, color: '#a78bfa', opacity: 0.16 },
    { rx: 0.86, ry: 0.72, tiltX: -0.82, tiltY: 0.55, speed: -0.065, color: '#e6c280', opacity: 0.13 },
    { rx: 0.36, ry: 0.36, tiltX: 0.35, tiltY: -0.75, speed: 0.14, color: '#38bdf8', opacity: 0.11 }
  ];
  const filamentLoops = ringConfigs.map((cfg) => {
    const pts = [];
    const segs = 128;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push(new THREE.Vector3(
        Math.cos(a) * cfg.rx,
        Math.sin(a) * cfg.ry,
        Math.sin(a * 2.0) * 0.06
      ));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: new THREE.Color(cfg.color),
      transparent: true,
      opacity: cfg.opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const loop = new THREE.LineLoop(geo, mat);
    loop.rotation.set(cfg.tiltX, cfg.tiltY, 0);
    filamentGroup.add(loop);
    filamentGeometries.push(geo);
    filamentMaterials.push(mat);
    return { loop, cfg };
  });

  // -------------------------------------------------------------------------
  // 4. Interaction State (Gaze, Fluid Pointer, Filter Chips, Theme)
  // -------------------------------------------------------------------------
  let isActive = true;
  let isDestroyed = false;
  let rafId = null;

  const targetAccentA = new THREE.Color('#a78bfa');
  const targetAccentB = new THREE.Color('#e6c280');
  let targetFilterMix = 0.0;
  let targetLightTheme = 0.0;
  let currentLightTheme = 0.0;

  // Pointer tracking for gaze + fluid splat
  const pointerNorm = { x: 0, y: 0 }; // -1..1
  let prevPx = null;
  let prevPy = null;
  let lastSplatTime = 0;
  const pendingSplats = [];

  const dyeColor = new THREE.Color('#ffffff');

  function pushPointerMove(clientX, clientY) {
    if (!isActive || isDestroyed) return;
    const rect = containerEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const lx = clientX - rect.left;
    const ly = clientY - rect.top;

    // Gaze parallax works gently even near the edges of the hero
    if (ly >= -80 && ly <= rect.height + 80) {
      pointerNorm.x = clamp((lx / rect.width) * 2 - 1, -1, 1);
      pointerNorm.y = clamp((ly / rect.height) * 2 - 1, -1, 1);
    }

    // Fluid splat inside hero bounds
    if (lx < 0 || lx > rect.width || ly < 0 || ly > rect.height) {
      prevPx = null;
      prevPy = null;
      return;
    }

    const now = performance.now();
    if (prevPx === null || now - lastSplatTime > 65) {
      prevPx = lx;
      prevPy = ly;
      lastSplatTime = now;
      return;
    }

    const dx = lx - prevPx;
    const dy = ly - prevPy;
    const len = Math.hypot(dx, dy);
    if (len > 0.35) {
      const radiusPx = mapClamp(len, 0, 12, 16, 62) * (isMobile() ? 0.85 : 0.65);
      const radiusUv = radiusPx / Math.max(width, height) * 1.45;
      const forceMult = mapClamp(len, 0, 22, 0.45, 2.2);

      const ax = prevPx / rect.width;
      const ay = 1.0 - prevPy / rect.height;
      const bx = lx / rect.width;
      const by = 1.0 - ly / rect.height;

      const vx = clamp((dx / rect.width) * 58.0 * forceMult, -14, 14);
      const vy = clamp((-dy / rect.height) * 58.0 * forceMult, -14, 14);

      pendingSplats.push({ ax, ay, bx, by, vx, vy, radius: clamp(radiusUv, 0.018, 0.085) });
      if (pendingSplats.length > 6) pendingSplats.shift();

      prevPx = lx;
      prevPy = ly;
      lastSplatTime = now;
    }
  }

  const onPointerMove = (e) => pushPointerMove(e.clientX, e.clientY);
  const onTouchStart = (e) => {
    if (e.touches && e.touches.length > 0) {
      prevPx = null;
      prevPy = null;
      pushPointerMove(e.touches[0].clientX, e.touches[0].clientY);
    }
  };
  const onTouchMove = (e) => {
    if (e.touches && e.touches.length > 0) {
      pushPointerMove(e.touches[0].clientX, e.touches[0].clientY);
    }
  };
  const onPointerLeave = () => {
    prevPx = null;
    prevPy = null;
  };

  window.addEventListener('pointermove', onPointerMove, { passive: true });
  containerEl.addEventListener('touchstart', onTouchStart, { passive: true });
  containerEl.addEventListener('touchmove', onTouchMove, { passive: true });
  containerEl.addEventListener('pointerleave', onPointerLeave, { passive: true });

  // -------------------------------------------------------------------------
  // 5. Wire Hero Filter Chips (.hero-tags) & CTA Buttons
  // -------------------------------------------------------------------------
  const cleanups = [];

  function applyTaxonomyPreset(rawKey) {
    const key = resolvePresetKey(rawKey);
    const preset = TAXONOMY_PRESETS[key] || TAXONOMY_PRESETS.all;

    // Also pull exact hex color from manifest.taxonomy if available
    let primaryHex = preset.color;
    if (manifest && Array.isArray(manifest.taxonomy) && preset.id >= 0) {
      const found = manifest.taxonomy.find((t) => t.id === preset.id || t.key === key);
      if (found && found.color) primaryHex = found.color;
    }

    targetAccentA.set(primaryHex);
    targetAccentB.set(preset.secondary);
    particleMat.uniforms.uEmphasisCluster.value = preset.id;
    targetFilterMix = preset.id >= 0 ? 1.0 : 0.0;

    // Trigger a graceful radial fluid swirl impulse on chip switch
    const cx = isMobile() ? 0.5 : 0.62;
    const cy = 0.5;
    pendingSplats.push(
      { ax: cx - 0.07, ay: cy, bx: cx + 0.07, by: cy + 0.04, vx: 5.2, vy: 3.1, radius: 0.065 },
      { ax: cx + 0.07, ay: cy, bx: cx - 0.07, by: cy - 0.04, vx: -5.2, vy: -3.1, radius: 0.065 }
    );
  }

  let activeTagKey = 'all';
  const tagsContainer = containerEl.querySelector('.hero-tags');
  if (tagsContainer) {
    const onTagsClick = (e) => {
      const chip = e.target.closest('button, [data-tag], [data-taxonomy], [data-filter], .hero-tag, .tag-chip, .chip');
      if (!chip || !tagsContainer.contains(chip)) return;

      const allChips = tagsContainer.querySelectorAll('button, [data-tag], [data-taxonomy], [data-filter], .hero-tag, .tag-chip, .chip');
      const rawKey = chip.dataset.taxonomy ?? chip.dataset.tag ?? chip.dataset.filter ?? chip.textContent;
      const resolved = resolvePresetKey(rawKey);
      const isAlreadyActive = chip.classList.contains('is-active') || chip.classList.contains('active');

      allChips.forEach((c) => {
        c.classList.remove('active', 'is-active');
        c.setAttribute('aria-pressed', 'false');
      });

      if (isAlreadyActive && resolved !== 'all') {
        activeTagKey = 'all';
        applyTaxonomyPreset('all');
      } else {
        chip.classList.add('active', 'is-active');
        chip.setAttribute('aria-pressed', 'true');
        activeTagKey = resolved;
        applyTaxonomyPreset(rawKey);
      }
    };
    tagsContainer.addEventListener('click', onTagsClick);
    cleanups.push(() => tagsContainer.removeEventListener('click', onTagsClick));
  }

  const exploreBtns = containerEl.querySelectorAll(
    '#hero-launch-graph, [data-action="explore-graph"], #btn-explore-graph, .btn-explore-graph'
  );
  exploreBtns.forEach((btn) => {
    const handler = (e) => {
      if (onExploreGraph) {
        e.preventDefault();
        onExploreGraph();
      }
    };
    btn.addEventListener('click', handler);
    cleanups.push(() => btn.removeEventListener('click', handler));
  });

  const scrollAct2Btns = containerEl.querySelectorAll(
    '#hero-scroll-cue, [data-action="scroll-act2"], #btn-scroll-act2, .btn-scroll-act2'
  );
  scrollAct2Btns.forEach((btn) => {
    const handler = (e) => {
      if (onScrollToAct2) {
        e.preventDefault();
        onScrollToAct2();
      }
    };
    btn.addEventListener('click', handler);
    cleanups.push(() => btn.removeEventListener('click', handler));
  });

  // -------------------------------------------------------------------------
  // 6. Resize & Theme API
  // -------------------------------------------------------------------------
  function resize() {
    if (isDestroyed) return;
    const sz = getSize();
    width = sz.width;
    height = sz.height;
    const dpr = getDpr();
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    particleMat.uniforms.uDpr.value = dpr;
    particleMat.uniforms.uPointScale.value = isMobile() ? 2.75 : 2.15;
    splatMat.uniforms.uAspect.value = width / Math.max(1, height);
    updateResponsiveLayout();
  }

  let resizeObserver = null;
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => resize());
    resizeObserver.observe(containerEl);
  }
  window.addEventListener('resize', resize, { passive: true });

  function setTheme(theme) {
    const isLight = theme === 'light';
    targetLightTheme = isLight ? 1.0 : 0.0;
    particleMat.blending = isLight ? THREE.NormalBlending : THREE.AdditiveBlending;
    particleMat.needsUpdate = true;

    filamentMaterials.forEach((mat, idx) => {
      mat.blending = isLight ? THREE.NormalBlending : THREE.AdditiveBlending;
      if (isLight) {
        mat.color.set(idx === 0 ? '#4338ca' : idx === 1 ? '#9a6a2a' : '#0e7490');
        mat.opacity = idx === 0 ? 0.22 : 0.16;
      } else {
        mat.color.set(ringConfigs[idx].color);
        mat.opacity = ringConfigs[idx].opacity;
      }
      mat.needsUpdate = true;
    });
  }

  // Sync initial theme from document root if present
  if (document.documentElement.getAttribute('data-theme') === 'light') {
    setTheme('light');
    currentLightTheme = 1.0;
    particleMat.uniforms.uLightTheme.value = 1.0;
    fluidVeilMat.uniforms.uLightTheme.value = 1.0;
  }

  // -------------------------------------------------------------------------
  // 7. Main Render Loop
  // -------------------------------------------------------------------------
  const tmpTargetCam = new THREE.Vector3();
  const viewProjMatrix = new THREE.Matrix4();
  const camRight = new THREE.Vector3();
  const camUp = new THREE.Vector3();
  const camForward = new THREE.Vector3();

  let elapsed = 0;
  let lastNow = performance.now();
  let ambientPhase = 0;

  function renderFrame(now) {
    if (isDestroyed || !isActive) {
      rafId = null;
      return;
    }
    rafId = requestAnimationFrame(renderFrame);

    const dt = Math.min((now - lastNow) * 0.001, 0.05);
    lastNow = now;
    elapsed += dt;
    const hz = clamp(dt * 60, 0.2, 2.2);

    // Smoothly interpolate theme & taxonomy accent colors
    currentLightTheme += (targetLightTheme - currentLightTheme) * 0.09;
    particleMat.uniforms.uLightTheme.value = currentLightTheme;
    fluidVeilMat.uniforms.uLightTheme.value = currentLightTheme;

    particleMat.uniforms.uPrimaryAccent.value.lerp(targetAccentA, 0.07);
    particleMat.uniforms.uSecondaryAccent.value.lerp(targetAccentB, 0.07);
    particleMat.uniforms.uFilterMix.value += (targetFilterMix - particleMat.uniforms.uFilterMix.value) * 0.07;

    fluidVeilMat.uniforms.uAccentA.value.copy(particleMat.uniforms.uPrimaryAccent.value);
    fluidVeilMat.uniforms.uAccentB.value.copy(particleMat.uniforms.uSecondaryAccent.value);

    // Update dye splat color
    dyeColor.copy(particleMat.uniforms.uPrimaryAccent.value).lerp(new THREE.Color('#ffffff'), 0.45);

    // Apply queued pointer fluid splats
    while (pendingSplats.length > 0) {
      const s = pendingSplats.shift();
      splatFluid(s.ax, s.ay, s.bx, s.by, s.vx, s.vy, s.radius, dyeColor);
    }

    // Subtle organic ambient fluid eddy when cursor is idle
    if (now - lastSplatTime > 1200) {
      ambientPhase += dt * 0.65;
      const cx = (isMobile() ? 0.5 : 0.60) + Math.cos(ambientPhase) * 0.12;
      const cy = 0.5 + Math.sin(ambientPhase * 1.3) * 0.11;
      const vx = -Math.sin(ambientPhase) * 0.85;
      const vy = Math.cos(ambientPhase * 1.3) * 0.85;
      splatFluid(cx, cy, cx + vx * 0.004, cy + vy * 0.004, vx, vy, 0.045, dyeColor.clone().multiplyScalar(0.18));
    }

    // Step 2D GPU Navier-Stokes fluid
    stepFluid(dt);

    // Gaze camera parallax (lerp 0.05)
    tmpTargetCam.set(
      baseCamPos.x - pointerNorm.x * 0.85,
      baseCamPos.y + pointerNorm.y * 0.65,
      baseCamPos.z
    );
    camera.position.lerp(tmpTargetCam, 0.05);
    camera.lookAt(lookTarget);
    camera.updateMatrixWorld();

    // Extract camera right & up basis vectors for 2D-fluid -> 3D-space projection
    camera.matrixWorld.extractBasis(camRight, camUp, camForward);

    // Slow sculptural rotation of the nexus & orbital filaments
    nexusGroup.rotation.y = THREE.MathUtils.degToRad(28.0) + elapsed * 0.085;
    nexusGroup.rotation.x = THREE.MathUtils.degToRad(-24.0) + Math.sin(elapsed * 0.22) * 0.08;
    nexusGroup.updateMatrixWorld();

    for (let i = 0; i < filamentLoops.length; i++) {
      const item = filamentLoops[i];
      item.loop.rotation.z += item.cfg.speed * dt;
    }

    // Step 3D GPGPU particle position simulation
    if (useGPGPU && simMat && posPP) {
      viewProjMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      simMat.uniforms.uPositionTex.value = posPP.read.texture;
      simMat.uniforms.uFluidVelocity.value = velocityPP.read.texture;
      simMat.uniforms.uFluidDensity.value = densityPP.read.texture;
      simMat.uniforms.uModelMatrix.value.copy(nexusGroup.matrixWorld);
      simMat.uniforms.uViewProjMatrix.value.copy(viewProjMatrix);
      simMat.uniforms.uCamRight.value.copy(camRight);
      simMat.uniforms.uCamUp.value.copy(camUp);
      simMat.uniforms.uTime.value = elapsed;
      simMat.uniforms.uHz.value = hz;
      runQuadPass(simMat, posPP.write);
      posPP.swap();
      particleMat.uniforms.uPositionTex.value = posPP.read.texture;
    }

    // Update particle render uniforms
    particleMat.uniforms.uFluidVelocity.value = velocityPP.read.texture;
    particleMat.uniforms.uFluidDensity.value = densityPP.read.texture;
    particleMat.uniforms.uCamRight.value.copy(camRight);
    particleMat.uniforms.uCamUp.value.copy(camUp);
    particleMat.uniforms.uTime.value = elapsed;

    // Render to screen: clear -> subtle fluid veil -> sculpted 3D particle nexus
    renderer.setRenderTarget(null);
    renderer.clear(true, true, false);

    fluidVeilMat.uniforms.uDensity.value = densityPP.read.texture;
    quadMesh.material = fluidVeilMat;
    renderer.render(quadScene, quadCamera);

    renderer.render(scene, camera);
  }

  function setActive(active) {
    const next = Boolean(active);
    if (next === isActive) return;
    isActive = next;
    if (isActive && !isDestroyed && rafId === null) {
      lastNow = performance.now();
      rafId = requestAnimationFrame(renderFrame);
    } else if (!isActive && rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  // Handle WebGL context loss gracefully
  const onContextLost = (e) => {
    e.preventDefault();
    setActive(false);
  };
  const onContextRestored = () => {
    if (!isDestroyed) setActive(true);
  };
  canvas.addEventListener('webglcontextlost', onContextLost, false);
  canvas.addEventListener('webglcontextrestored', onContextRestored, false);

  // Start rendering
  lastNow = performance.now();
  rafId = requestAnimationFrame(renderFrame);

  function destroy() {
    if (isDestroyed) return;
    isDestroyed = true;
    isActive = false;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }

    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('resize', resize);
    containerEl.removeEventListener('touchstart', onTouchStart);
    containerEl.removeEventListener('touchmove', onTouchMove);
    containerEl.removeEventListener('pointerleave', onPointerLeave);
    canvas.removeEventListener('webglcontextlost', onContextLost);
    canvas.removeEventListener('webglcontextrestored', onContextRestored);
    if (resizeObserver) resizeObserver.disconnect();
    cleanups.forEach((fn) => fn());

    velocityPP.dispose();
    densityPP.dispose();
    pressurePP.dispose();
    curlRT.dispose();
    divergenceRT.dispose();

    if (posPP) posPP.dispose();
    if (originTex) originTex.dispose();
    if (randomTex) randomTex.dispose();
    if (simMat) simMat.dispose();

    splatMat.dispose();
    curlMat.dispose();
    vorticityMat.dispose();
    divergenceMat.dispose();
    pressureMat.dispose();
    gradSubMat.dispose();
    advectMat.dispose();
    fluidVeilMat.dispose();
    quadGeo.dispose();

    matcapTex.dispose();
    particleGeo.dispose();
    particleMat.dispose();
    filamentGeometries.forEach((g) => g.dispose());
    filamentMaterials.forEach((m) => m.dispose());

    renderer.dispose();
    if (createdCanvas && canvas.parentNode) {
      canvas.parentNode.removeChild(canvas);
    }
  }

  return { setTheme, setActive, resize, destroy };
}
