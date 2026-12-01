import * as THREE from 'three';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const outCubic = (t) => 1 - (1 - t) ** 3;
const span = (p, a, b) => clamp((p - a) / (b - a));

const CARD_W = 2.1;
const CARD_H = 1.32;
const GAP = 0.03;
const STEP = CARD_W + GAP;
const NX = 28;
const NY = 3;
const GZ = 8;
const FOV = 35;
const SAMPLES = 1200;
const PH0 = -1.5;
const PH1 = Math.PI * 2 + 1.35;
const RIB_A = 0.14;
const RIB_B = 0.63;

const VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAGMENT_SHADER = /* glsl */ `
uniform sampler2D uMap;
uniform vec2 uCover;
uniform vec3 uAccent;
uniform float uAspect;
uniform float uReady;
uniform float uRadius;
uniform float uVelocity;
uniform float uDir;
uniform float uHover;
uniform float uLanded;
uniform float uDark;
uniform float uTime;

varying vec2 vUv;

vec3 sampleCover(vec2 uv) {
  vec2 cuv = (uv - 0.5) * uCover + 0.5;
  return texture2D(uMap, clamp(cuv, 0.002, 0.998)).rgb;
}

void main() {
  // Analytic rounded rectangle SDF in aspect-corrected space
  vec2 q = (abs(vUv - 0.5) - 0.5) * vec2(uAspect, 1.0) + uRadius;
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadius;
  float px = max(fwidth(d), 0.0015);
  float alpha = 1.0 - smoothstep(-px, px, d);
  if (alpha < 0.01) discard;

  // Never mirror imagery on back-facing near-pass ribbon segments
  vec2 uv = vUv;
  if (!gl_FrontFacing) uv.x = 1.0 - uv.x;

  // Velocity-driven RGB chromatic shimmer & directional kinetic blur
  float vel = clamp(uVelocity, 0.0, 1.0);
  float ca = vel * (0.026 - 0.012 * uLanded);
  vec3 imgCol;
  if (uReady > 0.5) {
    if (ca > 0.0004) {
      float dir = uDir;
      vec2 shift = vec2(ca * dir, ca * 0.14 * dir);
      vec2 blurOff = vec2(ca * 0.45 * dir, 0.0);
      vec3 cR = mix(sampleCover(uv + shift), sampleCover(uv + shift + blurOff), 0.35);
      vec3 cG = mix(sampleCover(uv), 0.5 * (sampleCover(uv + blurOff) + sampleCover(uv - blurOff)), 0.30 * vel);
      vec3 cB = mix(sampleCover(uv - shift), sampleCover(uv - shift - blurOff), 0.35);
      imgCol = vec3(cR.r, cG.g, cB.b);
      // Subtle kinetic luminance sheen during high-velocity scroll
      float shimmer = sin((uv.x * 6.0 - uTime * 4.5 * dir)) * 0.5 + 0.5;
      imgCol += uAccent * (vel * 0.085 * shimmer);
    } else {
      imgCol = sampleCover(uv);
    }
  } else {
    imgCol = mix(vec3(0.89, 0.88, 0.86), vec3(0.075, 0.08, 0.095), uDark);
  }

  // Gentle vignette & bottom readability scrim once settled in Taxonomy Grid
  float bottomScrim = smoothstep(0.42, 0.0, vUv.y) * uLanded * (0.48 - 0.12 * uHover);
  vec3 scrimTint = mix(vec3(0.06, 0.07, 0.10), vec3(0.03, 0.04, 0.06), uDark);
  imgCol = mix(imgCol, scrimTint, bottomScrim);

  // Hover illumination & subtle specular sweep on landed cards
  if (uHover > 0.001) {
    float spot = 1.0 - length((vUv - vec2(0.5, 0.55)) * vec2(1.1, 1.3));
    float sheen = smoothstep(0.65, 1.0, sin((vUv.x * 1.6 + vUv.y * 0.9) * 3.14159 - uTime * 1.4));
    imgCol *= 1.0 + uHover * (0.10 + 0.08 * clamp(spot, 0.0, 1.0));
    imgCol += mix(uAccent, vec3(1.0), 0.5) * (uHover * 0.06 * sheen);
  }

  // Analytic taxonomy-colored border rim + chromatic edge flash
  float rimW = mix(0.014, 0.022, uHover);
  float edge = smoothstep(-rimW - px, -rimW * 0.25, d);
  float innerGlow = smoothstep(-0.085, 0.0, d) * uHover * 0.22;

  vec3 baseRim = mix(vec3(0.18, 0.19, 0.23), vec3(0.96, 0.95, 0.92), uDark);
  vec3 rimColor = mix(baseRim, uAccent, mix(0.42, 0.95, max(uHover, vel * 0.85)));
  float rimStrength = mix(0.24, 0.88, uHover) + vel * 0.28;

  // Prismatic edge hue split during rapid scroll
  if (vel > 0.02) {
    vec3 prism = vec3(
      0.5 + 0.5 * sin(vUv.x * 9.0 + uTime * 5.0),
      0.5 + 0.5 * sin(vUv.x * 9.0 + uTime * 5.0 + 2.094),
      0.5 + 0.5 * sin(vUv.x * 9.0 + uTime * 5.0 + 4.188)
    );
    rimColor = mix(rimColor, prism, vel * 0.45);
  }

  vec3 col = imgCol + uAccent * innerGlow;
  col = mix(col, rimColor, clamp(edge * rimStrength, 0.0, 1.0));

  gl_FragColor = vec4(col, alpha);
}
`;

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function makeFallbackTexture(card) {
  const cvs = document.createElement('canvas');
  cvs.width = 512;
  cvs.height = 320;
  const ctx = cvs.getContext('2d');
  ctx.fillStyle = '#11131a';
  ctx.fillRect(0, 0, 512, 320);

  const grad = ctx.createRadialGradient(256, 160, 20, 256, 160, 260);
  grad.addColorStop(0, (card.color || '#38bdf8') + '44');
  grad.addColorStop(1, 'rgba(10,12,18,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 320);

  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  for (let x = 32; x < 512; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 320);
    ctx.stroke();
  }
  for (let y = 32; y < 320; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  ctx.fillStyle = card.color || '#38bdf8';
  ctx.font = '600 18px "IBM Plex Mono", monospace';
  ctx.fillText((card.label || card.taxonomyName || 'EXHIBIT').toUpperCase(), 28, 258);
  ctx.fillStyle = '#f4f1ea';
  ctx.font = '500 20px "Inter Tight", system-ui, sans-serif';
  ctx.fillText((card.title || '').slice(0, 38), 28, 288);

  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.NoColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

export function initRibbonGrid(sectionEl, { cards = [], taxonomy = [], onSelectCard } = {}) {
  if (!sectionEl) {
    return {
      updateScroll() {},
      setTheme() {},
      setActive() {},
      resize() {},
      destroy() {},
    };
  }

  let active = true;
  let destroyed = false;
  let rafId = 0;
  let needsRender = true;

  const query = (sel, fallbackId) =>
    sectionEl.querySelector(sel) || (fallbackId ? document.getElementById(fallbackId) : null);

  const stageEl = sectionEl.querySelector('#ribbon-stage, .ribbon-stage, .stage') || sectionEl;
  let canvas = stageEl.querySelector('#ribbon-canvas, #ribbon-gl, canvas');
  let createdCanvas = false;
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'ribbon-canvas';
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;';
    stageEl.appendChild(canvas);
    createdCanvas = true;
  }

  const l1El = query('#ribbon-l1', 'ribbon-l1');
  const l2El = query('#ribbon-l2', 'ribbon-l2');
  const capEl = query('#ribbon-cap', 'ribbon-cap');
  const crossEl = query('#ribbon-cross', 'ribbon-cross');
  const ruleEl = query('#ribbon-rule', 'ribbon-rule');
  const ruleFillEl = ruleEl ? ruleEl.querySelector('.ribbon-rule__fill') : null;
  const glowEl = query('#ribbon-glow', 'ribbon-glow');
  const legendEl = query('#ribbon-legend', 'ribbon-legend');
  let pillEl = query('#ribbon-pill', 'ribbon-pill');
  let createdPill = false;

  if (!pillEl) {
    pillEl = document.createElement('div');
    pillEl.id = 'ribbon-pill';
    pillEl.style.cssText =
      'position:absolute;left:0;top:0;z-index:12;pointer-events:none;opacity:0;transition:opacity 0.16s ease;white-space:nowrap;';
    stageEl.appendChild(pillEl);
    createdPill = true;
  }
  const pillDotEl = pillEl.querySelector('.ribbon-pill__dot');
  const pillTextEl = pillEl.querySelector('.ribbon-pill__text');

  // Populate taxonomy legend if not already filled by orchestrator
  if (legendEl && !legendEl.children.length && (taxonomy?.length || cards?.length)) {
    const items = taxonomy?.length ? taxonomy : cards.slice(0, 6);
    legendEl.innerHTML = items
      .map(
        (t) =>
          `<li class="ribbon-legend__item">` +
          `<span class="ribbon-legend__dot" style="background:${escapeHtml(t.color || '#38bdf8')}"></span>` +
          `<span>${escapeHtml(t.short || t.name || t.label || '')}</span>` +
          `</li>`
      )
      .join('');
  }

  // Create lightweight micro-label overlay for the 6 landed Taxonomy Grid cards
  let labelsLayer = stageEl.querySelector('.ribbon-card-labels');
  let createdLabels = false;
  if (!labelsLayer) {
    labelsLayer = document.createElement('div');
    labelsLayer.className = 'ribbon-card-labels';
    labelsLayer.setAttribute('aria-hidden', 'true');
    labelsLayer.style.cssText =
      'position:absolute;inset:0;pointer-events:none;z-index:6;overflow:hidden;';
    stageEl.appendChild(labelsLayer);
    createdLabels = true;
  }

  /* ---------- WebGL Renderer & Scene ---------- */
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);

  /* ---------- CatmullRomCurve3 Ribbon Rail (161 ctrl pts -> 1201 arc-length samples) ---------- */
  let path = null;
  let PATH_L = 1;
  const pathP = [];
  const pathT = [];

  function buildPath() {
    const pts = [];
    for (let i = 0; i <= 160; i++) {
      const t = i / 160;
      const ph = mix(PH0, PH1, t);
      const cs = Math.cos(ph);
      const u = 2 * t - 1;
      const depth = cs > 0 ? 7.6 + 16.4 * Math.pow(cs, 0.9) : 7.6 + 2.2 * cs;
      const edge = 0.84 + 0.5 * span(0.14 - t, 0, 0.14) + 0.8 * span(t, 0.84, 1);
      pts.push(
        new THREE.Vector3(
          edge * Math.sin(ph) * depth * 0.561,
          0.5 * Math.sign(u) * Math.pow(Math.abs(u), 1.4) * depth * 0.63,
          -depth
        )
      );
    }
    path = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    path.arcLengthDivisions = 1500;
    PATH_L = path.getLength();
    pathP.length = 0;
    pathT.length = 0;
    for (let i = 0; i <= SAMPLES; i++) {
      const u = i / SAMPLES;
      pathP.push(path.getPointAt(u));
      pathT.push(path.getTangentAt(u));
    }
  }
  buildPath();

  function sampleRail(s, op, ot) {
    const f = clamp(s / PATH_L) * SAMPLES;
    const i = Math.min(SAMPLES - 1, Math.floor(f));
    const k = f - i;
    op.lerpVectors(pathP[i], pathP[i + 1], k);
    ot.lerpVectors(pathT[i], pathT[i + 1], k).normalize();
  }

  /* ---------- Build 8 Multimodal Exhibit Cards ---------- */
  const taxById = new Map((taxonomy || []).map((t) => [t.id, t]));
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);
  let isDark = (document.documentElement.dataset.theme || 'dark') !== 'light';

  const cardList = (cards || []).slice(0, 8).map((data, i) => {
    const taxMeta = taxById.get(data.taxonomyId);
    const accentHex = data.color || taxMeta?.color || '#38bdf8';
    const accentColor = new THREE.Color(accentHex);

    const placeholder = new THREE.DataTexture(new Uint8Array([20, 22, 28, 255]), 1, 1);
    placeholder.colorSpace = THREE.NoColorSpace;
    placeholder.needsUpdate = true;

    const geo = new THREE.PlaneGeometry(1, 1, NX, NY);
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      transparent: true,
      side: THREE.DoubleSide,
      uniforms: {
        uMap: { value: placeholder },
        uCover: { value: new THREE.Vector2(1, 1) },
        uAccent: { value: accentColor },
        uAspect: { value: CARD_W / CARD_H },
        uReady: { value: 0 },
        uRadius: { value: 0.022 },
        uVelocity: { value: 0 },
        uDir: { value: 1 },
        uHover: { value: 0 },
        uLanded: { value: 0 },
        uDark: { value: isDark ? 1 : 0 },
        uTime: { value: 0 },
      },
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    scene.add(mesh);

    const item = {
      i,
      data,
      label: data.label || data.taxonomyName || `Class ${i + 1}`,
      taxonomyName: data.taxonomyName || data.label || `Taxonomy ${i + 1}`,
      title: data.title || '',
      count: data.count ?? taxMeta?.count ?? 0,
      color: accentHex,
      geo,
      mat,
      mesh,
      tex: placeholder,
      rect: null,
      hover: 0,
      hoverTarget: 0,
      landedQ: 0,
      labelEl: null,
    };

    // Load real exhibit image
    if (data.image) {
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

        const va = (img.naturalWidth || 1) / (img.naturalHeight || 1);
        const ca = CARD_W / CARD_H;
        mat.uniforms.uCover.value.set(va > ca ? ca / va : 1, va > ca ? 1 : va / ca);
        mat.uniforms.uMap.value = tex;
        mat.uniforms.uReady.value = 1;
        if (item.tex && item.tex !== tex) item.tex.dispose();
        item.tex = tex;
        needsRender = true;
      };
      img.onerror = () => {
        if (destroyed) return;
        const fb = makeFallbackTexture(data);
        mat.uniforms.uMap.value = fb;
        mat.uniforms.uCover.value.set(1, 1);
        mat.uniforms.uReady.value = 1;
        if (item.tex && item.tex !== fb) item.tex.dispose();
        item.tex = fb;
        needsRender = true;
      };
      img.src = data.image;
    }

    // Create minimal editorial label overlay for the 6 grid slots
    if (i < 6) {
      const el = document.createElement('div');
      el.className = 'ribbon-card-tag';
      el.style.cssText =
        'position:absolute;left:0;top:0;opacity:0;transform:translate3d(-9999px,-9999px,0);' +
        'display:flex;align-items:center;justify-content:space-between;gap:8px;' +
        'padding:6px 10px;border-radius:6px;pointer-events:none;' +
        'font:500 11px/1.2 "IBM Plex Mono",monospace;letter-spacing:0.05em;text-transform:uppercase;' +
        'color:#f4f1ea;text-shadow:0 1px 6px rgba(0,0,0,0.75);transition:opacity 0.18s ease;';
      el.innerHTML =
        `<span style="display:inline-flex;align-items:center;gap:6px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">` +
        `<i style="width:7px;height:7px;border-radius:50%;flex:none;background:${escapeHtml(accentHex)};box-shadow:0 0 8px ${escapeHtml(accentHex)};"></i>` +
        `<span style="overflow:hidden;text-overflow:ellipsis;">${String(i + 1).padStart(2, '0')} · ${escapeHtml(item.label)}</span>` +
        `</span>` +
        `<span style="opacity:0.78;flex:none;font-variant-numeric:tabular-nums;">${Number(item.count || 0).toLocaleString()}</span>`;
      labelsLayer.appendChild(el);
      item.labelEl = el;
    }

    return item;
  });

  /* ---------- Layout & Responsive Projection ---------- */
  let W = 1;
  let H = 1;
  let asp = 1;
  let cols = 3;
  let rows = 2;
  let tanH = 0.3153;

  function resize() {
    if (destroyed) return;
    const rect = stageEl.getBoundingClientRect();
    W = Math.max(1, Math.round(rect.width || window.innerWidth));
    H = Math.max(1, Math.round(rect.height || window.innerHeight));
    asp = W / H;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(W, H, false);

    camera.aspect = asp;
    camera.fov = asp < 16 / 9 ? (Math.atan(0.561 / asp) * 360) / Math.PI : FOV;
    camera.updateProjectionMatrix();
    tanH = Math.tan((camera.fov * Math.PI) / 360);

    cols = asp < 0.9 ? 2 : 3;
    rows = asp < 0.9 ? 3 : 2;
    needsRender = true;
    renderFrame(performance.now() * 0.001);
  }

  function gridSlot(i) {
    const vh = 2 * GZ * tanH;
    const vw = vh * asp;
    const gw = vw * (cols === 3 ? 0.74 : 0.88);
    const gap = gw * 0.017;
    const cw = (gw - gap * (cols - 1)) / cols;
    const ch = cw / (CARD_W / CARD_H);
    const gh = ch * rows + gap * 1.6 * (rows - 1);
    const c = i % cols;
    const r = Math.floor(i / cols);
    return {
      x: -gw / 2 + cw / 2 + c * (cw + gap),
      y: gh / 2 - ch / 2 - r * (ch + gap * 1.6),
      w: cw,
      h: ch,
      vw,
      vh,
      c,
      r,
    };
  }

  /* ---------- Geometry Posing ---------- */
  const op = new THREE.Vector3();
  const ot = new THREE.Vector3();
  const up = new THREE.Vector3();
  const Y_AXIS = new THREE.Vector3(0, 1, 0);
  const vp = new THREE.Vector3();

  function poseRibbon(c, head) {
    const pos = c.geo.attributes.position;
    const centre = head - c.i * STEP;
    for (let iy = 0; iy <= NY; iy++) {
      const lv = 0.5 - iy / NY;
      for (let ix = 0; ix <= NX; ix++) {
        const k = iy * (NX + 1) + ix;
        const lu = ix / NX - 0.5;
        sampleRail(centre + lu * CARD_W, op, ot);
        up.copy(Y_AXIS).addScaledVector(ot, -Y_AXIS.dot(ot)).normalize();
        vp.copy(op).addScaledVector(up, lv * CARD_H);
        pos.setXYZ(k, vp.x, vp.y, vp.z);
      }
    }
    pos.needsUpdate = true;
  }

  function poseGrid(c, q) {
    const g = gridSlot(c.i);
    const pos = c.geo.attributes.position;
    const dx = (g.c - (cols - 1) / 2) * 1.2;
    const dy = g.r < rows / 2 ? 1 : -1;
    const ox = dx * g.vw * 0.62 * (1 - q);
    const oy = dy * g.vh * (cols === 3 && g.c === 1 ? 0.95 : 0.34) * (1 - q);
    const tilt = (1 - q) * 0.22 * (g.c - 1 || 0.5) * dy;
    const cs = Math.cos(tilt);
    const sn = Math.sin(tilt);

    const hScale = 1 + c.hover * 0.024;
    const zLift = c.hover * 0.26;
    const w = g.w * hScale;
    const h = g.h * hScale;

    for (let iy = 0; iy <= NY; iy++) {
      const y = (0.5 - iy / NY) * h;
      for (let ix = 0; ix <= NX; ix++) {
        const k = iy * (NX + 1) + ix;
        const x = (ix / NX - 0.5) * w;
        const bow = -(1 - q) * 0.6 * Math.sin((ix / NX) * Math.PI);
        pos.setXYZ(
          k,
          g.x + ox + x * cs - y * sn,
          g.y + oy + x * sn + y * cs,
          -GZ + bow + zLift
        );
      }
    }
    pos.needsUpdate = true;
    c.rect = g;
  }

  /* ---------- Scroll & Hover State ---------- */
  let target = 0;
  let p = 0;
  let smoothVel = 0;
  let smoothDir = 1;
  let hoveredCard = null;

  function renderFrame(timeSec) {
    const pp = p;

    // 1) Two-part counter-gliding headline + caption + hairlines
    const rise = 1 - outCubic(span(pp, 0, 0.12));
    const run = mix(-50, 76, span(pp, 0, 0.58));
    if (l1El) l1El.style.transform = `translate3d(${run.toFixed(3)}vw, ${(rise * 34).toFixed(3)}vh, 0)`;
    if (l2El) l2El.style.transform = `translate3d(${(-run).toFixed(3)}vw, ${(rise * 34).toFixed(3)}vh, 0)`;

    if (capEl) {
      const capA = 1 - span(pp, 0.52, 0.57);
      capEl.style.opacity = capA.toFixed(3);
      capEl.style.transform = `translate(-50%, calc(-50% + ${(rise * 34).toFixed(3)}vh))`;
    }

    const intro = 1 - span(pp, 0, 0.06);
    if (crossEl) crossEl.style.opacity = intro.toFixed(3);
    if (glowEl) glowEl.style.opacity = intro.toFixed(3);

    if (ruleEl) {
      ruleEl.style.transform = `scaleX(${ease(span(pp, 0.72, 0.86)).toFixed(4)})`;
    }
    if (ruleFillEl) {
      ruleFillEl.style.transform = 'scaleX(1)';
    }
    if (legendEl) {
      legendEl.style.opacity = ease(span(pp, 0.74, 0.90)).toFixed(3);
    }

    // 2) Ribbon rail -> seamless 3x2 Taxonomy Grid landing
    const pr = span(pp, RIB_A, RIB_B);
    const totalTravel = PATH_L + cardList.length * STEP;
    const head = mix(0, totalTravel, pr);

    for (let idx = 0; idx < cardList.length; idx++) {
      const c = cardList[idx];
      const s = head - c.i * STEP;
      const end = PATH_L - CARD_W;

      c.mat.uniforms.uVelocity.value = smoothVel;
      c.mat.uniforms.uDir.value = smoothDir;
      c.mat.uniforms.uTime.value = timeSec;
      c.mat.uniforms.uHover.value = c.hover;

      if (s < end) {
        c.mesh.visible = s > CARD_W;
        c.rect = null;
        c.landedQ = 0;
        c.mat.uniforms.uLanded.value = 0;
        if (c.mesh.visible) poseRibbon(c, head);
      } else if (c.i < cols * rows) {
        const st = mix(RIB_A, RIB_B, (end + c.i * STEP) / totalTravel);
        const q = outCubic(span(pp, st, st + 0.13));
        c.mesh.visible = q > 0.001;
        c.landedQ = q;
        c.mat.uniforms.uLanded.value = q;
        if (c.mesh.visible) poseGrid(c, q);
      } else {
        c.mesh.visible = false;
        c.rect = null;
        c.landedQ = 0;
        c.mat.uniforms.uLanded.value = 0;
      }

      // Position minimal taxonomy micro-label anchored to the bottom of each landed card
      if (c.labelEl) {
        if (c.rect && c.landedQ > 0.72) {
          const g = c.rect;
          const sx = ((g.x - g.w * 0.5) / g.vw + 0.5) * W;
          const sy = (0.5 - (g.y - g.h * 0.5) / g.vh) * H;
          const sw = (g.w / g.vw) * W;
          const lblAlpha = clamp((c.landedQ - 0.72) / 0.25) * (0.86 + 0.14 * c.hover);
          c.labelEl.style.opacity = lblAlpha.toFixed(3);
          c.labelEl.style.width = `${Math.max(80, Math.round(sw - 12))}px`;
          c.labelEl.style.transform = `translate3d(${Math.round(sx + 6)}px, ${Math.round(sy - 30)}px, 0)`;
        } else {
          c.labelEl.style.opacity = '0';
        }
      }
    }

    renderer.render(scene, camera);
  }

  /* ---------- Pointer Hover & Click ---------- */
  function hitTest(clientX, clientY) {
    if (p <= 0.78) return null;
    const rect = stageEl.getBoundingClientRect();
    const lx = clientX - rect.left;
    const ly = clientY - rect.top;
    if (lx < 0 || ly < 0 || lx > rect.width || ly > rect.height) return null;
    const nx = lx / Math.max(1, rect.width) - 0.5;
    const ny = 0.5 - ly / Math.max(1, rect.height);
    for (let i = 0; i < cardList.length; i++) {
      const c = cardList[i];
      const g = c.rect;
      if (!g || c.landedQ < 0.85) continue;
      const x = nx * g.vw;
      const y = ny * g.vh;
      if (Math.abs(x - g.x) < g.w * 0.5 && Math.abs(y - g.y) < g.h * 0.5) {
        return c;
      }
    }
    return null;
  }

  function updatePill(hit, clientX, clientY) {
    if (!pillEl) return;
    if (!hit) {
      pillEl.style.opacity = '0';
      pillEl.classList.remove('is-visible');
      return;
    }
    const isFixed = window.getComputedStyle(pillEl).position === 'fixed';
    const rect = stageEl.getBoundingClientRect();
    const lx = isFixed ? clientX : clientX - rect.left;
    const ly = isFixed ? clientY : clientY - rect.top;
    const maxW = isFixed ? window.innerWidth : rect.width;
    const maxH = isFixed ? window.innerHeight : rect.height;
    const shortTitle =
      hit.title.length > 44 ? `${hit.title.slice(0, 42).trim()}…` : hit.title;

    if (pillEl.dataset.cardId !== String(hit.data.id || hit.i)) {
      pillEl.dataset.cardId = String(hit.data.id || hit.i);
      if (pillDotEl && pillTextEl) {
        pillDotEl.style.background = hit.color;
        pillDotEl.style.boxShadow = `0 0 10px ${hit.color}`;
        pillTextEl.textContent = `${hit.label.toUpperCase()} · ${Number(hit.count || 0).toLocaleString()} — ${shortTitle}`;
      } else {
        pillEl.innerHTML =
          `<span class="pill-dot" style="display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:7px;vertical-align:middle;background:${escapeHtml(hit.color)};"></span>` +
          `<strong style="font-weight:600;margin-right:6px;">${escapeHtml(hit.label)}</strong>` +
          `<span style="opacity:0.72;margin-right:6px;font-variant-numeric:tabular-nums;">${Number(hit.count || 0).toLocaleString()}</span>` +
          `<span style="opacity:0.45;margin-right:6px;">·</span>` +
          `<span style="opacity:0.9;">${escapeHtml(shortTitle)}</span>`;
      }
    }

    pillEl.style.opacity = '1';
    pillEl.classList.add('is-visible');
    const pw = pillEl.offsetWidth || 240;
    const ph = pillEl.offsetHeight || 32;
    const x = lx + 16 + pw > maxW - 12 ? Math.max(12, lx - pw - 14) : lx + 16;
    const y = ly + 18 + ph > maxH - 12 ? Math.max(12, ly - ph - 14) : ly + 18;
    pillEl.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
  }

  function onPointerMove(e) {
    if (destroyed) return;
    const hit = hitTest(e.clientX, e.clientY);
    hoveredCard = hit;
    for (let i = 0; i < cardList.length; i++) {
      cardList[i].hoverTarget = cardList[i] === hit ? 1 : 0;
    }
    stageEl.style.cursor = hit ? 'pointer' : '';
    updatePill(hit, e.clientX, e.clientY);
    needsRender = true;
  }

  function onPointerLeave() {
    hoveredCard = null;
    for (let i = 0; i < cardList.length; i++) {
      cardList[i].hoverTarget = 0;
    }
    stageEl.style.cursor = '';
    if (pillEl) {
      pillEl.style.opacity = '0';
      pillEl.classList.remove('is-visible');
    }
    needsRender = true;
  }

  function onClick(e) {
    if (destroyed) return;
    const hit = hitTest(e.clientX, e.clientY);
    if (hit && typeof onSelectCard === 'function') {
      onSelectCard(hit.data);
    }
  }

  stageEl.addEventListener('pointermove', onPointerMove);
  stageEl.addEventListener('pointerleave', onPointerLeave);
  stageEl.addEventListener('click', onClick);

  /* ---------- RAF Loop ---------- */
  function loop(now) {
    rafId = 0;
    if (destroyed || !active) return;

    const diff = target - p;
    if (Math.abs(diff) < 0.00005) {
      p = target;
    } else {
      p += diff * 0.09;
      needsRender = true;
    }

    // Velocity-driven chromatic aberration envelope (settles crystal sharp at rest)
    const rawVel = clamp(Math.abs(diff) * 16.5, 0, 1);
    smoothVel += (rawVel - smoothVel) * (rawVel > smoothVel ? 0.24 : 0.11);
    if (smoothVel < 0.0008) smoothVel = 0;
    else needsRender = true;

    if (Math.abs(diff) > 0.0002) {
      const dSign = diff >= 0 ? 1 : -1;
      smoothDir += (dSign - smoothDir) * 0.22;
    }

    // Smooth card hover illumination
    for (let i = 0; i < cardList.length; i++) {
      const c = cardList[i];
      const hd = c.hoverTarget - c.hover;
      if (Math.abs(hd) > 0.001) {
        c.hover += hd * 0.16;
        needsRender = true;
      } else {
        c.hover = c.hoverTarget;
      }
    }

    if (p <= 0.78 && hoveredCard) {
      hoveredCard = null;
      stageEl.style.cursor = '';
      if (pillEl) {
        pillEl.style.opacity = '0';
        pillEl.classList.remove('is-visible');
      }
      for (let i = 0; i < cardList.length; i++) cardList[i].hoverTarget = 0;
    }

    if (needsRender) {
      needsRender = false;
      renderFrame(now * 0.001);
    }

    rafId = requestAnimationFrame(loop);
  }

  function startLoop() {
    if (!rafId && active && !destroyed) {
      rafId = requestAnimationFrame(loop);
    }
  }

  resize();
  startLoop();

  return {
    updateScroll(progress) {
      const next = clamp(Number(progress) || 0, 0, 1);
      if (Math.abs(next - target) > 1e-6) {
        target = next;
        needsRender = true;
        if (active) startLoop();
      }
    },
    setTheme(theme) {
      isDark = theme !== 'light';
      const darkVal = isDark ? 1 : 0;
      for (let i = 0; i < cardList.length; i++) {
        cardList[i].mat.uniforms.uDark.value = darkVal;
      }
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
    resize,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      active = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      stageEl.removeEventListener('pointermove', onPointerMove);
      stageEl.removeEventListener('pointerleave', onPointerLeave);
      stageEl.removeEventListener('click', onClick);
      stageEl.style.cursor = '';

      for (let i = 0; i < cardList.length; i++) {
        const c = cardList[i];
        scene.remove(c.mesh);
        c.geo.dispose();
        c.mat.dispose();
        if (c.tex) c.tex.dispose();
      }
      renderer.dispose();

      if (createdLabels && labelsLayer.parentNode) labelsLayer.parentNode.removeChild(labelsLayer);
      if (createdPill && pillEl && pillEl.parentNode) pillEl.parentNode.removeChild(pillEl);
      if (createdCanvas && canvas && canvas.parentNode) canvas.parentNode.removeChild(canvas);
    },
  };
}
