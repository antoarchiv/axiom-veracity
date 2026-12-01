import * as THREE from 'three';

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const approach = (cur, goal, rate, dt) => cur + (goal - cur) * (1 - Math.exp(-rate * dt));
const mod = (a, n) => ((a % n) + n) % n;

/* ---------- Cubic-Bezier Easing Solver ---------- */
function cubicBezier(x1, y1, x2, y2) {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sampleX = (t) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t) => ((ay * t + by) * t + cy) * t;
  const sampleDX = (t) => (3 * ax * t + 2 * bx) * t + cx;

  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i++) {
      const dx = sampleDX(t);
      if (Math.abs(dx) < 1e-6) break;
      const err = sampleX(t) - x;
      if (Math.abs(err) < 1e-6) break;
      t = clamp(t - err / dx, 0, 1);
    }
    let lo = 0;
    let hi = 1;
    if (Math.abs(sampleX(t) - x) > 1e-4) {
      t = x;
      for (let i = 0; i < 12; i++) {
        const sx = sampleX(t);
        if (Math.abs(sx - x) < 1e-5) break;
        if (sx < x) lo = t;
        else hi = t;
        t = 0.5 * (lo + hi);
      }
    }
    return sampleY(t);
  };
}

const EASE_STEP = cubicBezier(0.45, 0, 0.12, 1);
const EASE_OPEN = cubicBezier(0.25, 1, 0.5, 1);
const EASE_ROLL = cubicBezier(0.86, 0, 0.07, 1);
const EASE_CLOSE = cubicBezier(0.65, 0.04, 0.4, 1);
const EASE_SOAK = cubicBezier(0.22, 0.24, 0.6, 0.84);

/* ---------- Curated Editorial Print Proportions (12 prints in 1440x900 base units) ---------- */
const PRINT_LAYOUTS = [
  { w: 236, h: 364, gap: 68, border: false, placeholder: '#201e2b' },
  { w: 308, h: 420, gap: 54, border: false, placeholder: '#1b242c' },
  { w: 256, h: 348, gap: 38, border: false, placeholder: '#272030' },
  { w: 248, h: 382, gap: 46, border: true,  placeholder: '#2b2434' },
  { w: 274, h: 368, gap: 64, border: false, placeholder: '#1f1d28' },
  { w: 250, h: 400, gap: 50, border: false, placeholder: '#252130' },
  { w: 360, h: 386, gap: 52, border: false, placeholder: '#221e2b' },
  { w: 320, h: 356, gap: 48, border: false, placeholder: '#1e222b' },
  { w: 352, h: 410, gap: 50, border: false, placeholder: '#2d2333' },
  { w: 324, h: 378, gap: 52, border: true,  placeholder: '#25212c' },
  { w: 364, h: 398, gap: 50, border: false, placeholder: '#241e2e' },
  { w: 314, h: 366, gap: 54, border: false, placeholder: '#271d28' },
];

/* ---------- Theme Palettes (synced with css/tokens.css) ---------- */
const PALETTES = {
  dark: {
    bg: new THREE.Color('#050508'),
    ink: new THREE.Color('#f2f1ed'),
    muted: new THREE.Color('#7e8090'),
    dot: new THREE.Color('#3b3d52'),
    paperBorder: new THREE.Color('#ece8e1'),
    backMix: 0.30,
    backLift: 0.065,
  },
  light: {
    bg: new THREE.Color('#f6f3ee'),
    ink: new THREE.Color('#16141a'),
    muted: new THREE.Color('#6b6675'),
    dot: new THREE.Color('#c8c1b6'),
    paperBorder: new THREE.Color('#fbf9f5'),
    backMix: 0.68,
    backLift: 0.015,
  },
};

/* ---------- GLSL Shaders: Hanging Print + Paper Physics + Ink-Soak Crossfade ---------- */
const PRINT_VS = /* glsl */ `
uniform float uCentreX;
uniform float uWidth;
uniform float uHeight;
uniform float uCurv;
uniform float uRadius;
uniform float uSway;
uniform float uFlare;
uniform float uHemLift;

varying vec2 vUv;
varying vec3 vNormalW;

void main() {
  // PlaneGeometry uv.y goes 1 at top -> 0 at bottom; convert to v = 0 at top rail, 1 at hem
  float u = uv.x;
  float v = 1.0 - uv.y;
  vUv = vec2(u, v);

  float loose = pow(max(v, 0.0), 1.7);
  float s = uCentreX + (u - 0.5) * uWidth + uSway * loose;

  vec3 railPos;
  vec3 outNorm;
  vec3 tanU;
  if (uCurv < 1e-6) {
    railPos = vec3(s, 0.0, uRadius);
    outNorm = vec3(0.0, 0.0, 1.0);
    tanU = vec3(1.0, 0.0, 0.0);
  } else {
    float a = uCurv * s;
    float sh = sin(0.5 * a);
    railPos = vec3(sin(a) / uCurv, 0.0, uRadius - (2.0 * sh * sh) / uCurv);
    outNorm = vec3(sin(a), 0.0, cos(a));
    tanU = vec3(cos(a), 0.0, -sin(a));
  }

  vec3 pos = railPos + outNorm * (uFlare * loose);
  pos.y = -uHeight * v + uHemLift * v * v;

  // Analytical bent-paper surface normal
  float dLoose = 1.7 * pow(max(v, 0.001), 0.7);
  vec3 tanV = tanU * (uSway * dLoose) + outNorm * (uFlare * dLoose) + vec3(0.0, -uHeight + 2.0 * uHemLift * v, 0.0);
  vNormalW = normalize(cross(tanV, tanU));

  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`;

const PRINT_FS = /* glsl */ `
uniform sampler2D uMap;
uniform sampler2D uPrevMap;
uniform vec2 uCover;
uniform vec2 uPrevCover;
uniform float uReady;
uniform float uPrevReady;
uniform vec3 uPlaceholder;
uniform float uRoll;
uniform float uBorder;
uniform float uAspect;
uniform vec3 uBgColor;
uniform vec3 uBorderColor;
uniform float uBackMix;
uniform float uBackLift;
uniform float uHover;

// Ink-soak liquid crossfade uniforms
uniform float uSoakActive;
uniform float uSoakE;
uniform float uSoakFront;
uniform float uSoakElapsed;
uniform vec2 uSoakOrigin;
uniform float uScreenHeight;
uniform float uTime;

varying vec2 vUv;
varying vec3 vNormalW;

vec3 samplePhoto(sampler2D tex, vec2 cover, float ready, vec2 uv) {
  if (ready < 0.5) return uPlaceholder;
  vec2 cuv = (uv - 0.5) * cover + 0.5;
  // Flip Y because v=0 is top and WebGL Texture flipY=true has t=1 at top
  vec2 glUv = vec2(cuv.x, 1.0 - cuv.y);
  return texture2D(tex, clamp(glUv, 0.002, 0.998)).rgb;
}

vec3 samplePhotoBlurred(sampler2D tex, vec2 cover, float ready, vec2 uv, float spreadPx, float aspect) {
  if (ready < 0.5) return uPlaceholder;
  if (spreadPx <= 1.02) return samplePhoto(tex, cover, ready, uv);

  float radPx = 0.62 * (spreadPx - 1.0);
  vec2 pxToUv = vec2(1.0 / max(uScreenHeight * aspect, 1.0), 1.0 / max(uScreenHeight, 1.0));
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 10; i++) {
    float fi = float(i);
    float r = sqrt((fi + 0.5) / 10.0) * radPx;
    float th = fi * 2.39996323;
    vec2 off = vec2(cos(th), sin(th)) * r * pxToUv;
    acc += samplePhoto(tex, cover, ready, uv + off);
  }
  return acc * 0.1;
}

void main() {
  // Roll-up curtain discard from bottom hem upward into the rail
  if (vUv.y > 1.0 - uRoll) discard;

  vec2 uv = vUv;
  bool isBack = !gl_FrontFacing;
  if (isBack) uv.x = 1.0 - uv.x;

  // Optional archival paper border (6.2% width on sides/top, 1.55x at bottom)
  float insidePhoto = 1.0;
  vec2 photoUv = uv;
  if (uBorder > 0.5) {
    float side = 0.062;
    float top = side * uAspect;
    float bot = top * 1.55;
    vec2 pMin = vec2(side, top);
    vec2 pMax = vec2(1.0 - side, 1.0 - bot);
    vec2 fw = max(fwidth(uv), vec2(0.001));
    float ix = smoothstep(pMin.x - fw.x, pMin.x + fw.x, uv.x) * (1.0 - smoothstep(pMax.x - fw.x, pMax.x + fw.x, uv.x));
    float iy = smoothstep(pMin.y - fw.y, pMin.y + fw.y, uv.y) * (1.0 - smoothstep(pMax.y - fw.y, pMax.y + fw.y, uv.y));
    insidePhoto = ix * iy;
    photoUv = clamp((uv - pMin) / max(pMax - pMin, vec2(0.001)), 0.0, 1.0);
  }

  vec3 photoCol;
  if (uSoakActive > 0.5 && !isBack) {
    // Organic radial Ink-Soak Crossfade expanding from thumbnail origin
    vec2 pCoord = vec2(photoUv.x * uAspect, photoUv.y);
    vec2 rel = pCoord - uSoakOrigin;
    float dist = length(rel);
    float ang = atan(rel.y, rel.x);
    float wave = 0.03 * (1.0 - 0.7 * uSoakE);
    float d = dist - uSoakFront - wave * sin(3.0 * ang + uTime * 0.7);

    float ahead = 1.0 - smoothstep(0.0, 0.50, max(d, 0.0));
    float behind = 1.0 - smoothstep(0.0, 0.34, max(-d, 0.0));
    float wBase = d >= 0.0 ? ahead : behind;
    float wetness = wBase * wBase * smoothstep(0.0, 0.14, uSoakElapsed);

    // Push both photos gently outward along the wet front
    vec2 radDir = dist > 0.0001 ? rel / dist : vec2(0.0, -1.0);
    vec2 pushUv = vec2(radDir.x / max(uAspect, 0.1), radDir.y) * (wetness * 0.02);

    float spread = 1.0 + (pow(2.0, 3.7 * wetness) - 1.0) * (uScreenHeight / 600.0);
    vec3 newCol = samplePhotoBlurred(uMap, uCover, uReady, photoUv - pushUv, spread, uAspect);
    vec3 oldCol = samplePhotoBlurred(uPrevMap, uPrevCover, uPrevReady, photoUv - pushUv, spread, uAspect);

    float oldShare = smoothstep(-0.26, 0.26, d);
    photoCol = mix(newCol, oldCol, oldShare);
    // Subtle wet ink sheen along the wavefront
    photoCol *= 1.0 - wetness * 0.045;
  } else {
    photoCol = samplePhoto(uMap, uCover, uReady, photoUv);
  }

  vec3 col = mix(uBorderColor, photoCol, insidePhoto);

  // Paper directional lighting
  vec3 N = normalize(vNormalW);
  if (isBack) N = -N;
  vec3 L = normalize(vec3(-0.45, 0.35, 0.82));
  float shade = 0.90 + 0.12 * dot(N, L);
  col *= shade;

  if (isBack) {
    // Translucent paper back-face: faint mirrored bleed-through mixed toward page backdrop
    col = mix(col, uBgColor, uBackMix) + vec3(uBackLift);
  } else if (uHover > 0.001) {
    // Subtle hover brightness lift on front-facing print
    col *= 1.0 + uHover * 0.06;
  }

  gl_FragColor = vec4(col, 1.0);
}
`;

