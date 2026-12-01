import * as THREE from 'three';

/**
 * ACT II — Interactive 3D Geodesic Orbital Sphere of Real Evidence Cards
 * Directly inspired by orbit-spher-hero-interactive.mp4.
 *
 * Exports:
 *   initOrbitalSphere(containerEl, { items, onInspectInGraph })
 *     -> { setTheme(theme), setActive(bool), resize(), destroy() }
 */

const PLATFORM_LABELS = {
  reddit: 'REDDIT / FAKEDDIT',
  twitter: 'TWITTER / PHEME',
  fakenewsnet: 'FAKENEWSNET'
};

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isAuthenticItem(item) {
  const v = String(item?.verdict || item?.veracity || '').toLowerCase();
  return v === 'authentic' || v === 'true' || v === 'verified' || item?.taxonomyId === 0;
}

function getRimColorHex(item) {
  if (isAuthenticItem(item)) return '#34d399';
  return item?.color || '#a78bfa';
}

function normalizeItem(raw, idx) {
  const verdict = isAuthenticItem(raw) ? 'authentic' : 'disinfo';
  return {
    index: idx,
    id: raw?.id || `EXHIBIT_${idx}`,
    title: raw?.title || 'Untitled Evidence Frame',
    excerpt: raw?.excerpt || raw?.text || '',
    source: raw?.source || raw?.platform || 'archive',
    verdict,
    taxonomyId: typeof raw?.taxonomyId === 'number' ? raw.taxonomyId : (verdict === 'authentic' ? 0 : 1),
    taxonomyName: raw?.taxonomyName || raw?.taxonomy || (verdict === 'authentic' ? 'Authentic / Verified' : 'Disinformation'),
    color: getRimColorHex(raw),
    image: raw?.image || raw?.img || '',
    entities: Array.isArray(raw?.entities) ? raw.entities : [],
    degree: typeof raw?.degree === 'number' ? raw.degree : 0,
    clusterName: raw?.clusterName || raw?.cluster || 'Multimodal Archive'
  };
}

/**
 * Create a curved PlaneGeometry whose vertices hug a geodesic sphere of radius `sphereR`.
 */
function createCurvedCardGeometry(cardW, cardH, sphereR) {
  const geo = new THREE.PlaneGeometry(cardW, cardH, 12, 8);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    // Gentle spherical sag inward along -Z so card corners curve around the globe
    const r2 = x * x + y * y;
    const zOffset = -r2 / (2.0 * sphereR * 1.15);
    pos.setZ(i, zOffset);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Procedural shimmer fallback texture while WebP evidence images stream in (or if one fails).
 */
function createFallbackCardTexture(hexColor, isLight) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 96;
  const ctx = c.getContext('2d');
  if (!ctx) return new THREE.Texture();

  const grad = ctx.createLinearGradient(0, 0, 128, 96);
  if (isLight) {
    grad.addColorStop(0, '#ebe6de');
    grad.addColorStop(1, '#dcd5ca');
  } else {
    grad.addColorStop(0, '#12131c');
    grad.addColorStop(1, '#090a10');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 96);

  // Subtle veracity glow dot + grid hairlines
  const rad = ctx.createRadialGradient(64, 48, 4, 64, 48, 56);
  rad.addColorStop(0, `${hexColor}55`);
  rad.addColorStop(1, `${hexColor}00`);
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, 128, 96);

  ctx.strokeStyle = isLight ? 'rgba(20,20,30,0.08)' : 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  for (let x = 16; x < 128; x += 16) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 96); ctx.stroke();
  }
  for (let y = 16; y < 96; y += 16) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(128, y); ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------------------
// GLSL Shaders — Rounded-Corner Specular Evidence Cards
// ---------------------------------------------------------------------------

const CARD_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const CARD_FRAG = /* glsl */ `
  precision highp float;

  uniform sampler2D uMap;
  uniform float uTexAspect;
  uniform float uCardAspect;
  uniform vec3 uRimColor;
  uniform float uHover;
  uniform float uSelected;
  uniform float uDim;
  uniform float uFilterAlpha;
  uniform float uThemeLight;
  uniform float uTime;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  // Signed distance to rounded box in centered [-0.5, 0.5] UV space (aspect-corrected)
  float sdRoundedBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + vec2(r);
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
  }

  void main() {
    vec2 aspect = vec2(uCardAspect, 1.0);
    vec2 p = (vUv - 0.5) * aspect;
    vec2 halfSize = 0.5 * aspect;
    float radius = 0.095;
    float d = sdRoundedBox(p, halfSize, radius);

    // Smooth anti-aliased corner cutout
    float aa = 0.012;
    float mask = 1.0 - smoothstep(-aa, aa, d);
    if (mask < 0.01) discard;

    // Object-fit: cover UV transform so real photos never distort
    vec2 coverUv = vUv;
    float ratio = uTexAspect / max(uCardAspect, 0.001);
    if (ratio > 1.0) {
      coverUv.x = (vUv.x - 0.5) / ratio + 0.5;
    } else {
      coverUv.y = (vUv.y - 0.5) * ratio + 0.5;
    }
    coverUv = clamp(coverUv, 0.005, 0.995);

    vec3 texCol = texture2D(uMap, coverUv).rgb;

    // Subtle editorial contrast + soft vignette toward frame edges
    float edgeDist = length((vUv - 0.5) * vec2(1.15, 1.3));
    float vig = 1.0 - smoothstep(0.45, 0.95, edgeDist) * 0.28;
    texCol *= vig;

    // Soften/desaturate background cards when another card is focused
    float luma = dot(texCol, vec3(0.299, 0.587, 0.114));
    vec3 mutedCol = mix(texCol, vec3(luma) * mix(0.42, 0.86, uThemeLight), uDim * 0.72);
    vec3 col = mix(mutedCol, texCol * 1.06, max(uHover, uSelected));

    // Analytic glass rim border colored by veracity class
    float borderThickness = mix(0.022, 0.036, max(uHover, uSelected));
    float border = smoothstep(-borderThickness - 0.012, -borderThickness * 0.35, d) * mask;

    // Specular fresnel + diagonal glass sheen sweep on hover/select
    float fresnel = pow(1.0 - clamp(abs(dot(normalize(vNormalView), normalize(vViewDir))), 0.0, 1.0), 2.4);
    float sweepPos = fract(uTime * 0.32) * 2.4 - 0.7;
    float sweep = exp(-pow((vUv.x * 0.8 + vUv.y * 0.5 - sweepPos) * 5.2, 2.0)) * (uHover * 0.32 + uSelected * 0.16);

    vec3 rimCol = mix(uRimColor, vec3(1.0), 0.18 + uHover * 0.22);
    float rimStrength = mix(0.55, 1.0, max(uHover, uSelected)) * (1.0 - uDim * 0.55);

    col = mix(col, rimCol, border * rimStrength);
    col += rimCol * fresnel * (0.18 + uHover * 0.36 + uSelected * 0.28) * (1.0 - uDim * 0.6);
    col += vec3(1.0) * sweep;

    // Slight top-edge hairline reflection
    float topLine = smoothstep(0.955, 0.995, vUv.y) * (1.0 - border) * 0.16 * (1.0 - uDim * 0.7);
    col += vec3(1.0) * topLine;

    // Bottom subtle veracity indicator bar inside the card
    float bar = smoothstep(0.06, 0.025, vUv.y) * smoothstep(0.06, 0.10, vUv.x) * smoothstep(0.94, 0.90, vUv.x);
    col = mix(col, uRimColor, bar * 0.52 * (1.0 - uDim * 0.7));

    float baseAlpha = mix(1.0, mix(0.32, 0.44, uThemeLight), uDim);
    float alpha = mask * baseAlpha * uFilterAlpha;
    gl_FragColor = vec4(col, alpha);
  }
`;

// ---------------------------------------------------------------------------
// Main Export
// ---------------------------------------------------------------------------