/* ---------- GLSL Shaders: Dotted Circular Rail (1 draw call!) ---------- */
const RAIL_VS = /* glsl */ `
attribute vec3 aDotData; // x = local arc pos (s), y = shear, z = fade (0..1)
varying float vFade;

uniform float uCurv;
uniform float uRadius;
uniform float uDotY;

void main() {
  vFade = aDotData.z;
  // position.xy is unit 10-gon vertex in [-r..r]
  float s = aDotData.x + position.x + max(position.y, 0.0) * aDotData.y;
  float y = uDotY + position.y;

  vec3 p;
  if (uCurv < 1e-6) {
    p = vec3(s, y, uRadius);
  } else {
    float a = uCurv * s;
    float sh = sin(0.5 * a);
    p = vec3(sin(a) / uCurv, y, uRadius - (2.0 * sh * sh) / uCurv);
  }
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

const RAIL_FS = /* glsl */ `
uniform vec3 uDotColor;
uniform vec3 uBgColor;
varying float vFade;

void main() {
  vec3 col = mix(uDotColor, uBgColor, clamp(vFade, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0 - clamp(vFade * 0.85, 0.0, 0.85));
}
`;

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function makePlaceholderTexture(hex) {
  const c = new THREE.Color(hex || '#22202b');
  const data = new Uint8Array([
    Math.round(c.r * 255),
    Math.round(c.g * 255),
    Math.round(c.b * 255),
    255,
  ]);
  const tex = new THREE.DataTexture(data, 1, 1);
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeFallbackCardTexture(cluster) {
  const cvs = document.createElement('canvas');
  cvs.width = 480;
  cvs.height = 640;
  const ctx = cvs.getContext('2d');
  ctx.fillStyle = '#171622';
  ctx.fillRect(0, 0, 480, 640);
  ctx.strokeStyle = 'rgba(167,139,250,0.28)';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, 432, 592);
  ctx.fillStyle = '#a78bfa';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillText(String(cluster.clusterId || 'CLUSTER'), 44, 88);
  ctx.fillStyle = '#f2f1ed';
  ctx.font = '600 24px "Inter Tight", sans-serif';
  ctx.fillText(String(cluster.title || 'Visual Reuse Frame').slice(0, 28), 44, 134);
  ctx.fillStyle = '#7e8090';
  ctx.font = '400 16px "JetBrains Mono", monospace';
  ctx.fillText(`Δ ${cluster.avgHamming ?? 0} BITS · ${cluster.count ?? 1} FRAMES`, 44, 584);
  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.NoColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

export function initPrintRing(containerEl, { clusters = [], onInspectInGraph } = {}) {
  if (!containerEl) {
    return {
      setTheme() {},
      setActive() {},
      resize() {},
      destroy() {},
    };
  }

  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
  const itemsData = (clusters || []).slice(0, 12);
  const N = itemsData.length;
  if (N === 0) {
    return { setTheme() {}, setActive() {}, resize() {}, destroy() {} };
  }

  let active = true;
  let destroyed = false;
  let rafId = 0;
  let lastFrameTime = performance.now() * 0.001;
  let needsRender = true;

  /* ---------- DOM Resolution (aligns with index.html + graceful fallbacks) ---------- */
  const q = (sel, id) => containerEl.querySelector(sel) || (id ? document.getElementById(id) : null);

  const stageEl = q('#ring-stage, .ring-stage', 'ring-stage') || containerEl;
  let canvas = stageEl.querySelector('#ring-canvas, #ring-gl, canvas');
  let createdCanvas = false;
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'ring-canvas';
    canvas.className = 'act-canvas';
    stageEl.appendChild(canvas);
    createdCanvas = true;
  }
  canvas.tabIndex = 0;

  let numbersEl = q('#ring-numbers, .ring-numbers', 'ring-numbers');
  let createdNumbers = false;
  if (!numbersEl) {
    numbersEl = document.createElement('div');
    numbersEl.id = 'ring-numbers';
    numbersEl.className = 'ring-numbers';
    numbersEl.setAttribute('aria-hidden', 'true');
    stageEl.appendChild(numbersEl);
    createdNumbers = true;
  }

  const frontBtn = q('#ring-front, [data-ring-action="front"]', 'ring-front');
  const prevBtn = q('#ring-prev, [data-ring-action="prev"]', 'ring-prev');
  const nextBtn = q('#ring-next, [data-ring-action="next"]', 'ring-next');

  const captionIndexEl = q('#ring-caption-index, .ring-caption__index', 'ring-caption-index');
  const captionTitleEl = q('#ring-caption-title, .ring-caption__title', 'ring-caption-title');
  const captionMetaEl = q('#ring-caption-meta, .ring-caption__meta', 'ring-caption-meta');

  const projectEl = q('#ring-project, .ring-project', 'ring-project');
  // Wrap direct children of #ring-project in .ring-project__col so narrative.css right-column layout activates
  let projectCol = projectEl ? projectEl.querySelector('.ring-project__col') : null;
  if (projectEl && !projectCol) {
    projectCol = document.createElement('div');
    projectCol.className = 'ring-project__col';
    projectCol.style.pointerEvents = 'auto';
    while (projectEl.firstChild) {
      projectCol.appendChild(projectEl.firstChild);
    }
    projectEl.appendChild(projectCol);
    // Keep outer overlay non-blocking so the left enlarged print remains draggable/clickable
    projectEl.style.pointerEvents = 'none';
  }

  const kickerEl = q('#ring-project-kicker, .ring-project__kicker, .ring-project__no', 'ring-project-kicker');
  const titleEl = q('#ring-project-title, .ring-project__title', 'ring-project-title');
  const factsEl = q('#ring-project-facts, .ring-project__facts', 'ring-project-facts');
  const notesEl = q('#ring-project-notes, .ring-project__notes, .ring-project__note', 'ring-project-notes');
  const openGraphBtn = q('#ring-open-graph, .ring-graph-btn', 'ring-open-graph');
  const thumbsEl = q('#ring-thumbs, .ring-thumbs', 'ring-thumbs');

  if (kickerEl) kickerEl.classList.add('ring-project__no');
  if (notesEl) notesEl.classList.add('ring-project__note');

  // Ensure live sibling diff readout + actions row (Open in 3D Graph + RETURN TO RING)
  const colTarget = projectCol || projectEl;
  let diffEl = colTarget ? colTarget.querySelector('#ring-project-diff, .ring-diff') : null;
  let createdDiff = false;
  if (colTarget && !diffEl) {
    diffEl = document.createElement('div');
    diffEl.id = 'ring-project-diff';
    diffEl.className = 'ring-diff';
    diffEl.style.cssText =
      'margin:14px 0 16px;padding:12px 14px;border-radius:10px;' +
      'border:1px solid var(--line, rgba(242,241,237,0.14));' +
      'background:var(--chip-bg, rgba(242,241,237,0.05));' +
      'font-size:12px;line-height:1.45;';
    if (openGraphBtn && openGraphBtn.parentNode === colTarget) {
      colTarget.insertBefore(diffEl, openGraphBtn);
    } else {
      colTarget.appendChild(diffEl);
    }
    createdDiff = true;
  }

  let actionsEl = colTarget ? colTarget.querySelector('.ring-project__actions') : null;
  let returnBtn = colTarget ? colTarget.querySelector('.ring-back-btn, .ring-return-btn') : null;
  let createdReturn = false;
  if (colTarget && !returnBtn) {
    if (!actionsEl) {
      actionsEl = document.createElement('div');
      actionsEl.className = 'ring-project__actions';
      colTarget.appendChild(actionsEl);
    }
    if (openGraphBtn && openGraphBtn.parentNode === colTarget) {
      openGraphBtn.classList.add('ring-graph-btn');
      actionsEl.appendChild(openGraphBtn);
    }
    returnBtn = document.createElement('button');
    returnBtn.type = 'button';
    returnBtn.className = 'ring-back-btn';
    returnBtn.setAttribute('data-ring-close', '');
    returnBtn.textContent = 'RETURN TO RING';
    actionsEl.appendChild(returnBtn);
    createdReturn = true;
  }

  if (projectEl) {
    projectEl.inert = true;
    projectEl.setAttribute('aria-hidden', 'true');
  }
  if (thumbsEl) {
    thumbsEl.inert = true;
  }

  /* ---------- WebGL Renderer & Scene ---------- */
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 20, 16000);
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);

  let themeName = (document.documentElement.dataset.theme || 'dark') === 'light' ? 'light' : 'dark';
  let palette = PALETTES[themeName];

  /* ---------- Texture Cache (Shared across prints & sibling variants) ---------- */
  const textureCache = new Map();

  function loadTexture(url, fallbackCluster, onReady) {
    if (!url) return null;
    const existing = textureCache.get(url);
    if (existing) {
      if (existing.loaded && onReady) onReady(existing.tex, existing.aspect);
      else if (onReady) existing.callbacks.push(onReady);
      return existing.tex;
    }
    const entry = { tex: null, aspect: 1, loaded: false, callbacks: onReady ? [onReady] : [] };
    textureCache.set(url, entry);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      if (destroyed) return;
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.NoColorSpace;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = maxAniso;
      tex.generateMipmaps = true;
      tex.needsUpdate = true;
      entry.tex = tex;
      entry.aspect = (img.naturalWidth || 1) / (img.naturalHeight || 1);
      entry.loaded = true;
      for (const cb of entry.callbacks) cb(tex, entry.aspect);
      entry.callbacks.length = 0;
      needsRender = true;
    };
    img.onerror = () => {
      if (destroyed) return;
      const fb = makeFallbackCardTexture(fallbackCluster || {});
      entry.tex = fb;
      entry.aspect = 480 / 640;
      entry.loaded = true;
      for (const cb of entry.callbacks) cb(fb, entry.aspect);
      entry.callbacks.length = 0;
      needsRender = true;
    };
    img.src = url;
    return null;
  }

  function coverVec(imgAspect, boxAspect) {
    return imgAspect > boxAspect
      ? new THREE.Vector2(boxAspect / imgAspect, 1)
      : new THREE.Vector2(1, imgAspect / boxAspect);
  }

  /* ---------- Build 12 Hanging Prints ---------- */
  const sharedPrintGeo = new THREE.PlaneGeometry(1, 1, 12, 14);
  numbersEl.innerHTML = '';

  const prints = itemsData.map((cluster, i) => {
    const spec = PRINT_LAYOUTS[i % PRINT_LAYOUTS.length];
    const placeholderTex = makePlaceholderTexture(spec.placeholder);
    const boxAspect = spec.w / spec.h;

    const mat = new THREE.ShaderMaterial({
      vertexShader: PRINT_VS,
      fragmentShader: PRINT_FS,
      side: THREE.DoubleSide,
      uniforms: {
        uCentreX: { value: 0 },
        uWidth: { value: spec.w },
        uHeight: { value: spec.h },
        uCurv: { value: 0.001 },
        uRadius: { value: 700 },
        uSway: { value: 0 },
        uFlare: { value: 0 },
        uHemLift: { value: 0 },

        uMap: { value: placeholderTex },
        uPrevMap: { value: placeholderTex },
        uCover: { value: new THREE.Vector2(1, 1) },
        uPrevCover: { value: new THREE.Vector2(1, 1) },
        uReady: { value: 0 },
        uPrevReady: { value: 0 },
        uPlaceholder: { value: new THREE.Color(spec.placeholder) },
        uRoll: { value: 0 },
        uBorder: { value: spec.border ? 1 : 0 },
        uAspect: { value: boxAspect },
        uBgColor: { value: palette.bg.clone() },
        uBorderColor: { value: palette.paperBorder.clone() },
        uBackMix: { value: palette.backMix },
        uBackLift: { value: palette.backLift },
        uHover: { value: 0 },

        uSoakActive: { value: 0 },
        uSoakE: { value: 0 },
        uSoakFront: { value: 0 },
        uSoakElapsed: { value: 0 },
        uSoakOrigin: { value: new THREE.Vector2(0.5, 1.1) },
        uScreenHeight: { value: spec.h },
        uTime: { value: 0 },
      },
    });

    const mesh = new THREE.Mesh(sharedPrintGeo, mat);
    mesh.frustumCulled = false;
    scene.add(mesh);

    const numSpan = document.createElement('span');
    numSpan.className = 'ring-num';
    numSpan.textContent = String(i + 1).padStart(2, '0');
    numbersEl.appendChild(numSpan);

    const pObj = {
      i,
      cluster,
      spec,
      mat,
      mesh,
      numSpan,
      placeholderTex,
      leadTex: null,
      leadAspect: 1,
      activeTex: null,
      activeAspect: 1,
      activeUrl: cluster.lead?.image || '',
      // Scaled layout
      w: spec.w,
      h: spec.h,
      gap: spec.gap,
      centerS: 0,
      // Paper physics state
      sway: 0,
      swayVel: 0,
      flare: 0,
      flareVel: 0,
      drawnSway: 0,
      drawnFlare: 0,
      hemLift: 0,
      // Roll & visibility
      ownRoll: 0,
      effectiveRoll: 0,
      angle: 0,
      relS: 0,
      depth: 0,
      hidden: 0,
      hover: 0,
      hoverTarget: 0,
      // Cached projected quad for hit-testing & occlusion
      screenBox: null,
    };

    if (pObj.activeUrl) {
      loadTexture(pObj.activeUrl, cluster, (tex, aspect) => {
        pObj.leadTex = tex;
        pObj.leadAspect = aspect;
        if (pObj.activeUrl === (cluster.lead?.image || '')) {
          pObj.activeTex = tex;
          pObj.activeAspect = aspect;
          mat.uniforms.uMap.value = tex;
          mat.uniforms.uCover.value.copy(coverVec(aspect, pObj.w / pObj.h));
          mat.uniforms.uReady.value = 1;
        }
      });
    }

    return pObj;
  });

  /* ---------- Build Dotted Circular Rail Mesh (10-gon dots) & Front Hollow Marker ---------- */
  const DOT_SIDES = 10;
  let railDots = [];
  let railGeo = null;
  let railMat = new THREE.ShaderMaterial({
    vertexShader: RAIL_VS,
    fragmentShader: RAIL_FS,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uCurv: { value: 0.001 },
      uRadius: { value: 700 },
      uDotY: { value: 12.5 },
      uDotColor: { value: palette.dot.clone() },
      uBgColor: { value: palette.bg.clone() },
    },
  });
  let railMesh = new THREE.Mesh(new THREE.BufferGeometry(), railMat);
  railMesh.frustumCulled = false;
  railMesh.renderOrder = 2;
  scene.add(railMesh);

  // Fixed front hollow square marker
  const markerGroup = new THREE.Group();
  markerGroup.renderOrder = 4;
  const markerOuterMat = new THREE.MeshBasicMaterial({ color: palette.ink.clone(), depthTest: false });
  const markerInnerMat = new THREE.MeshBasicMaterial({ color: palette.bg.clone(), depthTest: false });
  const markerOuterGeo = new THREE.PlaneGeometry(1, 1);
  const markerInnerGeo = new THREE.PlaneGeometry(1, 1);
  const markerOuter = new THREE.Mesh(markerOuterGeo, markerOuterMat);
  const markerInner = new THREE.Mesh(markerInnerGeo, markerInnerMat);
  markerInner.position.z = 1.0;
  markerGroup.add(markerOuter, markerInner);
  scene.add(markerGroup);

  function rebuildRailDotsGeometry() {
    railDots = [];
    for (let i = 0; i < N; i++) {
      const a = prints[i].centerS;
      const b = i < N - 1 ? prints[i + 1].centerS : prints[0].centerS + circumference;
      const dist = b - a;
      const count = Math.max(1, Math.round(dist / (16 * U)));
      for (let j = 0; j < count; j++) {
        railDots.push({ baseS: a + (dist * j) / count });
      }
    }

    const totalDots = railDots.length;
    const vertsPerDot = DOT_SIDES + 1;
    const trisPerDot = DOT_SIDES;
    const positions = new Float32Array(totalDots * vertsPerDot * 3);
    const dotData = new Float32Array(totalDots * vertsPerDot * 3);
    const indices = new Uint32Array(totalDots * trisPerDot * 3);

    const r = 3.3 * U;
    let vOff = 0;
    let iOff = 0;
    for (let d = 0; d < totalDots; d++) {
      const baseV = vOff;
      // center vertex
      positions[vOff * 3 + 0] = 0;
      positions[vOff * 3 + 1] = 0;
      positions[vOff * 3 + 2] = 0;
      vOff++;

      for (let s = 0; s < DOT_SIDES; s++) {
        const th = (s / DOT_SIDES) * TAU;
        positions[vOff * 3 + 0] = Math.cos(th) * r;
        positions[vOff * 3 + 1] = Math.sin(th) * r;
        positions[vOff * 3 + 2] = 0;
        vOff++;
      }

      for (let s = 0; s < DOT_SIDES; s++) {
        const next = (s + 1) % DOT_SIDES;
        indices[iOff++] = baseV;
        indices[iOff++] = baseV + 1 + s;
        indices[iOff++] = baseV + 1 + next;
      }
    }

    if (railGeo) railGeo.dispose();
    railGeo = new THREE.BufferGeometry();
    railGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    railGeo.setAttribute('aDotData', new THREE.BufferAttribute(dotData, 3));
    railGeo.setIndex(new THREE.BufferAttribute(indices, 1));
    railMesh.geometry = railGeo;
    railMat.uniforms.uDotY.value = 12.5 * U;
  }

  /* ---------- Layout Metrics ---------- */
  let W = 1280;
  let H = 760;
  let tier = 'wide';
  let S = 1;
  let H0 = 504;
  let U = 1;
  let circumference = 4200;
  let R = 670;
  let D = 1400;

  function computeLayout(snapSprings = false) {
    const rect = stageEl.getBoundingClientRect();
    W = Math.max(320, Math.round(rect.width || window.innerWidth));
    H = Math.max(320, Math.round(rect.height || window.innerHeight));

    const aspect = W / H;
    tier = aspect <= 1.05 ? 'tall' : H <= 520 || W <= 860 ? 'short' : 'wide';

    if (tier === 'tall') {
      S = Math.min((0.46 * H) / 504, W / 430);
    } else {
      S = Math.min(W / 1180, Math.min(0.56 * H, Math.max(560, 0.315 * W)) / 504);
    }
    S = clamp(S, 0.42, 1.55);
    H0 = 504 * S;
    U = Math.max(S, 0.68);

    let cursor = 0;
    for (let i = 0; i < N; i++) {
      const p = prints[i];
      p.w = p.spec.w * S;
      p.h = p.spec.h * S;
      p.gap = p.spec.gap * S;
      p.centerS = cursor + p.w * 0.5;
      cursor += p.w + p.gap;

      p.mat.uniforms.uWidth.value = p.w;
      p.mat.uniforms.uHeight.value = p.h;
      p.mat.uniforms.uAspect.value = p.w / p.h;
      if (p.activeTex) {
        p.mat.uniforms.uCover.value.copy(coverVec(p.activeAspect, p.w / p.h));
      }
    }

    const minCirc = TAU * 420 * S;
    if (cursor < minCirc) {
      const extra = (minCirc - cursor) / N;
      let c2 = 0;
      for (let i = 0; i < N; i++) {
        prints[i].gap += extra;
        prints[i].centerS = c2 + prints[i].w * 0.5;
        c2 += prints[i].w + prints[i].gap;
      }
      circumference = c2;
    } else {
      circumference = cursor;
    }

    R = circumference / TAU;
    D = (H * 0.5) / Math.tan(15 * DEG);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();

    // Update fixed front marker dimensions
    const mOuter = 16 * U;
    const mInner = Math.max(4, mOuter - 7 * U);
    markerOuter.scale.set(mOuter, mOuter, 1);
    markerInner.scale.set(mInner, mInner, 1);
    markerGroup.position.set(0, 12.5 * U, R + 1.5);

    rebuildRailDotsGeometry();

    // Reset physics history so resize never kicks the paper
    prevRailX = posToArcS(ringPos);
    prevRailX2 = prevRailX;
    prevVel = 0;

    if (snapSprings) {
      const camGoal = computeRingCameraGoals(pitchTarget);
      pitchSpring.snap(pitchTarget);
      liftSpring.snap(camGoal.lift);
      distSpring.snap(camGoal.dist);
      panSpring.snap(0);
    }
    needsRender = true;
  }

  /* ---------- Softened Critically Damped Spring Helper ---------- */
  function makeSpring(omega, initial = 0) {
    return {
      x: initial,
      v: 0,
      goal: initial,
      omega,
      step(target, dt, goalRate = 5) {
        if (reducedMotion) {
          this.goal = target;
          this.x = target;
          this.v = 0;
          return this.x;
        }
        this.goal = approach(this.goal, target, goalRate, dt);
        const w = this.omega;
        const acc = w * w * (this.goal - this.x) - 2 * w * this.v;
        this.v += acc * dt;
        this.x += this.v * dt;
        return this.x;
      },
      snap(val) {
        this.x = val;
        this.goal = val;
        this.v = 0;
      },
    };
  }

  /* ---------- Ring Turning, Glides, Tilt & Open/Close State ---------- */
  const START_INDEX = N >= 3 ? 2 : 0;
  let targetPos = START_INDEX;
  let goalPos = START_INDEX;
  let springPos = START_INDEX;
  let springPosVel = 0;
  let ringPos = START_INDEX;
  let glides = []; // overlapping step glides { start, dur, delta, ease, lastVal }

  let pitchTarget = 0; // radians, clamped [-20°, +78°]
  const pitchSpring = makeSpring(5.0, 0);
  const liftSpring = makeSpring(3.2, -260);
  const distSpring = makeSpring(3.0, 2000);
  const panSpring = makeSpring(3.5, 0);

  let isDragging = false;
  let dragMoved = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragStartTarget = 0;
  let dragStartPitch = 0;
  let dragStartOpenPan = 0;
  let dragLastTime = 0;
  let dragVelPrints = 0;
  let wheelSnapTimer = 0;

  // Paper physics & rail ripple history
  let prevRailX = 0;
  let prevRailX2 = 0;
  let prevVel = 0;
  let ripple = 0;
  let rippleVel = 0;
  const RIPPLE_HIST = 256;
  const rippleBuf = new Float32Array(RIPPLE_HIST);
  let rippleHead = 0;

  // Forensic Inspection Mode state
  let mode = 'ring'; // 'ring' | 'opening' | 'open' | 'closing'
  let openIdx = START_INDEX;
  let openStartTime = 0;
  let closeStartTime = 0;
  let openP = 0; // 0 = ring, 1 = straightened inspection
  let openPFrom = 0;
  let openSlidePan = 0; // horizontal drag slide while inspecting
  let veil = 0;
  let veilStage1 = 0;
  let ranks = new Int32Array(N);
  let wordsRevealed = false;
  let activeVariantIdx = 0;

  // Ink-Soak Crossfade state
  const soak = {
    active: false,
    startTime: 0,
    dur: 1.65,
    originX: 0.5,
    originY: 1.15,
    nearest: 0,
    farthest: 1.5,
    pendingIdx: -1,
    hoverTimer: 0,
    thumbShiftX: 0,
  };

  let lastCaptionIdx = -1;
  let hoveredPrint = null;

  /* ---------- Arc-length Mapping (Print index <-> Rail pixels) ---------- */
  function posToArcS(pVal) {
    const wrapped = mod(pVal, N);
    const i0 = Math.floor(wrapped);
    const i1 = (i0 + 1) % N;
    const f = wrapped - i0;
    const s0 = prints[i0].centerS;
    const s1 = i1 === 0 ? prints[0].centerS + circumference : prints[i1].centerS;
    return mod(mix(s0, s1, f), circumference);
  }

  function stepDistanceAt(pVal) {
    const i0 = mod(Math.round(pVal), N);
    const i1 = (i0 + 1) % N;
    const s0 = prints[i0].centerS;
    const s1 = i1 === 0 ? prints[0].centerS + circumference : prints[i1].centerS;
    return Math.max(80, s1 - s0);
  }

  function addGlide(delta, dur = 1.15) {
    if (Math.abs(delta) < 1e-5) return;
    if (reducedMotion) {
      targetPos += delta;
      goalPos = targetPos;
      springPos = targetPos;
      springPosVel = 0;
      needsRender = true;
      return;
    }
    glides.push({
      start: performance.now() * 0.001,
      dur,
      delta,
      lastVal: 0,
    });
    needsRender = true;
  }

  /* ---------- Camera Goal Calculations ---------- */
  function computeRingCameraGoals(pitch) {
    const steep = 1 - Math.cos(pitch);
    const lift = -H0 * (0.546 - 0.322 * steep);
    const tan15 = Math.tan(15 * DEG);
    const absSin = Math.abs(Math.sin(pitch));
    let dist = Math.max(
      R + D,
      (2 * R * absSin + H0 * Math.cos(pitch)) / (0.92 * 2 * tan15)
    );
    if (W < H) {
      dist = Math.max(dist, (2 * R * absSin) / (0.92 * 2 * tan15 * (W / H)));
    }
    return { lift, dist, lensShift: 0.0714 * H0 * (1 - steep) };
  }

  function computeOpenBox(p) {
    const thumbH = tier === 'wide' ? 62 : tier === 'short' ? 46 : 52;
    if (tier === 'wide') {
      const zoom = Math.max(1, Math.min((0.68 * H) / p.h, (0.39 * W) / p.w));
      const centreX = 0.275 * W;
      const top = H * 0.48 - zoom * (p.h * 0.5 + 8 * U);
      return { zoom, centreX, top, thumbGap: 14 };
    }
    if (tier === 'short') {
      const room = Math.max(120, H - 84 - (thumbH + 10) - 12);
      const zoom = Math.min(room / p.h, (0.38 * W) / p.w);
      const centreX = 0.24 * W;
      const top = 74 + (room - zoom * p.h) * 0.5;
      return { zoom, centreX, top, thumbGap: 10 };
    }
    // tall / portrait
    const head = W <= 560 ? 96 : 92;
    const room = Math.max(120, H * 0.46 - (thumbH + 10) - head);
    const zoom = Math.min(room / p.h, (0.76 * W) / p.w);
    const centreX = W * 0.5;
    const top = head + (room - zoom * p.h) * 0.5;
    return { zoom, centreX, top, thumbGap: 10 };
  }

  /* ---------- Caption & Forensic Inspection UI ---------- */
  function updateCaption(idx, animateTitle = true) {
    const cIdx = mod(idx, N);
    if (cIdx === lastCaptionIdx) return;
    lastCaptionIdx = cIdx;
    const c = itemsData[cIdx];
    if (!c) return;

    if (captionIndexEl) {
      captionIndexEl.textContent = `${String(cIdx + 1).padStart(2, '0')} / ${String(N).padStart(2, '0')}`;
    }
    if (captionTitleEl) {
      captionTitleEl.textContent = c.title || '';
      if (animateTitle && !reducedMotion) {
        captionTitleEl.animate(
          [
            { transform: 'translateY(100%)', opacity: 0 },
            { transform: 'translateY(0%)', opacity: 1 },
          ],
          { duration: 680, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
        );
      }
    }
    if (captionMetaEl) {
      captionMetaEl.textContent = `${c.category || 'Visual Reuse'} · Δ ${c.avgHamming ?? 0} · ${c.count ?? 0} frames`;
    }
  }

  function renderMaskedLines(container, lines) {
    if (!container) return;
    container.innerHTML = lines
      .map(
        (txt) =>
          `<span class="ring-mask"><span class="ring-line">${escapeHtml(txt)}</span></span>`
      )
      .join('');
  }

  function updateDiffReadout(cluster, variantIdx) {
    if (!diffEl || !cluster) return;
    const variants = cluster.variants && cluster.variants.length ? cluster.variants : [cluster.lead];
    const v = variants[variantIdx] || variants[0];
    if (!v) return;

    const isAuth = v.verdict === 'authentic';
    const badgeColor = isAuth ? 'var(--authentic, #34d399)' : 'var(--disinfo, #fb7185)';
    const badgeLabel = isAuth ? 'VERIFIED' : 'DISINFO';
    const platLabel = String(v.source || 'archive').toUpperCase();
    const isLead = variantIdx === 0;
    const hammingStr = isLead ? 'Δ 0 BITS (LEAD)' : `Δ ${v.hamming ?? 0} BITS`;
    const simStr = `${Number(v.similarity ?? 100).toFixed(1)}% MATCH`;

    diffEl.innerHTML =
      `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;font-family:var(--font-mono,monospace);font-size:10px;letter-spacing:0.08em;text-transform:uppercase;">` +
      `<span style="display:inline-flex;align-items:center;gap:6px;">` +
      `<span style="padding:2px 6px;border-radius:4px;background:${badgeColor};color:#050508;font-weight:700;">${badgeLabel}</span>` +
      `<span style="color:var(--muted,#7e8090);">${escapeHtml(platLabel)} · ${escapeHtml(v.taxonomyName || '')}</span>` +
      `</span>` +
      `<span style="color:var(--accent-cyan,#38bdf8);font-weight:600;white-space:nowrap;">${hammingStr} · ${simStr}</span>` +
      `</div>` +
      `<p style="margin:0;color:var(--ink,#f2f1ed);font-size:13px;line-height:1.4;font-weight:500;">${escapeHtml(v.title || '')}</p>`;
  }

  function populateInspectionPanel(idx) {
    const cluster = itemsData[idx];
    if (!cluster) return;
    activeVariantIdx = 0;

    if (kickerEl) {
      kickerEl.innerHTML =
        `<span class="ring-mask"><span class="ring-line">` +
        `CLUSTER ${String(idx + 1).padStart(2, '0')} / ${String(N).padStart(2, '0')} · ${escapeHtml(cluster.clusterId || '')}` +
        `</span></span>`;
    }
    if (titleEl) {
      titleEl.innerHTML =
        `<span class="ring-mask"><span class="ring-line">` +
        `${escapeHtml(cluster.title || '')}` +
        `</span></span>`;
    }
    if (factsEl) {
      const facts = [
        ['CATEGORY', cluster.category || 'Visual Reuse'],
        ['MATCH', `${Number(cluster.maxSimilarity ?? 98).toFixed(1)}% Perceptual Match`],
        ['HASH', `Δ ${cluster.avgHamming ?? 0} bits · ${cluster.year || '64-bit dHash'}`],
        ['FRAMES', `${Number(cluster.count ?? 1).toLocaleString()} archival copies`],
      ];
      factsEl.innerHTML = facts
        .map(
          ([k, val]) =>
            `<dt><span class="ring-mask"><span class="ring-line">${k}</span></span></dt>` +
            `<dd><span class="ring-mask"><span class="ring-line">${escapeHtml(val)}</span></span></dd>`
        )
        .join('');
    }
    if (notesEl) {
      const lines =
        Array.isArray(cluster.noteLines) && cluster.noteLines.length
          ? cluster.noteLines
          : [
              `${cluster.count || 1} archival frames share this 64-bit dHash signature`,
              `with mean Hamming distance Δ = ${cluster.avgHamming ?? 0} bits`,
              `across multiple captions and veracity claims.`,
            ];
      renderMaskedLines(notesEl, lines);
    }

    updateDiffReadout(cluster, 0);

    // Populate sibling variant thumbnails & preload their textures for instant Ink-Soak!
    if (thumbsEl) {
      const variants = (cluster.variants && cluster.variants.length ? cluster.variants : [cluster.lead]).slice(0, 4);
      thumbsEl.innerHTML = '';
      variants.forEach((v, vIdx) => {
        if (v?.image) loadTexture(v.image, cluster, null);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ring-thumb' + (vIdx === 0 ? ' is-active' : '');
        btn.dataset.variantIdx = String(vIdx);
        btn.setAttribute('aria-label', `Variant ${vIdx + 1}: ${v?.title || ''}`);
        const isAuth = v?.verdict === 'authentic';
        const dotCol = isAuth ? '#34d399' : '#fb7185';
        const tag = vIdx === 0 ? 'LEAD' : `Δ${v?.hamming ?? 0}`;
        const simPct = `${Math.round(Number(v?.similarity ?? 100))}%`;
        btn.innerHTML =
          `<img class="ring-thumb__img" src="${escapeHtml(v?.image || '')}" alt="" loading="lazy">` +
          `<span class="ring-thumb__badge">` +
          `<span style="display:inline-flex;align-items:center;gap:4px;"><i style="width:5px;height:5px;border-radius:50%;background:${dotCol};"></i>${tag}</span>` +
          `<span>${simPct}</span></span>`;

        btn.addEventListener('pointerenter', () => {
          if (mode !== 'open' && mode !== 'opening') return;
          clearTimeout(soak.hoverTimer);
          soak.hoverTimer = window.setTimeout(() => {
            triggerInkSoak(idx, vIdx);
          }, 60);
        });
        btn.addEventListener('pointerleave', () => {
          clearTimeout(soak.hoverTimer);
        });
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          clearTimeout(soak.hoverTimer);
          triggerInkSoak(idx, vIdx);
        });
        thumbsEl.appendChild(btn);
      });
    }
  }

  function revealInspectionWords() {
    if (wordsRevealed) return;
    wordsRevealed = true;
    if (projectEl) {
      const lines = projectEl.querySelectorAll('.ring-line');
      lines.forEach((el, idx) => {
        el.style.transitionDelay = reducedMotion ? '0ms' : `${idx * 48}ms`;
      });
      projectEl.classList.add('is-open');
      projectEl.inert = false;
      projectEl.setAttribute('aria-hidden', 'false');
    }
    if (thumbsEl) {
      const btns = thumbsEl.querySelectorAll('.ring-thumb');
      btns.forEach((btn, idx) => {
        btn.style.transitionDelay = reducedMotion ? '0ms' : `${160 + idx * 65}ms`;
      });
      thumbsEl.classList.add('is-open');
      thumbsEl.inert = false;
    }
  }

  function hideInspectionWords() {
    wordsRevealed = false;
    if (projectEl) {
      const lines = projectEl.querySelectorAll('.ring-line');
      lines.forEach((el) => {
        el.style.transitionDelay = '0ms';
      });
      projectEl.classList.remove('is-open');
      projectEl.inert = true;
      projectEl.setAttribute('aria-hidden', 'true');
    }
    if (thumbsEl) {
      const btns = thumbsEl.querySelectorAll('.ring-thumb');
      btns.forEach((btn) => {
        btn.style.transitionDelay = '0ms';
      });
      thumbsEl.classList.remove('is-open');
      thumbsEl.inert = true;
    }
  }

  /* ---------- GLSL Ink-Soak Photo Crossfade ---------- */
  function startSoakNow(printIdx, variantIdx) {
    const p = prints[printIdx];
    const cluster = itemsData[printIdx];
    if (!p || !cluster) return;
    const variants = cluster.variants && cluster.variants.length ? cluster.variants : [cluster.lead];
    const v = variants[variantIdx] || variants[0];
    if (!v || !v.image) return;

    activeVariantIdx = variantIdx;
    updateDiffReadout(cluster, variantIdx);

    if (thumbsEl) {
      const btns = thumbsEl.querySelectorAll('.ring-thumb');
      btns.forEach((b, bi) => {
        b.classList.toggle('is-active', bi === variantIdx);
      });
    }

    if (v.image === p.activeUrl) return;

    const applySoak = (newTex, newAspect) => {
      if (destroyed) return;
      const boxAspect = p.w / p.h;
      // Move current map to uPrevMap
      p.mat.uniforms.uPrevMap.value = p.activeTex || p.placeholderTex;
      p.mat.uniforms.uPrevCover.value.copy(coverVec(p.activeAspect, boxAspect));
      p.mat.uniforms.uPrevReady.value = p.activeTex ? 1 : 0;

      // Set new map
      p.activeTex = newTex;
      p.activeAspect = newAspect;
      p.activeUrl = v.image;
      p.mat.uniforms.uMap.value = newTex;
      p.mat.uniforms.uCover.value.copy(coverVec(newAspect, boxAspect));
      p.mat.uniforms.uReady.value = 1;

      if (reducedMotion) {
        soak.active = false;
        p.mat.uniforms.uSoakActive.value = 0;
        needsRender = true;
        return;
      }

      // Compute exact radial origin in print-height coordinates from the clicked thumbnail's center
      const box = computeOpenBox(p);
      const thumbW = 82;
      const thumbH = 62;
      const thumbGap = 12;
      const ox = (soak.thumbShiftX + variantIdx * (thumbW + thumbGap) + thumbW * 0.5) / (box.zoom * p.h);
      const oy = 1.0 + (box.thumbGap + thumbH * 0.5) / (box.zoom * p.h);

      // Compute nearest & farthest corner distances from origin to print rectangle [0..aspect] x [0..1]
      const corners = [
        [0, 0],
        [boxAspect, 0],
        [0, 1],
        [boxAspect, 1],
      ];
      let farD = 0;
      for (const [cx, cy] of corners) {
        farD = Math.max(farD, Math.hypot(cx - ox, cy - oy));
      }
      const nearX = clamp(ox, 0, boxAspect);
      const nearY = clamp(oy, 0, 1);
      const nearD = Math.hypot(nearX - ox, nearY - oy);

      soak.active = true;
      soak.startTime = performance.now() * 0.001;
      soak.originX = ox;
      soak.originY = oy;
      soak.nearest = nearD;
      soak.farthest = farD;

      p.mat.uniforms.uSoakOrigin.value.set(ox, oy);
      p.mat.uniforms.uSoakActive.value = 1;
      p.mat.uniforms.uScreenHeight.value = Math.max(200, box.zoom * p.h);
      needsRender = true;
    };

    const cached = textureCache.get(v.image);
    if (cached && cached.loaded) {
      applySoak(cached.tex, cached.aspect);
    } else {
      loadTexture(v.image, cluster, applySoak);
    }
  }

  function triggerInkSoak(printIdx, variantIdx) {
    if (soak.active) {
      soak.pendingIdx = variantIdx;
      return;
    }
    startSoakNow(printIdx, variantIdx);
  }

  /* ---------- Open & Close Forensic Inspection Mode ---------- */
  function openInspection(idx) {
    const chosen = mod(idx, N);
    openIdx = chosen;
    openSlidePan = 0;
    soak.active = false;
    soak.pendingIdx = -1;

    // Turn ring to chosen print via shortest angular path
    const curMod = mod(ringPos, N);
    let delta = chosen - curMod;
    if (delta > N * 0.5) delta -= N;
    if (delta < -N * 0.5) delta += N;
    const extra = Math.abs(delta);
    addGlide(delta, clamp(1.0 + extra * 0.14, 0.85, 1.8));
    pitchTarget = 0;

    // Order neighboring prints nearest-first by angular rank (rank 0 = chosen stays unrolled!)
    const order = [];
    for (let i = 0; i < N; i++) {
      let d = Math.abs(i - chosen);
      if (d > N * 0.5) d = N - d;
      order.push({ i, d });
    }
    order.sort((a, b) => a.d - b.d);
    let rank = 0;
    for (let k = 0; k < order.length; k++) {
      if (order[k].i === chosen) {
        ranks[order[k].i] = 0;
      } else {
        rank = Math.min(6, Math.ceil(k * 0.5));
        ranks[order[k].i] = rank;
      }
    }

    mode = 'opening';
    openStartTime = performance.now() * 0.001;
    openPFrom = openP;
    wordsRevealed = false;

    containerEl.classList.add('is-open', 'is-inspecting');
    populateInspectionPanel(chosen);
    updateCaption(chosen, true);
    needsRender = true;
  }

  function closeInspection() {
    if (mode === 'ring' || mode === 'closing') return;
    clearTimeout(soak.hoverTimer);
    soak.pendingIdx = -1;

    // Soak opened print back to its lead photo if viewing a sibling
    if (activeVariantIdx !== 0) {
      startSoakNow(openIdx, 0);
    }

    hideInspectionWords();
    mode = 'closing';
    closeStartTime = performance.now() * 0.001;
    openPFrom = openP;
    pitchTarget = 0;
    openSlidePan = 0;
    containerEl.classList.remove('is-open', 'is-inspecting');
    canvas.focus?.({ preventScroll: true });
    needsRender = true;
  }

  /* ---------- Simulation Step (2 substeps/frame) ---------- */
  function stepPhysics(dt, nowSec) {
    // 1) Process overlapping glides
    let glideOffset = 0;
    for (let i = glides.length - 1; i >= 0; i--) {
      const g = glides[i];
      const t = clamp((nowSec - g.start) / g.dur);
      const val = g.delta * EASE_STEP(t);
      const inc = val - g.lastVal;
      g.lastVal = val;
      glideOffset += inc;
      if (t >= 1) glides.splice(i, 1);
    }
    if (glideOffset !== 0) {
      targetPos += glideOffset;
      goalPos += glideOffset;
      springPos += glideOffset;
    }

    // 2) Turn spring (wheel/drag)
    if (reducedMotion) {
      goalPos = targetPos;
      springPos = targetPos;
      springPosVel = 0;
    } else if (isDragging) {
      goalPos = targetPos;
      const w = Math.sqrt(140);
      const acc = 140 * (goalPos - springPos) - 2 * w * springPosVel;
      springPosVel += acc * dt;
      springPos += springPosVel * dt;
    } else {
      goalPos = approach(goalPos, targetPos, 5, dt);
      const w = Math.sqrt(30);
      const acc = 30 * (goalPos - springPos) - 2 * w * springPosVel;
      springPosVel += acc * dt;
      springPos += springPosVel * dt;
    }
    ringPos = springPos;

    // 3) Paper physics (sway + centrifugal flare + hem lift + rail ripple)
    const railX = posToArcS(ringPos);
    let dx1 = railX - prevRailX;
    if (dx1 > circumference * 0.5) dx1 -= circumference;
    if (dx1 < -circumference * 0.5) dx1 += circumference;

    let dx0 = prevRailX - prevRailX2;
    if (dx0 > circumference * 0.5) dx0 -= circumference;
    if (dx0 < -circumference * 0.5) dx0 += circumference;

    const vel = dx1 / dt;
    const acc = reducedMotion ? 0 : clamp((vel - prevVel) / dt, -30000, 30000);
    const spin = reducedMotion ? 0 : vel / Math.max(R, 1);

    prevRailX2 = prevRailX;
    prevRailX = railX;
    prevVel = vel;

    const dampOpen = 1 - openP * 0.85;
    for (let i = 0; i < N; i++) {
      const p = prints[i];
      if (reducedMotion) {
        p.sway = p.swayVel = p.flare = p.flareVel = p.drawnSway = p.drawnFlare = p.hemLift = 0;
        continue;
      }
      const w = TAU * Math.sqrt(H0 / Math.max(p.h, 1));
      const swAcc = 0.85 * acc * dampOpen - w * w * p.sway - 2 * 0.34 * w * p.swayVel;
      p.swayVel += swAcc * dt;
      p.sway = clamp(p.sway + p.swayVel * dt, -0.6 * p.h, 0.6 * p.h);

      const flAcc = spin * spin * R * dampOpen - w * w * p.flare - 2 * 0.7 * w * p.flareVel;
      p.flareVel += flAcc * dt;
      p.flare = clamp(p.flare + p.flareVel * dt, 0, 0.8 * p.h);

      p.drawnSway = 0.2 * p.h * Math.tanh(p.sway / (0.2 * p.h));
      p.drawnFlare = 0.34 * p.h * Math.tanh(p.flare / (0.34 * p.h));
      p.hemLift = ((p.drawnSway * p.drawnSway + p.drawnFlare * p.drawnFlare) / (2 * p.h)) * 0.7;
    }

    // Rail ripple spring + 256-step history
    if (reducedMotion) {
      ripple = rippleVel = 0;
    } else {
      const rw = TAU * 2.4;
      const rAcc = 0.1 * acc * dampOpen - rw * rw * ripple - 2 * 0.3 * rw * rippleVel;
      rippleVel += rAcc * dt;
      ripple += rippleVel * dt;
    }
    rippleHead = (rippleHead + 1) % RIPPLE_HIST;
    rippleBuf[rippleHead] = ripple;

    // 4) Open / Close timeline choreography
    if (mode === 'opening' || mode === 'open') {
      const elapsed = nowSec - openStartTime;
      const dur = reducedMotion ? 0.01 : 1.65;
      const t = clamp(elapsed / dur);
      openP = mix(openPFrom, 1, EASE_OPEN(t));

      // Roll neighboring prints up into the rail nearest-first
      for (let i = 0; i < N; i++) {
        if (i === openIdx) {
          prints[i].ownRoll = 0;
        } else {
          const delay = reducedMotion ? 0 : ranks[i] * 0.05;
          const rt = clamp((elapsed - delay) / (reducedMotion ? 0.01 : 1.25));
          prints[i].ownRoll = EASE_ROLL(rt);
        }
      }

      const veilGoal = Math.max(veil, smoothstep(0, 1.35, elapsed));
      veilStage1 = approach(veilStage1, veilGoal, 9, dt);
      veil = approach(veil, veilStage1, 9, dt);

      if (elapsed >= (reducedMotion ? 0.01 : 0.78) && !wordsRevealed) {
        revealInspectionWords();
      }
      if (t >= 1) mode = 'open';
    } else if (mode === 'closing') {
      const elapsed = nowSec - closeStartTime;
      const delayP = reducedMotion ? 0 : 0.10;
      const durP = reducedMotion ? 0.01 : 1.85;
      const t = clamp((elapsed - delayP) / durP);
      openP = mix(openPFrom, 0, EASE_CLOSE(t));

      for (let i = 0; i < N; i++) {
        if (i === openIdx) {
          prints[i].ownRoll = 0;
        } else {
          const delay = reducedMotion ? 0 : 0.22 + ranks[i] * 0.055;
          const rt = clamp((elapsed - delay) / (reducedMotion ? 0.01 : 1.35));
          prints[i].ownRoll = 1 - EASE_CLOSE(rt);
        }
      }

      const flat = openP * openP;
      const veilGoal = clamp(14 * flat);
      veilStage1 = approach(veilStage1, veilGoal, 2.4, dt);
      veil = approach(veil, veilStage1, 2.4, dt);

      if (t >= 1 && elapsed > (reducedMotion ? 0.02 : 1.95)) {
        openP = 0;
        veil = veilStage1 = 0;
        for (let i = 0; i < N; i++) prints[i].ownRoll = 0;
        mode = 'ring';
      }
    } else {
      veilStage1 = approach(veilStage1, 0, 2.4, dt);
      veil = approach(veil, veilStage1, 2.4, dt);
    }

    // 5) Camera springs (blend smoothly between ring mode and straightened open mode)
    const ringCam = computeRingCameraGoals(pitchTarget);
    pitchSpring.step(mode === 'ring' ? pitchTarget : 0, dt, 5);
    const curPitch = pitchSpring.x * (1 - openP);
    const activeRingCam = computeRingCameraGoals(curPitch);

    const openPrint = prints[openIdx];
    const openBox = computeOpenBox(openPrint);
    const openDist = R + D / openBox.zoom;
    const openLift = (openBox.top - H * 0.5) / openBox.zoom;
    const openPan = (W * 0.5 - openBox.centreX) / openBox.zoom + openSlidePan;

    const targetLift = mix(activeRingCam.lift, openLift, openP);
    const targetDist = mix(activeRingCam.dist, openDist, openP);
    const targetPan = mix(0, openPan, openP);

    liftSpring.step(targetLift, dt, 5);
    distSpring.step(targetDist, dt, 5);
    panSpring.step(targetPan, dt, 6);

    // 6) Ink-Soak Crossfade progress
    if (soak.active) {
      const elapsed = nowSec - soak.startTime;
      const t = clamp(elapsed / soak.dur);
      const e = EASE_SOAK(t);
      const startFront = soak.nearest - 0.5 * 0.56 - 0.03;
      const endFront = soak.farthest + 0.34 + 0.04;
      const p = prints[openIdx];
      p.mat.uniforms.uSoakE.value = e;
      p.mat.uniforms.uSoakFront.value = mix(startFront, endFront, e);
      p.mat.uniforms.uSoakElapsed.value = elapsed;
      p.mat.uniforms.uTime.value = nowSec;

      if (t >= 1) {
        soak.active = false;
        p.mat.uniforms.uSoakActive.value = 0;
        if (soak.pendingIdx >= 0 && soak.pendingIdx !== activeVariantIdx) {
          const nextIdx = soak.pendingIdx;
          soak.pendingIdx = -1;
          startSoakNow(openIdx, nextIdx);
        } else {
          soak.pendingIdx = -1;
        }
      }
    }

    // 7) Smooth hover highlight
    for (let i = 0; i < N; i++) {
      const p = prints[i];
      p.hover = approach(p.hover, p.hoverTarget, 12, dt);
    }

    // 8) Update caption in ring mode
    if (mode === 'ring') {
      updateCaption(Math.round(ringPos), true);
    }

    // Check if front-view button should reflect tilted state
    if (frontBtn) {
      frontBtn.classList.toggle('is-active', Math.abs(pitchTarget) > 0.04 && mode === 'ring');
    }
  }

  /* ---------- Render Frame ---------- */
  const projVec = new THREE.Vector3();

  function railPoint(s, curv) {
    if (curv < 1e-6) return { x: s, z: R, angle: 0 };
    const a = curv * s;
    const sh = Math.sin(0.5 * a);
    return { x: Math.sin(a) / curv, z: R - (2 * sh * sh) / curv, angle: a };
  }

  function renderFrame(nowSec) {
    const flat = openP * openP;
    const curv = (1 - flat) / Math.max(R, 1);

    // Apply camera pose + subtle vertical lens shift
    const curPitch = pitchSpring.x * (1 - openP);
    const steep = 1 - Math.cos(curPitch);
    const lensShiftPx = 0.0714 * H0 * (1 - steep) * (1 - openP);

    camera.fov = 30;
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    // Apply exact downward vertical lens shift in clip space
    camera.projectionMatrix.elements[9] -= (2 * lensShiftPx) / Math.max(H, 1);

    const eyeX = panSpring.x;
    const eyeY = liftSpring.x + Math.sin(curPitch) * distSpring.x;
    const eyeZ = Math.cos(curPitch) * distSpring.x;
    camera.position.set(eyeX, eyeY, eyeZ);
    camera.lookAt(eyeX, liftSpring.x, 0);
    camera.updateMatrixWorld();

    const frontS = posToArcS(ringPos);

    // Update all 12 print uniforms & compute screen boxes for hit-testing and occlusion
    for (let i = 0; i < N; i++) {
      const p = prints[i];
      let relS = p.centerS - frontS;
      if (relS > circumference * 0.5) relS -= circumference;
      if (relS < -circumference * 0.5) relS += circumference;
      p.relS = relS;

      const angle = relS / Math.max(R, 1);
      p.angle = angle;
      const farSide = smoothstep(Math.PI * 0.5, Math.PI * 0.85, Math.abs(angle));
      p.effectiveRoll = Math.max(p.ownRoll, veil * farSide);

      p.mesh.visible = p.effectiveRoll < 0.993;
      const u = p.mat.uniforms;
      u.uCentreX.value = relS;
      u.uCurv.value = curv;
      u.uRadius.value = R;
      u.uSway.value = p.drawnSway;
      u.uFlare.value = p.drawnFlare;
      u.uHemLift.value = p.hemLift;
      u.uRoll.value = p.effectiveRoll;
      u.uHover.value = mode === 'ring' ? p.hover : 0;
      u.uTime.value = nowSec;

      // Project print bounding corners to screen space for hit-test & number occlusion
      if (p.mesh.visible) {
        const leftPt = railPoint(relS - p.w * 0.5, curv);
        const rightPt = railPoint(relS + p.w * 0.5, curv);
        const midPt = railPoint(relS, curv);
        const visibleH = p.h * (1 - p.effectiveRoll);

        const pts = [
          projVec.set(leftPt.x, 0, leftPt.z).clone().project(camera),
          projVec.set(rightPt.x, 0, rightPt.z).clone().project(camera),
          projVec.set(leftPt.x, -visibleH, leftPt.z).clone().project(camera),
          projVec.set(rightPt.x, -visibleH, rightPt.z).clone().project(camera),
          projVec.set(midPt.x, -visibleH * 0.5, midPt.z).clone().project(camera),
        ];

        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (let k = 0; k < 4; k++) {
          const sx = (pts[k].x * 0.5 + 0.5) * W;
          const sy = (0.5 - pts[k].y * 0.5) * H;
          if (sx < minX) minX = sx;
          if (sx > maxX) maxX = sx;
          if (sy < minY) minY = sy;
          if (sy > maxY) maxY = sy;
        }
        p.depth = camera.position.distanceTo(projVec.set(midPt.x, -visibleH * 0.5, midPt.z));
        p.screenBox = { minX, maxX, minY, maxY, cos: Math.cos(angle) };
      } else {
        p.screenBox = null;
        p.depth = 99999;
      }
    }

    // Update dotted circular rail with delayed ripple shear & far-side veil
    if (railGeo && railDots.length) {
      const attr = railGeo.attributes.aDotData;
      const arr = attr.array;
      const vertsPerDot = DOT_SIDES + 1;
      const dotSize = 6.6 * U;

      for (let d = 0; d < railDots.length; d++) {
        let relS = railDots[d].baseS - frontS;
        if (relS > circumference * 0.5) relS -= circumference;
        if (relS < -circumference * 0.5) relS += circumference;

        const ang = Math.abs(relS / Math.max(R, 1));
        const delaySteps = Math.min(RIPPLE_HIST - 1, Math.floor((ang / Math.PI) * 60));
        const histIdx = (rippleHead - delaySteps + RIPPLE_HIST) % RIPPLE_HIST;
        const rVal = rippleBuf[histIdx];
        const shear = Math.tanh(rVal * 0.08) * 0.9 * 0.6;
        const farSide = smoothstep(Math.PI * 0.5, Math.PI * 0.85, ang);
        const fade = clamp(veil * farSide);

        const base = d * vertsPerDot * 3;
        for (let v = 0; v < vertsPerDot; v++) {
          arr[base + v * 3 + 0] = relS;
          arr[base + v * 3 + 1] = shear;
          arr[base + v * 3 + 2] = fade;
        }
      }
      attr.needsUpdate = true;
      railMat.uniforms.uCurv.value = curv;
      railMat.uniforms.uRadius.value = R;
    }

    // Marker stays crisp at front center when ring is closed, fades smoothly during inspection
    markerGroup.visible = openP < 0.85;
    markerGroup.position.set(0, 12.5 * U, R + 1.5);

    // Position projected print numbers ("01".."12") above each print's leading edge
    const activeFrontIdx = mod(Math.round(ringPos), N);
    for (let i = 0; i < N; i++) {
      const p = prints[i];
      if (!p.mesh.visible || p.effectiveRoll > 0.92) {
        p.numSpan.style.opacity = '0';
        continue;
      }
      const leadS = p.relS - p.w * 0.5 + 8 * U;
      const pt = railPoint(leadS, curv);
      projVec.set(pt.x, 30 * U, pt.z);
      const numDepth = camera.position.distanceTo(projVec);
      projVec.project(camera);

      const sx = (projVec.x * 0.5 + 0.5) * W;
      const sy = (0.5 - projVec.y * 0.5) * H - 8;

      if (projVec.z > 1 || sx < 18 || sx > W - 28 || sy < 74 || sy > H - 56) {
        p.numSpan.style.opacity = '0';
        continue;
      }

      // Check occlusion behind nearer front-facing prints
      let occl = 0;
      for (let j = 0; j < N; j++) {
        if (j === i) continue;
        const q = prints[j];
        if (!q.screenBox || q.effectiveRoll > 0.85) continue;
        const b = q.screenBox;
        if (sx >= b.minX - 6 && sx <= b.maxX + 6 && sy >= b.minY - 6 && sy <= b.maxY + 6) {
          const facing = clamp((b.cos - 0.08) / 0.3);
          const depthDiff = clamp((numDepth - q.depth - 4) / 60);
          occl = Math.max(occl, facing * depthDiff);
        }
      }
      p.hidden = approach(p.hidden, occl, 11, 1 / 60);

      const facingFade = 0.28 + 0.72 * smoothstep(-0.2, 0.5, Math.cos(p.angle * (1 - flat)));
      const op = facingFade * (1 - p.effectiveRoll) * (1 - p.hidden) * (mode === 'ring' ? 1 : i === openIdx ? 1 - openP : 0);

      p.numSpan.style.opacity = clamp(op).toFixed(3);
      p.numSpan.classList.toggle('is-front', i === activeFrontIdx);
      p.numSpan.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0)`;
    }

    // Position sibling variant thumbnail row dynamically below the enlarged opened print!
    if (thumbsEl && (mode === 'opening' || mode === 'open')) {
      const p = prints[openIdx];
      if (p.screenBox) {
        const b = p.screenBox;
        const rowW = thumbsEl.offsetWidth || 326;
        const gapBelow = tier === 'wide' ? 14 : 10;
        let leftX = b.minX;
        const maxRight = tier === 'short' ? W * 0.45 : W - 16;
        if (leftX + rowW > maxRight) leftX = maxRight - rowW;
        leftX = Math.max(16, leftX);
        const topY = Math.min(H - 72, b.maxY + gapBelow);

        soak.thumbShiftX = leftX - b.minX;
        thumbsEl.style.left = `${Math.round(leftX)}px`;
        thumbsEl.style.top = `${Math.round(topY)}px`;
      }
    }

    renderer.render(scene, camera);
  }

  /* ---------- Hit-Testing Front-Facing Prints ---------- */
  function hitTestPrint(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const lx = clientX - rect.left;
    const ly = clientY - rect.top;
    let best = null;
    let bestDepth = Infinity;
    for (let i = 0; i < N; i++) {
      const p = prints[i];
      if (!p.screenBox || !p.mesh.visible) continue;
      if (p.screenBox.cos < 0.15) continue;
      const b = p.screenBox;
      if (lx >= b.minX && lx <= b.maxX && ly >= b.minY && ly <= b.maxY) {
        if (p.depth < bestDepth) {
          bestDepth = p.depth;
          best = p;
        }
      }
    }
    return best;
  }

  /* ---------- Pointer, Non-Hijacking Wheel, Buttons & Keyboard ---------- */
  let activePointerId = null;

  function onPointerDown(e) {
    if (destroyed || (e.button !== 0 && e.pointerType === 'mouse')) return;
    activePointerId = e.pointerId;
    canvas.setPointerCapture?.(e.pointerId);
    isDragging = true;
    dragMoved = false;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    dragStartTarget = targetPos;
    dragStartPitch = pitchTarget;
    dragStartOpenPan = openSlidePan;
    dragLastTime = performance.now();
    dragVelPrints = 0;
    clearTimeout(wheelSnapTimer);
    canvas.classList.add('is-dragging');
    canvas.style.cursor = 'grabbing';
  }

  function onPointerMove(e) {
    if (destroyed) return;
    if (!isDragging) {
      if (mode === 'ring') {
        const hit = hitTestPrint(e.clientX, e.clientY);
        hoveredPrint = hit;
        for (let i = 0; i < N; i++) prints[i].hoverTarget = prints[i] === hit ? 1 : 0;
        canvas.style.cursor = hit ? 'pointer' : 'grab';
        needsRender = true;
      } else {
        canvas.style.cursor = 'default';
      }
      return;
    }
    if (activePointerId !== null && e.pointerId !== activePointerId) return;

    const dx = e.clientX - dragStartX;
    const dy = e.clientY - dragStartY;
    if (!dragMoved && Math.hypot(dx, dy) > 6) {
      dragMoved = true;
    }
    if (!dragMoved) return;

    const now = performance.now();
    const dtMs = Math.max(8, now - dragLastTime);
    dragLastTime = now;

    if (mode === 'open' || mode === 'opening') {
      // Gently slide enlarged print along straightened rail within 24px viewport margins
      const p = prints[openIdx];
      const box = computeOpenBox(p);
      const maxSlide = Math.max(40, (W * 0.14) / box.zoom);
      openSlidePan = clamp(dragStartOpenPan - dx / box.zoom, -maxSlide, maxSlide);
      needsRender = true;
      return;
    }

    const stepPx = stepDistanceAt(ringPos);
    const nextTarget = dragStartTarget - dx / stepPx;
    dragVelPrints = (nextTarget - targetPos) / (dtMs * 0.001);
    targetPos = nextTarget;

    // Vertical drag tilts camera pitch (-20° to +78°) into overhead circle!
    pitchTarget = clamp(dragStartPitch + dy * 0.28 * DEG, -20 * DEG, 78 * DEG);
    needsRender = true;
  }

  function onPointerUp(e) {
    if (!isDragging) return;
    if (activePointerId !== null && e.pointerId !== activePointerId) return;
    isDragging = false;
    activePointerId = null;
    canvas.releasePointerCapture?.(e.pointerId);
    canvas.classList.remove('is-dragging');
    canvas.style.cursor = mode === 'ring' ? 'grab' : 'default';

    if (!dragMoved) {
      // Click!
      if (mode === 'ring') {
        const hit = hitTestPrint(e.clientX, e.clientY);
        if (hit) openInspection(hit.i);
      } else if (mode === 'open' || mode === 'opening') {
        const hit = hitTestPrint(e.clientX, e.clientY);
        if (!hit || hit.i !== openIdx) {
          closeInspection();
        }
      }
      return;
    }

    if (mode === 'ring') {
      // Momentum carry + nearest-print snap
      if (Math.abs(dragVelPrints) > 0.4) {
        const projected = targetPos + dragVelPrints * 0.30;
        let snapped = Math.round(projected);
        if (Math.abs(snapped - targetPos) < Math.abs(dragVelPrints) * 0.14) {
          snapped += Math.sign(dragVelPrints);
        }
        targetPos = snapped;
      } else {
        targetPos = Math.round(targetPos);
      }
      needsRender = true;
    }
  }

  function onPointerLeave() {
    if (isDragging) return;
    hoveredPrint = null;
    for (let i = 0; i < N; i++) prints[i].hoverTarget = 0;
    needsRender = true;
  }

  // Non-hijacking wheel: NEVER block normal vertical page scroll!
  // Only turns the ring on horizontal trackpad/mouse wheel OR Shift+wheel.
  function onWheel(e) {
    if (destroyed || e.ctrlKey) return;
    const isHorizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.15 && Math.abs(e.deltaX) > 2;
    const isShiftWheel = e.shiftKey && Math.abs(e.deltaY) > 2;
    if (!isHorizontal && !isShiftWheel) return;

    e.preventDefault();
    if (mode === 'open' || mode === 'opening') {
      closeInspection();
      return;
    }
    const raw = isHorizontal ? e.deltaX : e.deltaY;
    const px = e.deltaMode === 1 ? raw * 33 : e.deltaMode === 2 ? raw * H : raw;
    targetPos += px / stepDistanceAt(ringPos);
    clearTimeout(wheelSnapTimer);
    wheelSnapTimer = window.setTimeout(() => {
      targetPos = Math.round(targetPos);
      needsRender = true;
    }, 160);
    needsRender = true;
  }

  function onKeyDown(e) {
    if (destroyed) return;
    if (e.key === 'Escape' && (mode === 'open' || mode === 'opening')) {
      e.preventDefault();
      closeInspection();
      return;
    }
    const focusedInside = containerEl.contains(document.activeElement);
    if (!focusedInside) return;
    const onButton = document.activeElement?.tagName === 'BUTTON';

    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (mode !== 'ring') closeInspection();
      else addGlide(-1, 1.05);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (mode !== 'ring') closeInspection();
      else addGlide(1, 1.05);
    } else if (e.key === 'ArrowUp' && mode === 'ring') {
      e.preventDefault();
      pitchTarget = clamp(pitchTarget - 14 * DEG, -20 * DEG, 78 * DEG);
      needsRender = true;
    } else if (e.key === 'ArrowDown' && mode === 'ring') {
      e.preventDefault();
      pitchTarget = clamp(pitchTarget + 14 * DEG, -20 * DEG, 78 * DEG);
      needsRender = true;
    } else if ((e.key === 'Enter' || e.key === ' ') && !onButton) {
      e.preventDefault();
      if (mode === 'ring') openInspection(Math.round(ringPos));
      else closeInspection();
    }
  }

  function onPrevClick() {
    if (mode !== 'ring') closeInspection();
    else addGlide(-1, 1.05);
  }

  function onNextClick() {
    if (mode !== 'ring') closeInspection();
    else addGlide(1, 1.05);
  }

  function onFrontClick() {
    if (mode !== 'ring') {
      closeInspection();
    }
    pitchTarget = 0;
    needsRender = true;
  }

  function onOpenGraphClick() {
    const cluster = itemsData[openIdx];
    if (!cluster) return;
    const variants = cluster.variants && cluster.variants.length ? cluster.variants : [cluster.lead];
    const variant = variants[activeVariantIdx] || cluster.lead;
    if (typeof onInspectInGraph === 'function') {
      onInspectInGraph(cluster, variant);
    }
  }

  const closeButtons = Array.from(containerEl.querySelectorAll('[data-ring-close]'));
  closeButtons.forEach((btn) => btn.addEventListener('click', closeInspection));

  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('pointerleave', onPointerLeave);
  stageEl.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('keydown', onKeyDown);

  prevBtn?.addEventListener('click', onPrevClick);
  nextBtn?.addEventListener('click', onNextClick);
  frontBtn?.addEventListener('click', onFrontClick);
  openGraphBtn?.addEventListener('click', onOpenGraphClick);

  function onContextLost(e) {
    e.preventDefault();
  }
  canvas.addEventListener('webglcontextlost', onContextLost);

  /* ---------- RAF Loop (2 equal simulation substeps/frame) ---------- */
  function loop(nowMs) {
    rafId = 0;
    if (destroyed || !active) return;

    const nowSec = nowMs * 0.001;
    const rawDt = nowSec - lastFrameTime;
    lastFrameTime = nowSec;
    const dt = clamp(rawDt, 1 / 240, 1 / 30);

    // Two equal substeps for rock-solid spring-damped paper physics
    stepPhysics(dt * 0.5, nowSec);
    stepPhysics(dt * 0.5, nowSec);

    renderFrame(nowSec);
    rafId = requestAnimationFrame(loop);
  }

  function startLoop() {
    if (!rafId && active && !destroyed) {
      lastFrameTime = performance.now() * 0.001;
      rafId = requestAnimationFrame(loop);
    }
  }

  /* ---------- Init ---------- */
  computeLayout(true);
  updateCaption(START_INDEX, false);
  renderFrame(performance.now() * 0.001);
  startLoop();

  return {
    setTheme(theme) {
      themeName = theme === 'light' ? 'light' : 'dark';
      palette = PALETTES[themeName];
      for (let i = 0; i < N; i++) {
        const u = prints[i].mat.uniforms;
        u.uBgColor.value.copy(palette.bg);
        u.uBorderColor.value.copy(palette.paperBorder);
        u.uBackMix.value = palette.backMix;
        u.uBackLift.value = palette.backLift;
      }
      railMat.uniforms.uDotColor.value.copy(palette.dot);
      railMat.uniforms.uBgColor.value.copy(palette.bg);
      markerOuterMat.color.copy(palette.ink);
      markerInnerMat.color.copy(palette.bg);
      needsRender = true;
      if (active) renderFrame(performance.now() * 0.001);
    },
    setActive(bool) {
      const next = Boolean(bool);
      if (next === active) return;
      active = next;
      if (active) {
        needsRender = true;
        startLoop();
      } else if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    },
    resize() {
      if (destroyed) return;
      computeLayout(true);
      renderFrame(performance.now() * 0.001);
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      active = false;
      clearTimeout(wheelSnapTimer);
      clearTimeout(soak.hoverTimer);
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }

      closeButtons.forEach((btn) => btn.removeEventListener('click', closeInspection));
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      stageEl.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      canvas.removeEventListener('webglcontextlost', onContextLost);

      prevBtn?.removeEventListener('click', onPrevClick);
      nextBtn?.removeEventListener('click', onNextClick);
      frontBtn?.removeEventListener('click', onFrontClick);
      openGraphBtn?.removeEventListener('click', onOpenGraphClick);

      for (let i = 0; i < N; i++) {
        scene.remove(prints[i].mesh);
        prints[i].mat.dispose();
        prints[i].placeholderTex.dispose();
      }
      sharedPrintGeo.dispose();

      for (const entry of textureCache.values()) {
        if (entry.tex) entry.tex.dispose();
      }
      textureCache.clear();

      scene.remove(railMesh);
      if (railGeo) railGeo.dispose();
      railMat.dispose();

      scene.remove(markerGroup);
      markerOuterGeo.dispose();
      markerInnerGeo.dispose();
      markerOuterMat.dispose();
      markerInnerMat.dispose();

      renderer.dispose();

      if (createdDiff && diffEl?.parentNode) diffEl.parentNode.removeChild(diffEl);
      if (createdReturn && returnBtn?.parentNode) returnBtn.parentNode.removeChild(returnBtn);
      if (createdNumbers && numbersEl?.parentNode) numbersEl.parentNode.removeChild(numbersEl);
      if (createdCanvas && canvas?.parentNode) canvas.parentNode.removeChild(canvas);
    },
  };
}