export function initOrbitalSphere(containerEl, { items = [], onInspectInGraph } = {}) {
  if (!containerEl) {
    throw new Error('initOrbitalSphere: containerEl is required');
  }

  const normalizedItems = (Array.isArray(items) ? items : []).map((it, idx) => normalizeItem(it, idx));
  const totalCount = normalizedItems.length;

  let canvas = containerEl.querySelector('#sphere-canvas');
  let createdCanvas = false;
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'sphere-canvas';
    canvas.style.position = 'absolute';
    canvas.style.inset = '0';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    containerEl.prepend(canvas);
    createdCanvas = true;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance'
    });
  } catch (err) {
    console.warn('[AXIOM Act II] WebGL unavailable:', err);
    return { setTheme() {}, setActive() {}, resize() {}, destroy() {} };
  }

  const stageEl = containerEl.querySelector('#sphere-stage') || containerEl;
  const getSize = () => {
    const rect = stageEl.getBoundingClientRect();
    return {
      width: Math.max(1, Math.floor(rect.width || containerEl.clientWidth || window.innerWidth)),
      height: Math.max(1, Math.floor(rect.height || containerEl.clientHeight || window.innerHeight))
    };
  };

  let { width, height } = getSize();
  const isMobile = () => width <= 820;

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height, false);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 120);

  const SPHERE_RADIUS = 5.25;
  const CARD_W = 1.62;
  const CARD_H = 1.12;
  const CARD_ASPECT = CARD_W / CARD_H;

  const getBaseCamZ = () => (isMobile() ? 17.8 : 14.2);
  const getZoomCamZ = () => (isMobile() ? 10.6 : 9.15);

  const camPos = new THREE.Vector3(0, 0, getBaseCamZ());
  const camTargetPos = new THREE.Vector3(0, 0, getBaseCamZ());
  const lookAtCurrent = new THREE.Vector3(0, 0, 0);
  const lookAtTarget = new THREE.Vector3(0, 0, 0);

  camera.position.copy(camPos);
  camera.lookAt(lookAtCurrent);

  const sphereGroup = new THREE.Group();
  scene.add(sphereGroup);

  // -------------------------------------------------------------------------
  // 1. Subtle Geodesic Icosahedron Wireframe & Inner Core Dust
  // -------------------------------------------------------------------------
  const geoWireBase = new THREE.IcosahedronGeometry(SPHERE_RADIUS * 0.945, 2);
  const geoWireEdges = new THREE.EdgesGeometry(geoWireBase);
  geoWireBase.dispose();

  const wireMat = new THREE.LineBasicMaterial({
    color: new THREE.Color('#a78bfa'),
    transparent: true,
    opacity: 0.085,
    depthWrite: false
  });
  const wireframeMesh = new THREE.LineSegments(geoWireEdges, wireMat);
  sphereGroup.add(wireframeMesh);

  // Inner subtle equatorial ring + meridian accent
  const ringPts = [];
  for (let i = 0; i <= 96; i++) {
    const a = (i / 96) * Math.PI * 2;
    ringPts.push(new THREE.Vector3(Math.cos(a) * SPHERE_RADIUS * 1.07, 0, Math.sin(a) * SPHERE_RADIUS * 1.07));
  }
  const equatorGeo = new THREE.BufferGeometry().setFromPoints(ringPts);
  const equatorMat = new THREE.LineBasicMaterial({
    color: new THREE.Color('#e6c280'),
    transparent: true,
    opacity: 0.11,
    depthWrite: false
  });
  const equatorRing = new THREE.Line(equatorGeo, equatorMat);
  equatorRing.rotation.x = 0.24;
  sphereGroup.add(equatorRing);

  // Inner floating volumetric dust motes
  const dustCount = 260;
  const dustPos = new Float32Array(dustCount * 3);
  let dustSeed = 424242;
  const drand = () => {
    dustSeed = (dustSeed * 1664525 + 1013904223) >>> 0;
    return dustSeed / 4294967296;
  };
  for (let i = 0; i < dustCount; i++) {
    const u = drand() * Math.PI * 2;
    const v = Math.acos(2 * drand() - 1);
    const r = SPHERE_RADIUS * (0.28 + Math.pow(drand(), 0.6) * 0.62);
    dustPos[i * 3] = r * Math.sin(v) * Math.cos(u);
    dustPos[i * 3 + 1] = r * Math.cos(v);
    dustPos[i * 3 + 2] = r * Math.sin(v) * Math.sin(u);
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    color: new THREE.Color('#c4b5fd'),
    size: 0.055,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  sphereGroup.add(dustPoints);

  // -------------------------------------------------------------------------
  // 2. Fibonacci-Lattice Evidence Cards + TextureLoader
  // -------------------------------------------------------------------------
  const cardGeo = createCurvedCardGeometry(CARD_W, CARD_H, SPHERE_RADIUS);
  const textureLoader = new THREE.TextureLoader();
  textureLoader.setCrossOrigin('anonymous');

  const isInitialLight = document.documentElement.getAttribute('data-theme') === 'light';
  let currentThemeLight = isInitialLight ? 1.0 : 0.0;
  let targetThemeLight = currentThemeLight;

  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy?.() || 1, 4);

  const cards = [];
  const cardMeshes = [];
  const loadedTextures = [];

  for (let i = 0; i < totalCount; i++) {
    const item = normalizedItems[i];
    // Distribute evenly along Fibonacci lattice with slightly soft poles [-0.85, 0.85]
    const t = totalCount > 1 ? i / (totalCount - 1) : 0.5;
    const y = (1 - t * 2) * 0.86;
    const radial = Math.sqrt(Math.max(0.0001, 1 - y * y));
    const theta = goldenAngle * i;

    const normal = new THREE.Vector3(
      Math.cos(theta) * radial,
      y,
      Math.sin(theta) * radial
    ).normalize();

    const basePos = normal.clone().multiplyScalar(SPHERE_RADIUS);
    const fallbackTex = createFallbackCardTexture(item.color, isInitialLight);
    loadedTextures.push(fallbackTex);

    const mat = new THREE.ShaderMaterial({
      vertexShader: CARD_VERT,
      fragmentShader: CARD_FRAG,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: true,
      uniforms: {
        uMap: { value: fallbackTex },
        uTexAspect: { value: CARD_ASPECT },
        uCardAspect: { value: CARD_ASPECT },
        uRimColor: { value: new THREE.Color(item.color) },
        uHover: { value: 0.0 },
        uSelected: { value: 0.0 },
        uDim: { value: 0.0 },
        uFilterAlpha: { value: 1.0 },
        uThemeLight: { value: currentThemeLight },
        uTime: { value: 0.0 }
      }
    });

    const mesh = new THREE.Mesh(cardGeo, mat);
    mesh.position.copy(basePos);
    // Orient card outward from origin
    mesh.lookAt(normal.clone().multiplyScalar(SPHERE_RADIUS * 2.0));
    mesh.userData.cardIndex = i;
    sphereGroup.add(mesh);
    cardMeshes.push(mesh);

    const cardObj = {
      index: i,
      item,
      mesh,
      material: mat,
      normal,
      basePos,
      baseQuat: mesh.quaternion.clone(),
      // Smoothed animation states
      hoverAmt: 0,
      selectAmt: 0,
      dimAmt: 0,
      filterAlpha: 1,
      scaleAmt: 1,
      liftAmt: 0,
      visibleInFilter: true
    };
    cards.push(cardObj);

    // Async load real WebP evidence frame
    if (item.image) {
      textureLoader.load(
        item.image,
        (tex) => {
          if (isDestroyed) {
            tex.dispose();
            return;
          }
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = maxAniso;
          tex.minFilter = THREE.LinearMipmapLinearFilter;
          tex.magFilter = THREE.LinearFilter;
          tex.needsUpdate = true;
          const img = tex.image;
          if (img && img.width && img.height) {
            mat.uniforms.uTexAspect.value = img.width / img.height;
          }
          mat.uniforms.uMap.value = tex;
          loadedTextures.push(tex);
        },
        undefined,
        () => {
          // Keep graceful procedural fallback texture silently on missing image
        }
      );
    }
  }

  // -------------------------------------------------------------------------
  // 3. Luminous Geodesic Cluster Chord Filaments Inside the Sphere
  // -------------------------------------------------------------------------
  const chordSegments = [];
  const chordColors = [];
  const chordMeta = []; // { cardA, cardB, startVert, vertCount, baseColor }
  const CURVE_STEPS = 14;

  // Connect cards sharing taxonomyId or clusterName (up to 2 closest neighbors per card)
  const edgeSet = new Set();
  for (let i = 0; i < cards.length; i++) {
    const a = cards[i];
    const candidates = [];
    for (let j = i + 1; j < cards.length; j++) {
      const b = cards[j];
      const sameCluster = a.item.clusterName && a.item.clusterName === b.item.clusterName;
      const sameTax = a.item.taxonomyId === b.item.taxonomyId;
      if (sameCluster || sameTax) {
        const dist = a.basePos.distanceTo(b.basePos);
        candidates.push({ j, dist, priority: sameCluster ? 0 : 1 });
      }
    }
    candidates.sort((x, y) => x.priority - y.priority || x.dist - y.dist);

    let added = 0;
    for (const cand of candidates) {
      if (added >= 2) break;
      const key = `${i}-${cand.j}`;
      if (edgeSet.has(key)) continue;
      edgeSet.add(key);
      added++;

      const b = cards[cand.j];
      const p0 = a.basePos.clone().multiplyScalar(0.95);
      const p2 = b.basePos.clone().multiplyScalar(0.95);
      // Pull control point gracefully inward toward sphere center
      const mid = p0.clone().add(p2).multiplyScalar(0.28);
      const curve = new THREE.QuadraticBezierCurve3(p0, mid, p2);
      const pts = curve.getPoints(CURVE_STEPS);
      const col = new THREE.Color(a.item.color);

      const startVert = chordSegments.length / 3;
      for (let s = 0; s < pts.length - 1; s++) {
        chordSegments.push(pts[s].x, pts[s].y, pts[s].z, pts[s + 1].x, pts[s + 1].y, pts[s + 1].z);
        // Subtle fade at midpoint, brighter near cards
        const tA = s / CURVE_STEPS;
        const tB = (s + 1) / CURVE_STEPS;
        const wA = 0.45 + 0.55 * Math.abs(tA - 0.5) * 2.0;
        const wB = 0.45 + 0.55 * Math.abs(tB - 0.5) * 2.0;
        chordColors.push(
          col.r * wA, col.g * wA, col.b * wA,
          col.r * wB, col.g * wB, col.b * wB
        );
      }
      chordMeta.push({
        cardA: i,
        cardB: cand.j,
        startVert,
        vertCount: CURVE_STEPS * 2,
        baseColor: col
      });
    }
  }

  const chordGeo = new THREE.BufferGeometry();
  const chordPosArr = new Float32Array(chordSegments);
  const chordColArr = new Float32Array(chordColors);
  const chordBaseColArr = new Float32Array(chordColors);
  chordGeo.setAttribute('position', new THREE.BufferAttribute(chordPosArr, 3));
  chordGeo.setAttribute('color', new THREE.BufferAttribute(chordColArr, 3));

  const chordMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: isInitialLight ? 0.24 : 0.22,
    depthWrite: false,
    blending: isInitialLight ? THREE.NormalBlending : THREE.AdditiveBlending
  });
  const chordLines = new THREE.LineSegments(chordGeo, chordMat);
  sphereGroup.add(chordLines);

  function updateChordHighlights(activeIdx) {
    const attr = chordGeo.attributes.color;
    const arr = attr.array;
    for (let m = 0; m < chordMeta.length; m++) {
      const meta = chordMeta[m];
      const isRelated = activeIdx >= 0 && (meta.cardA === activeIdx || meta.cardB === activeIdx);
      const mult = activeIdx < 0 ? 1.0 : (isRelated ? 2.4 : 0.24);
      const start = meta.startVert * 3;
      const end = start + meta.vertCount * 3;
      for (let k = start; k < end; k++) {
        arr[k] = Math.min(1.0, chordBaseColArr[k] * mult);
      }
    }
    attr.needsUpdate = true;
  }

  // -------------------------------------------------------------------------
  // 4. DOM Bindings (Dossier, Controls, Counter/Label Pill)
  // -------------------------------------------------------------------------
  const cleanups = [];
  const injectedNodes = [];

  // Counter & Label readout (use existing #sphere-counter / #sphere-label or inject unobtrusive readout)
  let counterEl = containerEl.querySelector('#sphere-counter');
  let labelEl = containerEl.querySelector('#sphere-label');

  if (!counterEl || !labelEl) {
    const readout = document.createElement('div');
    readout.className = 'sphere-readout';
    readout.setAttribute('aria-live', 'polite');
    Object.assign(readout.style, {
      position: 'absolute',
      left: '50%',
      bottom: '84px',
      transform: 'translateX(-50%)',
      zIndex: '6',
      display: 'inline-flex',
      alignItems: 'center',
      gap: '10px',
      maxWidth: 'min(520px, calc(100vw - 32px))',
      padding: '6px 14px',
      borderRadius: '999px',
      pointerEvents: 'none',
      fontFamily: 'var(--font-mono, "JetBrains Mono", monospace)',
      fontSize: '11px',
      letterSpacing: '0.06em',
      textTransform: 'uppercase',
      color: 'var(--ink-soft, #d8dae3)',
      background: 'var(--glass, rgba(12,13,20,0.58))',
      border: '1px solid var(--glass-border, rgba(255,255,255,0.12))',
      backdropFilter: 'blur(16px)',
      WebkitBackdropFilter: 'blur(16px)',
      whiteSpace: 'nowrap',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      transition: 'opacity 0.25s ease'
    });

    counterEl = document.createElement('span');
    counterEl.id = 'sphere-counter';
    counterEl.style.color = 'var(--accent, #a78bfa)';
    counterEl.style.fontWeight = '600';
    counterEl.textContent = `01 / ${String(totalCount).padStart(2, '0')}`;

    const sep = document.createElement('span');
    sep.textContent = '·';
    sep.style.opacity = '0.4';

    labelEl = document.createElement('span');
    labelEl.id = 'sphere-label';
    labelEl.style.overflow = 'hidden';
    labelEl.style.textOverflow = 'ellipsis';
    labelEl.textContent = 'Drag to orbit · Click any evidence frame';

    readout.append(counterEl, sep, labelEl);
    containerEl.appendChild(readout);
    injectedNodes.push(readout);
  }

  function updateReadout(cardIdx) {
    const visibleCards = getVisibleCards();
    const denom = String(visibleCards.length || totalCount).padStart(2, '0');
    if (cardIdx >= 0 && cards[cardIdx]) {
      const c = cards[cardIdx];
      const posInVisible = Math.max(1, visibleCards.indexOf(c) + 1);
      if (counterEl) counterEl.textContent = `${String(posInVisible).padStart(2, '0')} / ${denom}`;
      if (labelEl) {
        const shortTitle = c.item.title.length > 52 ? `${c.item.title.slice(0, 50)}…` : c.item.title;
        labelEl.textContent = `${c.item.taxonomyName} · ${shortTitle}`;
      }
    } else {
      if (counterEl) counterEl.textContent = `${denom} / ${String(totalCount).padStart(2, '0')}`;
      if (labelEl) labelEl.textContent = 'Drag to orbit · Click any frame to inspect';
    }
  }

  // Dossier overlay: reuse existing .sphere-dossier in index.html or create one if absent
  let dossierEl = containerEl.querySelector('.sphere-dossier');
  if (!dossierEl) {
    dossierEl = document.createElement('aside');
    dossierEl.className = 'sphere-dossier';
    dossierEl.id = 'sphere-dossier';
    dossierEl.setAttribute('aria-hidden', 'true');
    dossierEl.innerHTML = `
      <div class="sphere-dossier__head">
        <span class="sphere-dossier__meta"><span id="sphere-dossier-source"></span> · <span id="sphere-dossier-tax"></span></span>
        <button class="sphere-dossier__close" type="button" data-dossier-close aria-label="Close dossier">×</button>
      </div>
      <figure class="sphere-dossier__media"><img id="sphere-dossier-img" alt=""></figure>
      <div class="sphere-dossier__body">
        <h3 class="sphere-dossier__title" id="sphere-dossier-title"></h3>
        <p class="sphere-dossier__excerpt" id="sphere-dossier-excerpt"></p>
        <ul class="sphere-dossier__entities" id="sphere-dossier-entities"></ul>
        <p class="sphere-dossier__cluster" id="sphere-dossier-cluster"></p>
        <button class="sphere-dossier__cta btn btn--primary" type="button" id="sphere-trace-btn" data-trace-node>TRACE IN 3D GRAPH →</button>
      </div>
    `;
    containerEl.appendChild(dossierEl);
    injectedNodes.push(dossierEl);
  }

  const dossierImg = dossierEl.querySelector('#sphere-dossier-img');
  const dossierSource = dossierEl.querySelector('#sphere-dossier-source');
  const dossierTax = dossierEl.querySelector('#sphere-dossier-tax');
  const dossierTitle = dossierEl.querySelector('#sphere-dossier-title');
  const dossierExcerpt = dossierEl.querySelector('#sphere-dossier-excerpt');
  const dossierEntities = dossierEl.querySelector('#sphere-dossier-entities');
  const dossierCluster = dossierEl.querySelector('#sphere-dossier-cluster');
  const dossierTraceBtn = dossierEl.querySelector('#sphere-trace-btn, [data-trace-node]');
  const dossierCloseBtn = dossierEl.querySelector('[data-dossier-close], .sphere-dossier__close');

  // -------------------------------------------------------------------------
  // 5. Interaction State: Inertia Orbit, Raycast Hover, Click Focus, Filters
  // -------------------------------------------------------------------------
  let activeFilter = 'all'; // 'all' | 'authentic' | 'disinfo'
  let autoRotate = true;
  let selectedIndex = -1;
  let hoveredIndex = -1;
  let isActive = true;
  let isDestroyed = false;
  let rafId = null;

  // Quaternion-based smooth inertia orbit (gimbal-lock free)
  const currentQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.16, -0.35, 0));
  const targetFocusQuat = new THREE.Quaternion();
  sphereGroup.quaternion.copy(currentQuat);

  let velYaw = 0;
  let velPitch = 0;
  let isDragging = false;
  let dragMoved = 0;
  let pointerDownX = 0;
  let pointerDownY = 0;
  let lastPointerX = 0;
  let lastPointerY = 0;

  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2(-99, -99);
  let pointerInsideCanvas = false;

  const worldAxisY = new THREE.Vector3(0, 1, 0);
  const worldAxisX = new THREE.Vector3(1, 0, 0);
  const deltaQuatY = new THREE.Quaternion();
  const deltaQuatX = new THREE.Quaternion();

  function getVisibleCards() {
    return cards.filter((c) => c.visibleInFilter);
  }

  function applyFilter(filterKey) {
    activeFilter = filterKey || 'all';
    cards.forEach((c) => {
      if (activeFilter === 'all') {
        c.visibleInFilter = true;
      } else if (activeFilter === 'authentic') {
        c.visibleInFilter = c.item.verdict === 'authentic';
      } else if (activeFilter === 'disinfo') {
        c.visibleInFilter = c.item.verdict !== 'authentic';
      } else {
        c.visibleInFilter = true;
      }
    });

    // If currently selected card is hidden by the new filter, close dossier cleanly
    if (selectedIndex >= 0 && cards[selectedIndex] && !cards[selectedIndex].visibleInFilter) {
      closeSelection();
    }

    // Update filter button active states
    containerEl.querySelectorAll('[data-sphere-filter]').forEach((btn) => {
      const match = btn.dataset.sphereFilter === activeFilter;
      btn.classList.toggle('is-active', match);
      btn.setAttribute('aria-pressed', String(match));
    });

    updateReadout(selectedIndex >= 0 ? selectedIndex : hoveredIndex);
  }

  /**
   * Compute target sphere quaternion that rotates `card.normal` directly to +Z (camera front)
   * while keeping the card cleanly upright (+Y).
   */
  function computeFocusQuaternion(card) {
    // Card's local +Z axis faces outward (`card.normal`); its local +Y axis is card up.
    // We want sphereGroup.quaternion * card.baseQuat = identity (aligned with camera facing +Z)!
    return card.baseQuat.clone().invert();
  }

  function populateDossier(item) {
    if (!dossierEl || !item) return;

    if (dossierImg) {
      dossierImg.src = item.image || '';
      dossierImg.alt = item.title;
      dossierImg.style.borderColor = item.color;
    }

    const platformName = PLATFORM_LABELS[String(item.source).toLowerCase()] || String(item.source).toUpperCase();
    if (dossierSource) {
      dossierSource.textContent = platformName;
    }

    if (dossierTax) {
      const verdictText = item.verdict === 'authentic' ? 'VERIFIED' : 'DISINFO';
      dossierTax.textContent = `${item.taxonomyName} · ${verdictText}`;
      dossierTax.style.color = item.color;
    }

    if (dossierTitle) {
      dossierTitle.textContent = item.title;
    }

    if (dossierExcerpt) {
      dossierExcerpt.textContent = item.excerpt || 'Archival multimodal frame indexed in the AXIOM veracity topology.';
    }

    if (dossierEntities) {
      const ents = (item.entities || []).slice(0, 6);
      dossierEntities.innerHTML = ents
        .map((ent) => `<li>${escapeHtml(ent)}</li>`)
        .join('');
    }

    if (dossierCluster) {
      const degLabel = item.degree ? `${item.degree} graph links` : 'Linked in graph';
      dossierCluster.textContent = `${item.clusterName} · ${degLabel}`;
    }

    if (dossierTraceBtn) {
      dossierTraceBtn.dataset.nodeId = item.id;
    }

    dossierEl.classList.add('is-open');
    dossierEl.setAttribute('aria-hidden', 'false');
  }

  function selectCard(index) {
    if (index < 0 || index >= cards.length) return;
    const card = cards[index];
    if (!card.visibleInFilter) return;

    selectedIndex = index;
    velYaw = 0;
    velPitch = 0;

    targetFocusQuat.copy(computeFocusQuaternion(card));

    // Shift camera slightly right on desktop so the enlarged card frames left-center beside the right-hand dossier
    const camOffsetX = isMobile() ? 0 : 1.75;
    const camOffsetY = isMobile() ? -0.9 : 0.0;
    camTargetPos.set(camOffsetX, camOffsetY, getZoomCamZ());
    lookAtTarget.set(camOffsetX, camOffsetY, 0);

    populateDossier(card.item);
    updateReadout(index);
    updateChordHighlights(index);
  }

  function closeSelection() {
    if (selectedIndex < 0) return;
    selectedIndex = -1;
    camTargetPos.set(0, 0, getBaseCamZ());
    lookAtTarget.set(0, 0, 0);
    if (dossierEl) {
      dossierEl.classList.remove('is-open');
      dossierEl.setAttribute('aria-hidden', 'true');
    }
    updateReadout(hoveredIndex);
    updateChordHighlights(hoveredIndex);
  }

  function stepSelection(delta) {
    const visible = getVisibleCards();
    if (visible.length === 0) return;
    if (selectedIndex < 0) {
      selectCard(visible[0].index);
      return;
    }
    const curPos = visible.findIndex((c) => c.index === selectedIndex);
    const nextPos = (curPos + delta + visible.length) % visible.length;
    selectCard(visible[nextPos].index);
  }

  function resetOrbit() {
    closeSelection();
    velYaw = 0;
    velPitch = 0;
    currentQuat.setFromEuler(new THREE.Euler(0.16, -0.35, 0));
    sphereGroup.quaternion.copy(currentQuat);
    autoRotate = true;
    const autoBtn = containerEl.querySelector('[data-sphere-action="autorotate"]');
    if (autoBtn) {
      autoBtn.classList.add('is-active');
      autoBtn.setAttribute('aria-pressed', 'true');
    }
  }

  function selectRandomCard() {
    const visible = getVisibleCards();
    if (visible.length === 0) return;
    let pool = visible;
    if (visible.length > 1 && selectedIndex >= 0) {
      pool = visible.filter((c) => c.index !== selectedIndex);
    }
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick) selectCard(pick.index);
  }

  // Wire dossier buttons
  if (dossierCloseBtn) {
    const onClose = (e) => {
      e.stopPropagation();
      closeSelection();
    };
    dossierCloseBtn.addEventListener('click', onClose);
    cleanups.push(() => dossierCloseBtn.removeEventListener('click', onClose));
  }

  if (dossierTraceBtn) {
    const onTrace = (e) => {
      e.stopPropagation();
      const card = selectedIndex >= 0 ? cards[selectedIndex] : null;
      if (card && onInspectInGraph) {
        onInspectInGraph(card.item.id);
      }
    };
    dossierTraceBtn.addEventListener('click', onTrace);
    cleanups.push(() => dossierTraceBtn.removeEventListener('click', onTrace));
  }

  // Wire toolbar controls (.sphere-controls)
  const controlsEl = containerEl.querySelector('.sphere-controls');
  if (controlsEl) {
    const onControlsClick = (e) => {
      const filterBtn = e.target.closest('[data-sphere-filter]');
      if (filterBtn) {
        applyFilter(filterBtn.dataset.sphereFilter);
        return;
      }
      const actionBtn = e.target.closest('[data-sphere-action]');
      if (!actionBtn) return;
      const action = actionBtn.dataset.sphereAction;
      if (action === 'prev') {
        stepSelection(-1);
      } else if (action === 'next') {
        stepSelection(1);
      } else if (action === 'reset') {
        resetOrbit();
      } else if (action === 'random') {
        selectRandomCard();
      } else if (action === 'autorotate') {
        autoRotate = !autoRotate;
        actionBtn.classList.toggle('is-active', autoRotate);
        actionBtn.setAttribute('aria-pressed', String(autoRotate));
      }
    };
    controlsEl.addEventListener('click', onControlsClick);
    cleanups.push(() => controlsEl.removeEventListener('click', onControlsClick));
  }

  // -------------------------------------------------------------------------
  // 6. Pointer Drag-to-Orbit, Hover Raycasting & Keyboard Navigation
  // -------------------------------------------------------------------------
  function updatePointerNdc(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  function pickCard() {
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(cardMeshes, false);
    for (let i = 0; i < hits.length; i++) {
      const idx = hits[i].object.userData.cardIndex;
      if (idx !== undefined && cards[idx] && cards[idx].visibleInFilter) {
        return idx;
      }
    }
    return -1;
  }

  const onPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    isDragging = true;
    dragMoved = 0;
    pointerDownX = e.clientX;
    pointerDownY = e.clientY;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    canvas.classList.add('is-dragging');
    try { canvas.setPointerCapture(e.pointerId); } catch {}
  };

  const onPointerMove = (e) => {
    pointerInsideCanvas = true;
    updatePointerNdc(e.clientX, e.clientY);

    if (isDragging) {
      const dx = e.clientX - lastPointerX;
      const dy = e.clientY - lastPointerY;
      dragMoved += Math.hypot(dx, dy);
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;

      // If user starts dragging while focused on a card, smoothly release focus back to orbit
      if (selectedIndex >= 0 && dragMoved > 14) {
        closeSelection();
      }

      const sens = isMobile() ? 0.0058 : 0.0046;
      velYaw = dx * sens;
      velPitch = dy * sens;

      deltaQuatY.setFromAxisAngle(worldAxisY, velYaw);
      deltaQuatX.setFromAxisAngle(worldAxisX, velPitch);
      currentQuat.premultiply(deltaQuatY);
      currentQuat.premultiply(deltaQuatX);
      currentQuat.normalize();
    }
  };

  const onPointerUp = (e) => {
    if (!isDragging) return;
    isDragging = false;
    canvas.classList.remove('is-dragging');
    try { canvas.releasePointerCapture(e.pointerId); } catch {}

    // Click detection (distinguishes crisp click from drag)
    const totalDist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
    if (dragMoved < 7 && totalDist < 7) {
      updatePointerNdc(e.clientX, e.clientY);
      const hitIdx = pickCard();
      if (hitIdx >= 0) {
        if (hitIdx === selectedIndex) {
          closeSelection();
        } else {
          selectCard(hitIdx);
        }
      } else if (selectedIndex >= 0) {
        closeSelection();
      }
    }
  };

  const onPointerLeave = () => {
    pointerInsideCanvas = false;
    if (!isDragging && hoveredIndex >= 0) {
      hoveredIndex = -1;
      canvas.style.cursor = 'grab';
      if (selectedIndex < 0) {
        updateReadout(-1);
        updateChordHighlights(-1);
      }
    }
  };

  const onKeyDown = (e) => {
    if (!isActive && selectedIndex < 0) return;
    // Do not hijack keys when typing in search/inputs
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return;

    if (e.key === 'Escape' && selectedIndex >= 0) {
      e.preventDefault();
      closeSelection();
    } else if (selectedIndex >= 0 && e.key === 'ArrowRight') {
      e.preventDefault();
      stepSelection(1);
    } else if (selectedIndex >= 0 && e.key === 'ArrowLeft') {
      e.preventDefault();
      stepSelection(-1);
    }
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('pointerleave', onPointerLeave);
  window.addEventListener('keydown', onKeyDown);

  // -------------------------------------------------------------------------
  // 7. Resize & Theme Support
  // -------------------------------------------------------------------------
  function resize() {
    if (isDestroyed) return;
    const sz = getSize();
    width = sz.width;
    height = sz.height;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix();

    if (selectedIndex >= 0) {
      const camOffsetX = isMobile() ? 0 : 1.75;
      const camOffsetY = isMobile() ? -0.9 : 0.0;
      camTargetPos.set(camOffsetX, camOffsetY, getZoomCamZ());
      lookAtTarget.set(camOffsetX, camOffsetY, 0);
    } else {
      camTargetPos.set(0, 0, getBaseCamZ());
      lookAtTarget.set(0, 0, 0);
    }
  }

  let resizeObserver = null;
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => resize());
    resizeObserver.observe(stageEl);
  }
  window.addEventListener('resize', resize, { passive: true });

  function setTheme(theme) {
    const isLight = theme === 'light';
    targetThemeLight = isLight ? 1.0 : 0.0;

    wireMat.color.set(isLight ? '#4f46e5' : '#a78bfa');
    wireMat.opacity = isLight ? 0.13 : 0.085;

    equatorMat.color.set(isLight ? '#9a6a2a' : '#e6c280');
    equatorMat.opacity = isLight ? 0.18 : 0.11;

    chordMat.blending = isLight ? THREE.NormalBlending : THREE.AdditiveBlending;
    chordMat.opacity = isLight ? 0.28 : 0.22;
    chordMat.needsUpdate = true;

    dustMat.blending = isLight ? THREE.NormalBlending : THREE.AdditiveBlending;
    dustMat.color.set(isLight ? '#4338ca' : '#c4b5fd');
    dustMat.opacity = isLight ? 0.28 : 0.38;
    dustMat.needsUpdate = true;
  }

  // -------------------------------------------------------------------------
  // 8. Animation Loop
  // -------------------------------------------------------------------------
  let elapsed = 0;
  let lastNow = performance.now();
  const tmpPos = new THREE.Vector3();

  function renderFrame(now) {
    if (isDestroyed || !isActive) {
      rafId = null;
      return;
    }
    rafId = requestAnimationFrame(renderFrame);

    const dt = Math.min((now - lastNow) * 0.001, 0.05);
    lastNow = now;
    elapsed += dt;
    const smooth = 1 - Math.exp(-dt * 9.5);
    const spring = 1 - Math.exp(-dt * 7.2);

    currentThemeLight += (targetThemeLight - currentThemeLight) * smooth;

    // 1. Update sphere rotation (focus spring OR inertia drag OR gentle idle drift)
    if (selectedIndex >= 0) {
      currentQuat.slerp(targetFocusQuat, spring);
    } else if (!isDragging) {
      // Apply damped inertia from last drag
      if (Math.abs(velYaw) > 0.00005 || Math.abs(velPitch) > 0.00005) {
        deltaQuatY.setFromAxisAngle(worldAxisY, velYaw);
        deltaQuatX.setFromAxisAngle(worldAxisX, velPitch);
        currentQuat.premultiply(deltaQuatY);
        currentQuat.premultiply(deltaQuatX);
        currentQuat.normalize();
        const damp = Math.pow(0.925, dt * 60);
        velYaw *= damp;
        velPitch *= damp;
      } else if (autoRotate) {
        // Gentle autonomous drift when idle
        const driftYaw = 0.0019 * (dt * 60);
        const driftPitch = Math.sin(elapsed * 0.35) * 0.00028 * (dt * 60);
        deltaQuatY.setFromAxisAngle(worldAxisY, driftYaw);
        deltaQuatX.setFromAxisAngle(worldAxisX, driftPitch);
        currentQuat.premultiply(deltaQuatY);
        currentQuat.premultiply(deltaQuatX);
        currentQuat.normalize();
      }
    }
    sphereGroup.quaternion.copy(currentQuat);

    // Subtle secondary motion for inner core dust & equatorial ring
    dustPoints.rotation.y = elapsed * 0.055;
    equatorRing.rotation.z = Math.sin(elapsed * 0.3) * 0.08;

    // 2. Camera spring zoom & offset
    camPos.lerp(camTargetPos, spring);
    lookAtCurrent.lerp(lookAtTarget, spring);
    camera.position.copy(camPos);
    camera.lookAt(lookAtCurrent);

    // 3. Hover raycast when pointer is over canvas and not dragging
    if (pointerInsideCanvas && !isDragging) {
      const hitIdx = pickCard();
      if (hitIdx !== hoveredIndex) {
        hoveredIndex = hitIdx;
        canvas.style.cursor = hitIdx >= 0 ? 'pointer' : 'grab';
        if (selectedIndex < 0) {
          updateReadout(hitIdx);
          updateChordHighlights(hitIdx);
        }
      }
    }

    // 4. Animate per-card radial lift, scale, shader hover/dim/filter uniforms
    for (let i = 0; i < cards.length; i++) {
      const c = cards[i];
      const isSel = i === selectedIndex;
      const isHov = i === hoveredIndex && c.visibleInFilter;
      const isDimmed = selectedIndex >= 0 && !isSel;

      const targetHover = isHov ? 1.0 : 0.0;
      const targetSel = isSel ? 1.0 : 0.0;
      const targetDim = isDimmed ? 1.0 : 0.0;
      const targetFilterAlpha = c.visibleInFilter ? 1.0 : 0.14;
      const targetScale = !c.visibleInFilter
        ? 0.32
        : isSel
          ? (isMobile() ? 1.52 : 1.72)
          : isHov
            ? 1.15
            : 1.0;
      const targetLift = !c.visibleInFilter
        ? -0.35
        : isSel
          ? 1.38
          : isHov
            ? 0.52
            : 0.0;

      c.hoverAmt += (targetHover - c.hoverAmt) * smooth;
      c.selectAmt += (targetSel - c.selectAmt) * spring;
      c.dimAmt += (targetDim - c.dimAmt) * smooth;
      c.filterAlpha += (targetFilterAlpha - c.filterAlpha) * smooth;
      c.scaleAmt += (targetScale - c.scaleAmt) * spring;
      c.liftAmt += (targetLift - c.liftAmt) * spring;

      tmpPos.copy(c.normal).multiplyScalar(SPHERE_RADIUS + c.liftAmt);
      c.mesh.position.copy(tmpPos);
      c.mesh.scale.setScalar(c.scaleAmt);
      c.mesh.renderOrder = isSel ? 10 : isHov ? 5 : 1;

      const u = c.material.uniforms;
      u.uHover.value = c.hoverAmt;
      u.uSelected.value = c.selectAmt;
      u.uDim.value = c.dimAmt;
      u.uFilterAlpha.value = c.filterAlpha;
      u.uThemeLight.value = currentThemeLight;
      u.uTime.value = elapsed;
    }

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

  const onContextLost = (e) => {
    e.preventDefault();
    setActive(false);
  };
  const onContextRestored = () => {
    if (!isDestroyed) setActive(true);
  };
  canvas.addEventListener('webglcontextlost', onContextLost, false);
  canvas.addEventListener('webglcontextrestored', onContextRestored, false);

  updateReadout(-1);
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

    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerUp);
    canvas.removeEventListener('pointerleave', onPointerLeave);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('resize', resize);
    canvas.removeEventListener('webglcontextlost', onContextLost);
    canvas.removeEventListener('webglcontextrestored', onContextRestored);
    if (resizeObserver) resizeObserver.disconnect();
    cleanups.forEach((fn) => fn());

    injectedNodes.forEach((node) => {
      if (node.parentNode) node.parentNode.removeChild(node);
    });

    cards.forEach((c) => c.material.dispose());
    loadedTextures.forEach((t) => t.dispose());
    cardGeo.dispose();
    geoWireEdges.dispose();
    wireMat.dispose();
    equatorGeo.dispose();
    equatorMat.dispose();
    chordGeo.dispose();
    chordMat.dispose();
    dustGeo.dispose();
    dustMat.dispose();
    renderer.dispose();

    if (createdCanvas && canvas.parentNode) {
      canvas.parentNode.removeChild(canvas);
    }
  }

  return { setTheme, setActive, resize, destroy };
}
