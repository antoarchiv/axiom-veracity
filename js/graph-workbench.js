/**
 * AXIOM — Full-Scale 3D Knowledge Graph Workbench
 * Renders up to 25,000+ real nodes and 65,000+ edges at 60 FPS with:
 * - 4 smooth GPU vertex-shader layout morphs (GALAXY, SPHERE, HELIX, STRATA)
 * - Ambient structural filaments + dynamic 1-hop Gold / Visual-Reuse Cyan / 2-hop Violet constellations
 * - Damped spherical orbit/pan/zoom/fly-to camera + screen-space nearest-node picker
 * - Live instant search, platform/veracity/type/taxonomy filters, guided forensic tours
 * - Slide-out Multimodal Forensic Evidence Drawer displaying all 10,136 real images via WebP atlases
 */

import * as THREE from 'three';
import {
  TAXONOMY_FALLBACK,
  SOURCE_META,
  NODE_TYPE_META,
  EDGE_TYPE_META,
} from './dataStore.js';

const LAYOUT_MODES = ['galaxy', 'sphere', 'helix', 'strata'];
const LAYOUT_LABELS = {
  galaxy: 'GALAXY',
  sphere: 'SPHERE',
  helix: 'HELIX',
  strata: 'STRATA',
};

const SOURCE_KEY_TO_CODE = {
  reddit: 0,
  twitter: 1,
  fakenewsnet: 2,
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtNum(n) {
  return Number(n || 0).toLocaleString('en-US');
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function hexToRgbTuple(hex) {
  const clean = (hex || '#a78bfa').replace('#', '');
  const v = parseInt(clean, 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
}

// Deterministic fast hash for organic micro-jitter in geometric layouts
function hashUnit(idx, salt = 1) {
  let x = (idx * 374761393 + salt * 668265263) | 0;
  x = ((x ^ (x >> 13)) * 1274126177) | 0;
  return ((x ^ (x >> 16)) >>> 0) / 4294967295;
}

/* ═══════════════════════════════════════════════════════════════════════════
   4 DETERMINISTIC 3D LAYOUT GENERATORS
   ═══════════════════════════════════════════════════════════════════════════ */

function computeLayoutArrays(nodes) {
  const count = nodes.length;
  const galaxy = new Float32Array(count * 3);
  const sphere = new Float32Array(count * 3);
  const helix = new Float32Array(count * 3);
  const strata = new Float32Array(count * 3);

  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  // Latitude bands for the 7 taxonomy classes on the Geodesic Sphere
  const taxSphereLat = [0.68, 0.28, 0.04, -0.26, 0.46, -0.52, -0.74];
  // Platform sector azimuths
  const srcAzimuth = [0.0, (Math.PI * 2) / 3, (Math.PI * 4) / 3, Math.PI];
  // 7 architectural Y planes for Veracity Strata
  const taxStrataY = [45, 30, 15, 0, -15, -30, -45];

  for (let i = 0; i < count; i++) {
    const n = nodes[i];
    const i3 = i * 3;

    // 1. GALAXY — real 3D semantic coordinates from build_data.py
    galaxy[i3] = n.x;
    galaxy[i3 + 1] = n.y;
    galaxy[i3 + 2] = n.z;

    const u1 = hashUnit(i, 11);
    const u2 = hashUnit(i, 29);
    const u3 = hashUnit(i, 53);

    // 2. SPHERE — concentric geodesic orbital veracity shells
    {
      let radius;
      let phi;
      let theta;

      if (n.type === 4) {
        // Platform hubs at inner triangle core
        radius = 12;
        theta = srcAzimuth[n.src] ?? 0;
        phi = Math.PI * 0.5;
      } else if (n.type === 3) {
        // Narrative hubs on inner constellation ring
        radius = 22 + u1 * 4;
        theta = i * goldenAngle;
        phi = Math.acos(1 - 2 * ((u2 * 0.72) + 0.14));
      } else if (n.type === 2) {
        // Visual reuse clusters on luminous orbital shell
        radius = 33 + u1 * 4;
        theta = i * goldenAngle * 1.3;
        phi = Math.acos(1 - 2 * u2);
      } else if (n.type === 1) {
        // Extracted entities forming mid-geodesic web
        radius = 40 + u1 * 9;
        theta = (srcAzimuth[n.src] ?? 0) + (u2 - 0.5) * 2.1;
        phi = Math.acos(Math.max(-0.98, Math.min(0.98, (u3 - 0.5) * 1.82)));
      } else {
        // Archival samples stratified by taxonomy latitude + platform longitude
        radius = 52 + u1 * 13;
        const latCenter = taxSphereLat[n.tax] ?? 0;
        const yUnit = Math.max(-0.96, Math.min(0.96, latCenter + (u2 - 0.5) * 0.24));
        phi = Math.acos(yUnit);
        theta = (srcAzimuth[n.src] ?? 0) + (u3 - 0.5) * 1.95;
      }

      sphere[i3] = radius * Math.sin(phi) * Math.cos(theta);
      sphere[i3 + 1] = radius * Math.cos(phi);
      sphere[i3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    }

    // 3. HELIX — Triple-Strand Platform DNA Helix with cross-platform central spine
    {
      const heightSpan = 112;
      const turns = 3.2;
      if (n.type >= 3 || n.src === 3) {
        // Narrative hubs & cross-platform bridges along central axis
        const t = u1;
        const y = (t - 0.5) * (heightSpan * 0.86);
        const ang = t * Math.PI * 2 * turns + u2 * Math.PI * 2;
        const r = n.type === 4 ? 18 : 7 + u3 * 8;
        helix[i3] = Math.cos(ang) * r;
        helix[i3 + 1] = y;
        helix[i3 + 2] = Math.sin(ang) * r;
      } else {
        // 3 platform strands (Reddit, Twitter, FakeNewsNet)
        const strandPhase = (n.src % 3) * ((Math.PI * 2) / 3);
        // Sort vertically by taxonomy band + organic jitter so veracity bands read along the helix
        const taxBand = (6 - n.tax) / 6;
        const t = Math.max(0.02, Math.min(0.98, taxBand * 0.78 + u1 * 0.22));
        const y = (t - 0.5) * heightSpan;
        const theta = t * Math.PI * 2 * turns + strandPhase + (u2 - 0.5) * 0.36;
        const baseR = n.type === 2 ? 25 : n.type === 1 ? 30 : 37;
        const tubeR = (u3 - 0.5) * (n.type === 0 ? 11 : 6);
        const r = baseR + tubeR;

        helix[i3] = Math.cos(theta) * r;
        helix[i3 + 1] = y + (u2 - 0.5) * 3.2;
        helix[i3 + 2] = Math.sin(theta) * r;
      }
    }

    // 4. STRATA — 7 Horizontal Architectural Veracity Planes
    {
      const planeY = taxStrataY[n.tax] ?? 0;
      const sectorBase = srcAzimuth[n.src] ?? 0;
      const degNorm = Math.min(1, Math.log1p(n.deg) / 6.5);
      let r;
      if (n.type === 4) {
        r = 6;
      } else if (n.type === 3) {
        r = 11 + u1 * 7;
      } else if (n.type === 2) {
        r = 18 + u1 * 10;
      } else if (n.type === 1) {
        r = 14 + (1 - degNorm) * 34 + u1 * 6;
      } else {
        r = 22 + Math.sqrt(u1) * 44;
      }
      const angle = sectorBase + (u2 - 0.5) * 1.88 + (i % 17) * 0.012;
      const yJitter = n.type >= 2 ? 0 : (u3 - 0.5) * 3.4;

      strata[i3] = Math.cos(angle) * r;
      strata[i3 + 1] = planeY + yJitter;
      strata[i3 + 2] = Math.sin(angle) * r;
    }
  }

  return { galaxy, sphere, helix, strata };
}

/* ═══════════════════════════════════════════════════════════════════════════
   CUSTOM GPU SHADERS
   ═══════════════════════════════════════════════════════════════════════════ */

const NODE_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aPosA;
  attribute vec3 aPosB;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aShape;
  attribute float aFocus;

  uniform float uMorph;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uScale;

  varying vec3 vColor;
  varying float vShape;
  varying float vFocus;

  void main() {
    vec3 pos = mix(aPosA, aPosB, uMorph);
    float isBeacon = step(1.5, aShape);
    float isSelected = step(1.2, aFocus);
    float pulse = 1.0 + 0.075 * sin(uTime * 2.5 + pos.x * 0.14 + pos.z * 0.12) * (isBeacon + isSelected * 1.4);

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float dist = max(1.0, -mvPos.z);
    float boost = isSelected > 0.5 ? 1.65 : (aFocus > 0.85 ? 1.15 : 1.0);
    float sz = aSize * boost * pulse * (uScale / dist) * uPixelRatio;
    gl_PointSize = aFocus < 0.01 ? 0.0 : clamp(sz, 1.75 * uPixelRatio, 54.0 * uPixelRatio);

    vColor = aColor;
    vShape = aShape;
    vFocus = aFocus;
  }
`;

const NODE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uLightMode;

  varying vec3 vColor;
  varying float vShape;
  varying float vFocus;

  void main() {
    if (vFocus < 0.01) discard;

    vec2 uv = gl_PointCoord * 2.0 - 1.0;
    float r = length(uv);
    float alpha = 0.0;
    vec3 col = vColor;

    if (vShape < 0.5) {
      // Sample: crisp circular micro-star
      if (r > 1.0) discard;
      float core = smoothstep(0.64, 0.14, r);
      float halo = exp(-r * r * 3.3) * (uLightMode > 0.5 ? 0.30 : 0.62);
      alpha = clamp(core * 0.94 + halo, 0.0, 1.0);
      col = mix(col, uLightMode > 0.5 ? col * 0.72 : vec3(1.0), core * (uLightMode > 0.5 ? 0.15 : 0.45));
    } else if (vShape < 1.5) {
      // Entity: luminous diamond node
      float d = abs(uv.x) + abs(uv.y);
      if (d > 1.04 && r > 1.0) discard;
      float diamond = smoothstep(0.88, 0.24, d);
      float halo = exp(-r * r * 3.0) * (uLightMode > 0.5 ? 0.26 : 0.54);
      alpha = clamp(diamond * 0.95 + halo, 0.0, 1.0);
      col = mix(col, uLightMode > 0.5 ? col * 0.68 : vec3(1.0), diamond * (uLightMode > 0.5 ? 0.14 : 0.38));
    } else {
      // Platform / Narrative / Visual Reuse Hub: beacon + reticle ring
      if (r > 1.0) discard;
      float core = smoothstep(0.46, 0.08, r);
      float ring = smoothstep(0.095, 0.0, abs(r - 0.76));
      float glow = exp(-r * r * 2.5) * (uLightMode > 0.5 ? 0.24 : 0.52);
      alpha = clamp(core + ring * 0.85 + glow, 0.0, 1.0);
      col = mix(col, uLightMode > 0.5 ? col * 0.62 : vec3(1.0, 0.98, 0.92), core * (uLightMode > 0.5 ? 0.18 : 0.58));
    }

    // Highlight halo on selected focal node
    if (vFocus > 1.2) {
      float selRing = smoothstep(0.09, 0.0, abs(r - 0.88));
      vec3 selCol = uLightMode > 0.5 ? vec3(0.36, 0.25, 0.84) : vec3(0.95, 0.81, 0.52);
      col = mix(col, selCol, selRing * 0.92);
      alpha = max(alpha, selRing);
    }

    float dimFactor = vFocus > 1.2 ? 1.0 : clamp(vFocus, 0.0, 1.0);
    float finalAlpha = alpha * dimFactor * (uLightMode > 0.5 ? 0.88 : 0.94);
    if (finalAlpha < 0.015) discard;

    gl_FragColor = vec4(col, finalAlpha);
  }
`;

const AMBIENT_EDGE_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aPosA;
  attribute vec3 aPosB;
  attribute float aVis;

  uniform float uMorph;

  varying float vVis;

  void main() {
    vVis = aVis;
    vec3 pos = mix(aPosA, aPosB, uMorph);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const AMBIENT_EDGE_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;

  varying float vVis;

  void main() {
    if (vVis < 0.01) discard;
    gl_FragColor = vec4(uColor, uOpacity * vVis);
  }
`;

const HIGHLIGHT_EDGE_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aPosA;
  attribute vec3 aPosB;
  attribute vec3 aColor;
  attribute float aAlpha;

  uniform float uMorph;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    vec3 pos = mix(aPosA, aPosB, uMorph);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const HIGHLIGHT_EDGE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uOpacityBoost;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float a = clamp(vAlpha * uOpacityBoost, 0.0, 1.0);
    if (a < 0.01) discard;
    gl_FragColor = vec4(vColor, a);
  }
`;

function ensureWorkbenchMicroStyles() {
  if (document.getElementById('axiom-wb-micro-styles')) return;
  const style = document.createElement('style');
  style.id = 'axiom-wb-micro-styles';
  style.textContent = `
    #workbench-overlay[hidden] {
      display: none !important;
    }
    .wb-lod-strip {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      padding: 4px;
      border-radius: var(--radius-pill);
      background: var(--glass-strong);
      border: 1px solid var(--glass-border);
      backdrop-filter: blur(22px) saturate(180%);
      -webkit-backdrop-filter: blur(22px) saturate(180%);
      box-shadow: var(--shadow-glass);
    }
    .wb-lod-btn {
      height: 30px;
      padding: 0 9px;
      border-radius: var(--radius-pill);
      font-family: var(--font-mono);
      font-size: 9.5px;
      font-weight: 600;
      letter-spacing: 0.06em;
      color: var(--muted);
      transition: background-color 0.2s ease, color 0.2s ease;
      white-space: nowrap;
    }
    .wb-lod-btn:hover {
      color: var(--ink);
    }
    .wb-lod-btn.is-active {
      background: rgba(var(--accent-gold-rgb), 0.2);
      color: var(--accent-gold);
      box-shadow: inset 0 0 0 1px rgba(var(--accent-gold-rgb), 0.45);
    }
    .wb-color-btn {
      height: 38px;
      padding: 0 12px;
      border-radius: var(--radius-pill);
      background: var(--glass-strong);
      border: 1px solid var(--glass-border);
      backdrop-filter: blur(20px);
      -webkit-backdrop-filter: blur(20px);
      font-family: var(--font-mono);
      font-size: 9.5px;
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--ink-soft);
      box-shadow: var(--shadow-glass);
      transition: border-color 0.2s ease, color 0.2s ease;
    }
    .wb-color-btn:hover {
      border-color: rgba(var(--accent-rgb), 0.5);
      color: var(--ink);
    }
    .wb-loading-pill {
      display: none;
      align-items: center;
      gap: 8px;
      padding: 6px 12px;
      border-radius: var(--radius-pill);
      background: var(--glass-strong);
      border: 1px solid rgba(var(--accent-rgb), 0.45);
      font-family: var(--font-mono);
      font-size: 10px;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--accent);
      width: fit-content;
    }
    .wb-loading-pill.is-visible {
      display: inline-flex;
    }
    .wb-loading-pill__spin {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      border: 1.5px solid rgba(var(--accent-rgb), 0.25);
      border-top-color: var(--accent);
      animation: wbSpin 0.75s linear infinite;
    }
    @keyframes wbSpin {
      to { transform: rotate(360deg); }
    }
    .forensic-mosaic {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      grid-template-rows: repeat(2, 1fr);
      width: 100%;
      height: 100%;
      gap: 2px;
      background: var(--bg);
    }
    .forensic-mosaic__cell {
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: var(--bg-surface);
    }
    .forensic-media--mono {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 6px;
      aspect-ratio: 16 / 6;
      background: radial-gradient(circle at 50% 35%, rgba(var(--accent-rgb), 0.16), var(--bg-elevated) 75%);
    }
    .forensic-mono-mark {
      font-family: var(--font-serif);
      font-style: italic;
      font-size: 28px;
      color: var(--ink);
      opacity: 0.9;
    }
    .forensic-mono-sub {
      font-family: var(--font-mono);
      font-size: 10px;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--muted);
    }
    @media (max-width: 1200px) {
      .wb-lod-strip,
      .wb-color-btn {
        display: none;
      }
    }
  `;
  document.head.appendChild(style);
}

/* ═══════════════════════════════════════════════════════════════════════════
   MAIN WORKBENCH INITIALIZER
   ═══════════════════════════════════════════════════════════════════════════ */

export function initGraphWorkbench(
  overlayEl,
  { dataStore, manifest: passedManifest, onClose, onLodLoaded } = {}
) {
  if (!overlayEl) {
    throw new Error('initGraphWorkbench requires a valid overlayEl');
  }

  ensureWorkbenchMicroStyles();

  const getManifest = () => passedManifest || dataStore?.manifest || null;
  const getTaxonomyList = () => getManifest()?.taxonomy || TAXONOMY_FALLBACK;
  const getLodTiers = () =>
    getManifest()?.lodTiers || [
      { id: 0, label: '2.4K', name: 'CURATED CORE', maxShard: 0 },
      { id: 1, label: '7.4K', name: 'CLUSTER FIELD', maxShard: 2 },
      { id: 2, label: '12.4K', name: 'DEEP MATRIX', maxShard: 4 },
      { id: 3, label: '19.8K', name: 'FULL ATLAS', maxShard: 7 },
    ];

  // Preserve existing #workbench-canvas if present, create otherwise
  let canvas = overlayEl.querySelector('#workbench-canvas');
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'workbench-canvas';
    canvas.dataset.cursor = 'DRAG · ORBIT';
  }

  // Clear legacy unstyled placeholders while keeping #workbench-canvas as first child
  overlayEl.innerHTML = '';
  overlayEl.appendChild(canvas);

  /* ─────────────────────────────────────────────────────────────────────────
     BUILD HUD & MULTIMODAL FORENSIC DRAWER (MATCHES css/workbench.css 1:1)
     ───────────────────────────────────────────────────────────────────────── */
  const taxList = getTaxonomyList();
  const lodTiers = getLodTiers();

  const hudEl = document.createElement('div');
  hudEl.className = 'wb-hud';
  hudEl.innerHTML = `
    <!-- Top-Left Search & Multi-Axis Filters -->
    <div class="wb-search-panel">
      <div class="wb-search-box">
        <svg class="wb-search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
          <circle cx="11" cy="11" r="7"></circle>
          <path d="M20 20l-4.2-4.2" stroke-linecap="round"></path>
        </svg>
        <input
          class="wb-search-input"
          id="wb-search-input"
          type="search"
          placeholder="Search ${fmtNum(getManifest()?.corpus?.totalNodes || 21529)} claims, entities, visual clusters…"
          autocomplete="off"
          spellcheck="false"
          aria-label="Search Knowledge Graph"
        />
        <button class="wb-search-clear" type="button" data-wb-search-clear aria-label="Clear search">×</button>
        <span class="wb-search-kbd" aria-hidden="true">/</span>
      </div>

      <div class="wb-search-results" id="wb-search-results" role="listbox" aria-label="Search matches"></div>

      <!-- Platform Source Filter Pills -->
      <div class="wb-filter-pills" role="group" aria-label="Platform filter" data-filter-group="source">
        <button class="wb-pill is-active" type="button" data-filter-source="all">ALL</button>
        <button class="wb-pill" type="button" data-filter-source="reddit">REDDIT</button>
        <button class="wb-pill" type="button" data-filter-source="twitter">TWITTER</button>
        <button class="wb-pill" type="button" data-filter-source="fakenewsnet">FAKENEWSNET</button>
      </div>

      <!-- Veracity & Node Type Filter Pills -->
      <div class="wb-filter-pills" role="group" aria-label="Veracity and node type filter">
        <button class="wb-pill is-active" type="button" data-filter-veracity="all">ALL VERACITY</button>
        <button class="wb-pill wb-pill--disinfo" type="button" data-filter-veracity="disinfo">DISINFO</button>
        <button class="wb-pill wb-pill--authentic" type="button" data-filter-veracity="authentic">AUTHENTIC</button>
      </div>

      <div class="wb-filter-pills" role="group" aria-label="Node type filter">
        <button class="wb-pill is-active" type="button" data-filter-type="all">ALL TYPES</button>
        <button class="wb-pill" type="button" data-filter-type="samples">SAMPLES</button>
        <button class="wb-pill" type="button" data-filter-type="entities">ENTITIES</button>
        <button class="wb-pill" type="button" data-filter-type="visual">VISUAL REUSE</button>
      </div>

      <!-- 7-Class Taxonomy Color Dots -->
      <div class="wb-taxonomy-bar" role="group" aria-label="Taxonomy class filter" data-wb-tax-bar>
        ${taxList
          .map(
            (t) => `
          <button
            class="wb-tax-dot"
            type="button"
            data-filter-tax="${t.id}"
            title="${escapeHtml(t.name)} (${fmtNum(t.count)})"
            aria-label="Filter by ${escapeHtml(t.name)}"
            style="--dot-color:${escapeHtml(t.color)}"
          ></button>
        `
          )
          .join('')}
        <span class="wb-tax-active-label" data-wb-tax-label>ALL 7 TAXONOMIES</span>
      </div>
    </div>

    <!-- Top-Center Guided Forensic Tours -->
    <div class="wb-storylines" data-wb-storylines>
      <div class="wb-story-pills" data-wb-story-pills></div>
      <div class="wb-story-banner" data-wb-story-banner aria-live="polite">
        <div class="wb-story-banner__text">
          <span class="wb-story-banner__step" data-story-step></span>
          <strong data-story-heading style="display:block;margin-bottom:2px;font-weight:600"></strong>
          <span data-story-body></span>
        </div>
        <div class="wb-story-banner__nav">
          <button class="wb-story-step-btn" type="button" data-story-prev aria-label="Previous tour step">←</button>
          <button class="wb-story-step-btn" type="button" data-story-next aria-label="Next tour step">→</button>
          <button class="wb-story-step-btn" type="button" data-story-close aria-label="End tour">×</button>
        </div>
      </div>
    </div>

    <!-- Top-Right 4 GPU Layout Morph Modes + LOD + Controls + Close -->
    <div class="wb-layout-panel">
      <div class="wb-layout-modes" role="group" aria-label="3D layout topology">
        ${LAYOUT_MODES.map(
          (mode, i) => `
          <button
            class="wb-mode-btn${i === 0 ? ' is-active' : ''}"
            type="button"
            data-layout-mode="${mode}"
          >${LAYOUT_LABELS[mode]}</button>
        `
        ).join('')}
      </div>

      <button class="wb-color-btn" type="button" data-wb-color-mode title="Toggle node coloring: Taxonomy vs Platform">
        COLOR: TAXONOMY
      </button>

      <div class="wb-lod-strip" role="group" aria-label="Graph shard density" data-wb-lod-strip>
        ${lodTiers
          .map(
            (t) => `
          <button
            class="wb-lod-btn"
            type="button"
            data-lod-tier="${t.id}"
            title="${escapeHtml(t.name)}"
          >${escapeHtml(t.label)}</button>
        `
          )
          .join('')}
      </div>

      <button class="wb-icon-btn" type="button" data-wb-reset title="Reset 3D camera & clear selection" aria-label="Reset 3D camera">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
          <path d="M3 12a9 9 0 1 0 3-6.7L3 8" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M3 3v5h5" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </button>

      <button class="wb-close-btn" id="workbench-close" type="button" aria-label="Close 3D workbench">
        <span>ESC</span>
        <strong aria-hidden="true">×</strong>
      </button>
    </div>

    <!-- Bottom-Left Live Telemetry & Controls Hint -->
    <div class="wb-telemetry">
      <div class="wb-loading-pill" data-wb-loading>
        <span class="wb-loading-pill__spin" aria-hidden="true"></span>
        <span data-wb-loading-text>LOADING GRAPH SHARDS…</span>
      </div>
      <div class="wb-telemetry__stats" data-wb-telemetry>
        <span class="wb-telemetry__dot" aria-hidden="true"></span>
        <span data-wb-stat-nodes>0 NODES</span>
        <span class="wb-telemetry__sep">/</span>
        <span data-wb-stat-edges>0 EDGES</span>
        <span class="wb-telemetry__sep">/</span>
        <span data-wb-stat-layout>GALAXY</span>
      </div>
      <div class="wb-telemetry__hints">
        DRAG ORBIT · SHIFT+DRAG PAN · SCROLL ZOOM · CLICK NODE TO INSPECT · ESC CLOSE
      </div>
    </div>
  `;

  // Slide-Out Right-Side Multimodal Forensic Evidence Drawer
  const drawerEl = document.createElement('aside');
  drawerEl.className = 'forensic-drawer wb-drawer';
  drawerEl.id = 'wb-drawer';
  drawerEl.setAttribute('aria-hidden', 'true');
  drawerEl.setAttribute('aria-label', 'Multimodal forensic evidence drawer');
  drawerEl.innerHTML = `
    <div class="forensic-drawer__header">
      <div class="forensic-drawer__badges" data-drawer-badges></div>
      <div class="forensic-drawer__head-actions">
        <button class="forensic-drawer__btn" type="button" data-drawer-refocus title="Center camera on this node" aria-label="Center camera on node">◎</button>
        <button class="forensic-drawer__btn" type="button" data-drawer-close title="Close evidence drawer" aria-label="Close evidence drawer">×</button>
      </div>
    </div>
    <div class="forensic-drawer__body" data-drawer-body></div>
  `;

  // Pointer Hover Micro-Tooltip
  const tooltipEl = document.createElement('div');
  tooltipEl.className = 'wb-hover-tooltip';
  tooltipEl.setAttribute('role', 'tooltip');
  tooltipEl.innerHTML = `
    <div class="wb-hover-tooltip__title" data-tip-title></div>
    <div class="wb-hover-tooltip__meta" data-tip-meta></div>
  `;

  overlayEl.appendChild(hudEl);
  overlayEl.appendChild(drawerEl);
  overlayEl.appendChild(tooltipEl);

  /* ─────────────────────────────────────────────────────────────────────────
     DOM REFERENCES
     ───────────────────────────────────────────────────────────────────────── */
  const searchInput = hudEl.querySelector('#wb-search-input');
  const searchClearBtn = hudEl.querySelector('[data-wb-search-clear]');
  const searchResultsEl = hudEl.querySelector('#wb-search-results');
  const taxLabelEl = hudEl.querySelector('[data-wb-tax-label]');
  const storyPillsEl = hudEl.querySelector('[data-wb-story-pills]');
  const storyBannerEl = hudEl.querySelector('[data-wb-story-banner]');
  const storyStepEl = hudEl.querySelector('[data-story-step]');
  const storyHeadingEl = hudEl.querySelector('[data-story-heading]');
  const storyBodyEl = hudEl.querySelector('[data-story-body]');
  const loadingPillEl = hudEl.querySelector('[data-wb-loading]');
  const loadingTextEl = hudEl.querySelector('[data-wb-loading-text]');
  const statNodesEl = hudEl.querySelector('[data-wb-stat-nodes]');
  const statEdgesEl = hudEl.querySelector('[data-wb-stat-edges]');
  const statLayoutEl = hudEl.querySelector('[data-wb-stat-layout]');
  const colorModeBtn = hudEl.querySelector('[data-wb-color-mode]');
  const resetBtn = hudEl.querySelector('[data-wb-reset]');
  const closeBtn = hudEl.querySelector('#workbench-close');
  const drawerBadgesEl = drawerEl.querySelector('[data-drawer-badges]');
  const drawerBodyEl = drawerEl.querySelector('[data-drawer-body]');
  const drawerCloseBtn = drawerEl.querySelector('[data-drawer-close]');
  const drawerRefocusBtn = drawerEl.querySelector('[data-drawer-refocus]');
  const tipTitleEl = tooltipEl.querySelector('[data-tip-title]');
  const tipMetaEl = tooltipEl.querySelector('[data-tip-meta]');

  /* ─────────────────────────────────────────────────────────────────────────
     WORKBENCH STATE
     ───────────────────────────────────────────────────────────────────────── */
  let openState = false;
  let rafId = 0;
  let lastFrameTime = 0;
  let currentTheme =
    document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  let currentLodTier = -1;
  let colorMode = 'taxonomy'; // 'taxonomy' | 'platform'

  let activeLayout = 'galaxy';
  let prevLayout = 'galaxy';
  let morphProgress = 1.0;
  let morphDuration = 1.2;
  let morphElapsed = 1.2;

  const filters = {
    source: 'all',
    veracity: 'all',
    nodeType: 'all',
    taxonomy: null,
  };

  let selectedNodeIdx = -1;
  let hoveredNodeIdx = -1;
  let visibleNodeCount = 0;
  let visibleEdgeCount = 0;
  let lastBuiltNodeCount = 0;
  let lastBuiltEdgeCount = 0;

  let layouts = null; // { galaxy, sphere, helix, strata }
  let currentFocusArray = null; // Float32Array(nodeCount)
  let currentHighlightData = null;

  // Storyline tour state
  let activeStoryline = null;
  let activeStoryStepIdx = 0;
  let storylinesRendered = false;

  // Search keyboard highlight state
  let currentSearchMatches = [];
  let searchHighlightIdx = -1;

  /* ─────────────────────────────────────────────────────────────────────────
     THREE.JS ENGINE SETUP
     ───────────────────────────────────────────────────────────────────────── */
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(currentTheme === 'light' ? 0xf6f3ee : 0x050508, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, 1, 0.5, 950);

  // Subtle architectural polar orbital grid grounding 3D depth
  const gridGroup = new THREE.Group();
  const ringMat = new THREE.LineBasicMaterial({
    color: currentTheme === 'light' ? 0x16141a : 0xf2f1ed,
    transparent: true,
    opacity: currentTheme === 'light' ? 0.08 : 0.06,
    depthWrite: false,
  });

  function makeCircleLine(radius, segments = 128) {
    const pts = [];
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
    }
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    return new THREE.Line(g, ringMat);
  }

  gridGroup.add(makeCircleLine(32, 96));
  gridGroup.add(makeCircleLine(64, 128));
  gridGroup.add(makeCircleLine(96, 144));
  // Subtle axial crosshairs
  {
    const axisPts = [
      new THREE.Vector3(-104, 0, 0), new THREE.Vector3(104, 0, 0),
      new THREE.Vector3(0, 0, -104), new THREE.Vector3(0, 0, 104),
    ];
    const axisGeo = new THREE.BufferGeometry().setFromPoints(axisPts);
    gridGroup.add(new THREE.LineSegments(axisGeo, ringMat));
  }
  gridGroup.position.y = -52;
  scene.add(gridGroup);

  // Dynamic Three.js graph objects
  let pointsMesh = null;
  let pointsGeo = null;
  let pointsMat = null;

  let ambientEdgesMesh = null;
  let ambientEdgesGeo = null;
  let ambientEdgesMat = null;

  let highlightEdgesMesh = null;
  let highlightEdgesGeo = null;
  let highlightEdgesMat = null;

  /* ─────────────────────────────────────────────────────────────────────────
     SMOOTH SPHERICAL ORBIT / PAN / ZOOM / FLY-TO CAMERA
     ───────────────────────────────────────────────────────────────────────── */
  const camState = {
    theta: 0.42,
    phi: 1.18,
    radius: 158,
    target: new THREE.Vector3(0, 0, 0),
    goalTheta: 0.42,
    goalPhi: 1.18,
    goalRadius: 158,
    goalTarget: new THREE.Vector3(0, 0, 0),
    isFlying: false,
    flyElapsed: 0,
    flyDuration: 0.92,
    flyStartTarget: new THREE.Vector3(),
    flyStartRadius: 158,
    flyStartTheta: 0.42,
    flyStartPhi: 1.18,
    flyEndTarget: new THREE.Vector3(),
    flyEndRadius: 34,
    flyEndTheta: 0.42,
    flyEndPhi: 1.12,
  };

  let isPointerDragging = false;
  let dragMoved = false;
  let isPanning = false;
  let lastPointerX = 0;
  let lastPointerY = 0;
  let pointerDownX = 0;
  let pointerDownY = 0;
  let userInteractedRecently = 0;

  // Touch pinch state
  const activePointers = new Map();
  let lastPinchDist = 0;

  function syncCameraTransform() {
    const sinPhi = Math.sin(camState.phi);
    const cosPhi = Math.cos(camState.phi);
    const sinTheta = Math.sin(camState.theta);
    const cosTheta = Math.cos(camState.theta);

    camera.position.set(
      camState.target.x + camState.radius * sinPhi * sinTheta,
      camState.target.y + camState.radius * cosPhi,
      camState.target.z + camState.radius * sinPhi * cosTheta
    );
    camera.lookAt(camState.target);
    camera.updateMatrixWorld();
  }

  function resetCamera(instant = false) {
    camState.isFlying = false;
    camState.goalTheta = 0.42;
    camState.goalPhi = 1.18;
    camState.goalRadius = 158;
    camState.goalTarget.set(0, 0, 0);
    if (instant) {
      camState.theta = camState.goalTheta;
      camState.phi = camState.goalPhi;
      camState.radius = camState.goalRadius;
      camState.target.copy(camState.goalTarget);
      syncCameraTransform();
    }
  }

  function getMorphedNodePosition(idx, outVec = new THREE.Vector3()) {
    if (!layouts) return outVec.set(0, 0, 0);
    const arrA = layouts[prevLayout];
    const arrB = layouts[activeLayout];
    const i3 = idx * 3;
    const t = easeInOutCubic(morphProgress);
    outVec.set(
      arrA[i3] + (arrB[i3] - arrA[i3]) * t,
      arrA[i3 + 1] + (arrB[i3 + 1] - arrA[i3 + 1]) * t,
      arrA[i3 + 2] + (arrB[i3 + 2] - arrA[i3 + 2]) * t
    );
    return outVec;
  }

  function flyToNodeIdx(idx) {
    const node = dataStore.nodes[idx];
    if (!node || !layouts) return;

    const pos = getMorphedNodePosition(idx, new THREE.Vector3());
    const idealDist =
      node.type === 4 ? 54 : node.type === 3 ? 44 : node.type === 2 ? 38 : node.type === 1 ? 32 : 24;

    camState.isFlying = true;
    camState.flyElapsed = 0;
    camState.flyDuration = 0.92;
    camState.flyStartTarget.copy(camState.target);
    camState.flyStartRadius = camState.radius;
    camState.flyStartTheta = camState.theta;
    camState.flyStartPhi = camState.phi;

    camState.flyEndTarget.copy(pos);
    camState.flyEndRadius = idealDist;
    // Gently orient toward node from outward angle
    const outwardTheta = Math.atan2(pos.x, pos.z);
    let deltaTheta = outwardTheta - camState.theta;
    while (deltaTheta > Math.PI) deltaTheta -= Math.PI * 2;
    while (deltaTheta < -Math.PI) deltaTheta += Math.PI * 2;
    camState.flyEndTheta = camState.theta + deltaTheta * 0.45;
    camState.flyEndPhi = Math.max(0.55, Math.min(2.15, 1.16));

    camState.goalTarget.copy(pos);
    camState.goalRadius = idealDist;
    camState.goalTheta = camState.flyEndTheta;
    camState.goalPhi = camState.flyEndPhi;
  }

  function resize() {
    const w = overlayEl.clientWidth || window.innerWidth;
    const h = overlayEl.clientHeight || window.innerHeight;
    if (w <= 0 || h <= 0) return;
    const pr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();

    if (pointsMat) {
      pointsMat.uniforms.uPixelRatio.value = pr;
      pointsMat.uniforms.uScale.value = Math.max(240, h * 0.48);
    }
  }

  /* ─────────────────────────────────────────────────────────────────────────
     GPU GEOMETRY CONSTRUCTION & COLORING
     ───────────────────────────────────────────────────────────────────────── */

  function getNodeColorTuple(node) {
    const isLight = currentTheme === 'light';
    if (colorMode === 'platform') {
      const platHex =
        node.src === 0
          ? isLight
            ? '#b45309'
            : '#e6c280'
          : node.src === 1
            ? isLight
              ? '#0284c7'
              : '#38bdf8'
            : node.src === 2
              ? isLight
                ? '#e11d48'
                : '#fb7185'
              : isLight
                ? '#6d28d9'
                : '#a78bfa';
      return hexToRgbTuple(platHex);
    }

    // Taxonomy mode (with bright beacon override for platform/narrative/visual hubs)
    if (node.type === 4) {
      return hexToRgbTuple(isLight ? '#16141a' : '#f4f1ea');
    }
    if (node.type === 3) {
      return hexToRgbTuple(isLight ? '#9a6b24' : '#e6c280');
    }
    if (node.type === 2) {
      return hexToRgbTuple(isLight ? '#0284c7' : '#38bdf8');
    }

    const tax = dataStore.getTaxonomy(node.tax);
    const rgb = hexToRgbTuple(tax?.color || '#a78bfa');
    if (isLight) {
      // Deepen slightly for high-contrast gallery alabaster legibility
      return [rgb[0] * 0.78, rgb[1] * 0.78, rgb[2] * 0.78];
    }
    return rgb;
  }

  function getNodeBaseSize(node) {
    if (node.type === 4) return 18.0;
    if (node.type === 3) return 14.5;
    if (node.type === 2) return 12.2;
    if (node.type === 1) return 5.4 + Math.min(5.5, Math.log1p(node.deg) * 1.15);
    return 3.4 + Math.min(3.8, Math.log1p(node.deg) * 0.75) + (node.feat ? 1.2 : 0);
  }

  function getNodeShapeCode(node) {
    if (node.type >= 2) return 2.0; // Beacon + orbital ring
    if (node.type === 1) return 1.0; // Diamond crystal
    return 0.0; // Star circle
  }

  function rebuildColorsAttribute() {
    if (!pointsGeo) return;
    const nodes = dataStore.nodes;
    const colAttr = pointsGeo.getAttribute('aColor');
    const arr = colAttr.array;
    for (let i = 0; i < nodes.length; i++) {
      const rgb = getNodeColorTuple(nodes[i]);
      const i3 = i * 3;
      arr[i3] = rgb[0];
      arr[i3 + 1] = rgb[1];
      arr[i3 + 2] = rgb[2];
    }
    colAttr.needsUpdate = true;
  }

  function buildGraphBuffers() {
    const nodes = dataStore.nodes;
    const edges = dataStore.edges;
    const nodeCount = nodes.length;
    const edgeCount = edges.length;

    if (nodeCount === 0) return;

    layouts = computeLayoutArrays(nodes);
    const posA = layouts[prevLayout];
    const posB = layouts[activeLayout];

    // Dispose old point cloud
    if (pointsMesh) {
      scene.remove(pointsMesh);
      pointsGeo?.dispose();
      pointsMat?.dispose();
    }

    const colors = new Float32Array(nodeCount * 3);
    const sizes = new Float32Array(nodeCount);
    const shapes = new Float32Array(nodeCount);
    currentFocusArray = new Float32Array(nodeCount);

    for (let i = 0; i < nodeCount; i++) {
      const n = nodes[i];
      const rgb = getNodeColorTuple(n);
      const i3 = i * 3;
      colors[i3] = rgb[0];
      colors[i3 + 1] = rgb[1];
      colors[i3 + 2] = rgb[2];
      sizes[i] = getNodeBaseSize(n);
      shapes[i] = getNodeShapeCode(n);
      currentFocusArray[i] = 1.0;
    }

    pointsGeo = new THREE.BufferGeometry();
    pointsGeo.setAttribute('position', new THREE.BufferAttribute(posB, 3));
    pointsGeo.setAttribute('aPosA', new THREE.BufferAttribute(posA, 3));
    pointsGeo.setAttribute('aPosB', new THREE.BufferAttribute(posB, 3));
    pointsGeo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    pointsGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    pointsGeo.setAttribute('aShape', new THREE.BufferAttribute(shapes, 1));
    pointsGeo.setAttribute('aFocus', new THREE.BufferAttribute(currentFocusArray, 1));

    const pr = Math.min(window.devicePixelRatio || 1, 2);
    const h = overlayEl.clientHeight || window.innerHeight || 800;
    const isLight = currentTheme === 'light';

    pointsMat = new THREE.ShaderMaterial({
      vertexShader: NODE_VERTEX_SHADER,
      fragmentShader: NODE_FRAGMENT_SHADER,
      uniforms: {
        uMorph: { value: easeInOutCubic(morphProgress) },
        uTime: { value: 0 },
        uPixelRatio: { value: pr },
        uScale: { value: Math.max(240, h * 0.48) },
        uLightMode: { value: isLight ? 1.0 : 0.0 },
      },
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: isLight ? THREE.NormalBlending : THREE.AdditiveBlending,
    });

    pointsMesh = new THREE.Points(pointsGeo, pointsMat);
    pointsMesh.frustumCulled = false;
    scene.add(pointsMesh);

    // Dispose old ambient edges
    if (ambientEdgesMesh) {
      scene.remove(ambientEdgesMesh);
      ambientEdgesGeo?.dispose();
      ambientEdgesMat?.dispose();
    }

    // Build ambient structural edge filaments (all loaded edges up to 75K in 1 draw call!)
    const maxAmbientEdges = Math.min(edgeCount, 75000);
    const edgePosA = new Float32Array(maxAmbientEdges * 6);
    const edgePosB = new Float32Array(maxAmbientEdges * 6);
    const edgeVis = new Float32Array(maxAmbientEdges * 2);

    for (let i = 0; i < maxAmbientEdges; i++) {
      const [u, v] = edges[i];
      const u3 = u * 3;
      const v3 = v * 3;
      const e6 = i * 6;

      edgePosA[e6] = posA[u3];
      edgePosA[e6 + 1] = posA[u3 + 1];
      edgePosA[e6 + 2] = posA[u3 + 2];
      edgePosA[e6 + 3] = posA[v3];
      edgePosA[e6 + 4] = posA[v3 + 1];
      edgePosA[e6 + 5] = posA[v3 + 2];

      edgePosB[e6] = posB[u3];
      edgePosB[e6 + 1] = posB[u3 + 1];
      edgePosB[e6 + 2] = posB[u3 + 2];
      edgePosB[e6 + 3] = posB[v3];
      edgePosB[e6 + 4] = posB[v3 + 1];
      edgePosB[e6 + 5] = posB[v3 + 2];

      edgeVis[i * 2] = 1.0;
      edgeVis[i * 2 + 1] = 1.0;
    }

    ambientEdgesGeo = new THREE.BufferGeometry();
    ambientEdgesGeo.setAttribute('position', new THREE.BufferAttribute(edgePosB, 3));
    ambientEdgesGeo.setAttribute('aPosA', new THREE.BufferAttribute(edgePosA, 3));
    ambientEdgesGeo.setAttribute('aPosB', new THREE.BufferAttribute(edgePosB, 3));
    ambientEdgesGeo.setAttribute('aVis', new THREE.BufferAttribute(edgeVis, 1));

    ambientEdgesMat = new THREE.ShaderMaterial({
      vertexShader: AMBIENT_EDGE_VERTEX_SHADER,
      fragmentShader: AMBIENT_EDGE_FRAGMENT_SHADER,
      uniforms: {
        uMorph: { value: easeInOutCubic(morphProgress) },
        uColor: { value: new THREE.Color(isLight ? 0x26232e : 0x9aa4c2) },
        uOpacity: { value: isLight ? 0.11 : 0.085 },
      },
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: isLight ? THREE.NormalBlending : THREE.AdditiveBlending,
    });

    ambientEdgesMesh = new THREE.LineSegments(ambientEdgesGeo, ambientEdgesMat);
    ambientEdgesMesh.frustumCulled = false;
    scene.add(ambientEdgesMesh);

    lastBuiltNodeCount = nodeCount;
    lastBuiltEdgeCount = edgeCount;

    // Re-apply active filters and selection state onto newly built GPU buffers
    applyFilterAndFocusToGpu();
    if (selectedNodeIdx >= 0 && selectedNodeIdx < nodeCount) {
      rebuildHighlightConstellation(selectedNodeIdx);
    } else {
      clearHighlightConstellation();
    }
    updateTelemetry();
  }

  /* ─────────────────────────────────────────────────────────────────────────
     HIGH-INTENSITY 1-HOP & 2-HOP NEIGHBORHOOD CONSTELLATION
     ───────────────────────────────────────────────────────────────────────── */

  function clearHighlightConstellation() {
    currentHighlightData = null;
    if (highlightEdgesMesh) {
      scene.remove(highlightEdgesMesh);
      highlightEdgesGeo?.dispose();
      highlightEdgesMat?.dispose();
      highlightEdgesMesh = null;
      highlightEdgesGeo = null;
      highlightEdgesMat = null;
    }
    if (ambientEdgesMat) {
      ambientEdgesMat.uniforms.uOpacity.value = currentTheme === 'light' ? 0.11 : 0.085;
    }
  }

  function rebuildHighlightConstellation(focusIdx) {
    clearHighlightConstellation();
    if (focusIdx < 0 || !layouts || focusIdx >= dataStore.nodes.length) return;

    const nb = dataStore.getNeighborhood(focusIdx, 540);
    currentHighlightData = nb;

    const totalSegs =
      nb.visualEdges.length + nb.hop1Edges.length + nb.hop2Edges.length;

    if (ambientEdgesMat) {
      // Softly dim ambient edges so the focused evidence constellation shines
      ambientEdgesMat.uniforms.uOpacity.value = currentTheme === 'light' ? 0.032 : 0.022;
    }

    if (totalSegs === 0) return;

    const posA = layouts[prevLayout];
    const posB = layouts[activeLayout];
    const isLight = currentTheme === 'light';

    const colGold = hexToRgbTuple(isLight ? '#b45309' : '#e6c280');
    const colCyan = hexToRgbTuple(isLight ? '#0284c7' : '#38bdf8');
    const colViolet = hexToRgbTuple(isLight ? '#6d28d9' : '#a78bfa');

    const hPosA = new Float32Array(totalSegs * 6);
    const hPosB = new Float32Array(totalSegs * 6);
    const hColor = new Float32Array(totalSegs * 6);
    const hAlpha = new Float32Array(totalSegs * 2);

    let cursor = 0;
    function pushSegList(list, rgb, alpha) {
      for (let i = 0; i < list.length; i++) {
        const [u, v] = list[i];
        const u3 = u * 3;
        const v3 = v * 3;
        const c6 = cursor * 6;
        const c2 = cursor * 2;

        hPosA[c6] = posA[u3];
        hPosA[c6 + 1] = posA[u3 + 1];
        hPosA[c6 + 2] = posA[u3 + 2];
        hPosA[c6 + 3] = posA[v3];
        hPosA[c6 + 4] = posA[v3 + 1];
        hPosA[c6 + 5] = posA[v3 + 2];

        hPosB[c6] = posB[u3];
        hPosB[c6 + 1] = posB[u3 + 1];
        hPosB[c6 + 2] = posB[u3 + 2];
        hPosB[c6 + 3] = posB[v3];
        hPosB[c6 + 4] = posB[v3 + 1];
        hPosB[c6 + 5] = posB[v3 + 2];

        hColor[c6] = rgb[0];
        hColor[c6 + 1] = rgb[1];
        hColor[c6 + 2] = rgb[2];
        hColor[c6 + 3] = rgb[0];
        hColor[c6 + 4] = rgb[1];
        hColor[c6 + 5] = rgb[2];

        hAlpha[c2] = alpha;
        hAlpha[c2 + 1] = alpha;
        cursor++;
      }
    }

    // Draw 2-hop violet first, then 1-hop gold, then cyan visual-reuse on top
    pushSegList(nb.hop2Edges, colViolet, isLight ? 0.34 : 0.38);
    pushSegList(nb.hop1Edges, colGold, isLight ? 0.85 : 0.88);
    pushSegList(nb.visualEdges, colCyan, isLight ? 0.94 : 0.96);

    highlightEdgesGeo = new THREE.BufferGeometry();
    highlightEdgesGeo.setAttribute('position', new THREE.BufferAttribute(hPosB, 3));
    highlightEdgesGeo.setAttribute('aPosA', new THREE.BufferAttribute(hPosA, 3));
    highlightEdgesGeo.setAttribute('aPosB', new THREE.BufferAttribute(hPosB, 3));
    highlightEdgesGeo.setAttribute('aColor', new THREE.BufferAttribute(hColor, 3));
    highlightEdgesGeo.setAttribute('aAlpha', new THREE.BufferAttribute(hAlpha, 1));

    highlightEdgesMat = new THREE.ShaderMaterial({
      vertexShader: HIGHLIGHT_EDGE_VERTEX_SHADER,
      fragmentShader: HIGHLIGHT_EDGE_FRAGMENT_SHADER,
      uniforms: {
        uMorph: { value: easeInOutCubic(morphProgress) },
        uOpacityBoost: { value: 1.0 },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: isLight ? THREE.NormalBlending : THREE.AdditiveBlending,
    });

    highlightEdgesMesh = new THREE.LineSegments(highlightEdgesGeo, highlightEdgesMat);
    highlightEdgesMesh.frustumCulled = false;
    highlightEdgesMesh.renderOrder = 3;
    scene.add(highlightEdgesMesh);
  }

  /* ─────────────────────────────────────────────────────────────────────────
     FAST FILTER + SELECTION FOCUS ATTRIBUTE UPDATES
     ───────────────────────────────────────────────────────────────────────── */

  function applyFilterAndFocusToGpu() {
    if (!pointsGeo || !currentFocusArray) return;

    const nodes = dataStore.nodes;
    const edges = dataStore.edges;
    const focusAttr = pointsGeo.getAttribute('aFocus');
    const hasSel = selectedNodeIdx >= 0 && selectedNodeIdx < nodes.length;
    const nb = hasSel
      ? currentHighlightData || dataStore.getNeighborhood(selectedNodeIdx, 540)
      : null;

    let visNodes = 0;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const passes = dataStore.matchesFilters(n, filters);

      if (hasSel) {
        if (i === selectedNodeIdx) {
          currentFocusArray[i] = 1.45;
          visNodes++;
        } else if (nb.hop1Set.has(i)) {
          currentFocusArray[i] = 0.96;
          visNodes++;
        } else if (nb.hop2Set.has(i)) {
          currentFocusArray[i] = 0.56;
          visNodes++;
        } else if (passes) {
          currentFocusArray[i] = 0.14;
          visNodes++;
        } else {
          currentFocusArray[i] = 0.0;
        }
      } else {
        if (passes) {
          currentFocusArray[i] = i === hoveredNodeIdx ? 1.32 : 1.0;
          visNodes++;
        } else {
          currentFocusArray[i] = 0.0;
        }
      }
    }
    focusAttr.needsUpdate = true;
    visibleNodeCount = visNodes;

    // Update ambient edge visibility
    if (ambientEdgesGeo) {
      const visAttr = ambientEdgesGeo.getAttribute('aVis');
      const arr = visAttr.array;
      const maxAmbientEdges = Math.min(edges.length, arr.length / 2);
      let visEdges = 0;
      for (let i = 0; i < maxAmbientEdges; i++) {
        const [u, v] = edges[i];
        const show = currentFocusArray[u] > 0.01 && currentFocusArray[v] > 0.01 ? 1.0 : 0.0;
        arr[i * 2] = show;
        arr[i * 2 + 1] = show;
        if (show > 0.5) visEdges++;
      }
      visAttr.needsUpdate = true;
      visibleEdgeCount = visEdges;
    }

    updateTelemetry();
  }

  /* ─────────────────────────────────────────────────────────────────────────
     SMOOTH 1.2s GPU LAYOUT MORPHING
     ───────────────────────────────────────────────────────────────────────── */

  function syncLayoutBuffersForMorph(fromMode, toMode) {
    if (!layouts) return;
    const posA = layouts[fromMode];
    const posB = layouts[toMode];

    if (pointsGeo) {
      pointsGeo.setAttribute('aPosA', new THREE.BufferAttribute(posA, 3));
      pointsGeo.setAttribute('aPosB', new THREE.BufferAttribute(posB, 3));
      pointsGeo.setAttribute('position', new THREE.BufferAttribute(posB, 3));
    }

    if (ambientEdgesGeo) {
      const edges = dataStore.edges;
      const ePosA = ambientEdgesGeo.getAttribute('aPosA');
      const ePosB = ambientEdgesGeo.getAttribute('aPosB');
      const arrA = ePosA.array;
      const arrB = ePosB.array;
      const maxE = Math.min(edges.length, arrA.length / 6);
      for (let i = 0; i < maxE; i++) {
        const [u, v] = edges[i];
        const u3 = u * 3;
        const v3 = v * 3;
        const e6 = i * 6;
        arrA[e6] = posA[u3];
        arrA[e6 + 1] = posA[u3 + 1];
        arrA[e6 + 2] = posA[u3 + 2];
        arrA[e6 + 3] = posA[v3];
        arrA[e6 + 4] = posA[v3 + 1];
        arrA[e6 + 5] = posA[v3 + 2];

        arrB[e6] = posB[u3];
        arrB[e6 + 1] = posB[u3 + 1];
        arrB[e6 + 2] = posB[u3 + 2];
        arrB[e6 + 3] = posB[v3];
        arrB[e6 + 4] = posB[v3 + 1];
        arrB[e6 + 5] = posB[v3 + 2];
      }
      ePosA.needsUpdate = true;
      ePosB.needsUpdate = true;
    }

    // Re-sync highlight constellation edges cleanly if a node is selected
    if (selectedNodeIdx >= 0) {
      rebuildHighlightConstellation(selectedNodeIdx);
    }
  }

  function setLayoutMode(nextMode) {
    if (!LAYOUT_MODES.includes(nextMode) || nextMode === activeLayout) return;

    prevLayout = activeLayout;
    activeLayout = nextMode;
    morphElapsed = 0;
    morphProgress = 0;

    syncLayoutBuffersForMorph(prevLayout, activeLayout);

    if (pointsMat) pointsMat.uniforms.uMorph.value = 0;
    if (ambientEdgesMat) ambientEdgesMat.uniforms.uMorph.value = 0;
    if (highlightEdgesMat) highlightEdgesMat.uniforms.uMorph.value = 0;

    hudEl.querySelectorAll('[data-layout-mode]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.layoutMode === activeLayout);
    });
    updateTelemetry();

    // If a node is selected, smoothly re-center on its new destination coordinate
    if (selectedNodeIdx >= 0 && layouts) {
      const i3 = selectedNodeIdx * 3;
      const targetPos = new THREE.Vector3(
        layouts[activeLayout][i3],
        layouts[activeLayout][i3 + 1],
        layouts[activeLayout][i3 + 2]
      );
      camState.isFlying = true;
      camState.flyElapsed = 0;
      camState.flyDuration = 1.15;
      camState.flyStartTarget.copy(camState.target);
      camState.flyStartRadius = camState.radius;
      camState.flyStartTheta = camState.theta;
      camState.flyStartPhi = camState.phi;
      camState.flyEndTarget.copy(targetPos);
      camState.flyEndRadius = camState.radius;
      camState.flyEndTheta = camState.theta;
      camState.flyEndPhi = camState.phi;
    }
  }

  /* ─────────────────────────────────────────────────────────────────────────
     PROJECTED SCREEN-SPACE NEAREST-NODE PICKER (<0.6ms FOR 20K+ NODES)
     ───────────────────────────────────────────────────────────────────────── */
  const _projMatrix = new THREE.Matrix4();

  function pickNodeAtScreen(clientX, clientY, maxRadiusPx = 18) {
    if (!layouts || !currentFocusArray) return -1;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return -1;

    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const halfW = rect.width * 0.5;
    const halfH = rect.height * 0.5;
    const maxR2 = maxRadiusPx * maxRadiusPx;

    camera.updateMatrixWorld();
    _projMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const m = _projMatrix.elements;

    const arrA = layouts[prevLayout];
    const arrB = layouts[activeLayout];
    const t = easeInOutCubic(morphProgress);
    const nodes = dataStore.nodes;
    const count = nodes.length;

    let bestIdx = -1;
    let bestScore = Infinity;

    for (let i = 0; i < count; i++) {
      const foc = currentFocusArray[i];
      if (foc < 0.01) continue;

      const i3 = i * 3;
      const x = arrA[i3] + (arrB[i3] - arrA[i3]) * t;
      const y = arrA[i3 + 1] + (arrB[i3 + 1] - arrA[i3 + 1]) * t;
      const z = arrA[i3 + 2] + (arrB[i3 + 2] - arrA[i3 + 2]) * t;

      const w = m[3] * x + m[7] * y + m[11] * z + m[15];
      if (w <= 0.2) continue;

      const invW = 1.0 / w;
      const ndcZ = (m[2] * x + m[6] * y + m[10] * z + m[14]) * invW;
      if (ndcZ < -1.0 || ndcZ > 1.0) continue;

      const sx = ((m[0] * x + m[4] * y + m[8] * z + m[12]) * invW + 1.0) * halfW;
      const sy = (1.0 - (m[1] * x + m[5] * y + m[9] * z + m[13]) * invW) * halfH;

      const dx = sx - px;
      const dy = sy - py;
      const d2 = dx * dx + dy * dy;
      if (d2 > maxR2) continue;

      // Prefer closer screen distance, foreground depth, and prominent hubs/focused nodes
      const hubBias = nodes[i].type >= 2 ? 0.55 : nodes[i].type === 1 ? 0.8 : 1.0;
      const score = d2 * hubBias + (ndcZ + 1.0) * 16.0 - (foc > 0.8 ? 12.0 : 0.0);
      if (score < bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    return bestIdx;
  }

  /* ─────────────────────────────────────────────────────────────────────────
     MULTIMODAL FORENSIC EVIDENCE DRAWER (USES ALL 10,136 REAL IMAGES!)
     ───────────────────────────────────────────────────────────────────────── */

  function renderAtlasMediaMarkup(node, className = 'forensic-img', spriteClass = 'forensic-atlas-sprite') {
    const style = dataStore.getAtlasStyle(node);
    if (style.mode === 'img') {
      return `<img class="${className}" src="${escapeHtml(style.src)}" alt="${escapeHtml(node.label)}" loading="lazy">`;
    }
    if (style.mode === 'atlas') {
      return `<div class="${spriteClass}" role="img" aria-label="${escapeHtml(node.label)}" style="background-image:${style.backgroundImage};background-size:${style.backgroundSize};background-position:${style.backgroundPosition};background-repeat:no-repeat;"></div>`;
    }
    return '';
  }

  function openForensicDrawer(node) {
    if (!node) return;
    const tax = dataStore.getTaxonomy(node.tax);
    const srcMeta = dataStore.getSourceMeta(node.src);
    const typeMeta = dataStore.getNodeTypeMeta(node.type);
    const directNeighbors = dataStore.adj.get(node.idx) || [];
    const nb = currentHighlightData || dataStore.getNeighborhood(node.idx, 360);

    // Header badges
    const verdictClass =
      node.tax === 0 ? 'verdict-badge--authentic' : 'verdict-badge--disinfo';
    drawerBadgesEl.innerHTML = `
      <span class="verdict-badge ${verdictClass}" style="color:${escapeHtml(tax.color)};border-color:${escapeHtml(tax.color)}55;background:${escapeHtml(tax.color)}1a">${escapeHtml(tax.name)}</span>
      <span class="verdict-badge">${escapeHtml(srcMeta.short)}</span>
      <span class="verdict-badge">${escapeHtml(typeMeta.name)}</span>
    `;

    // Media block: Real image (featured WebP OR 16x16 WebP atlas tile!)
    // For hubs/entities/visual clusters without a single image, build a crisp 2x2 real-image mosaic from connected samples!
    let mediaHtml = '';
    const directMedia = renderAtlasMediaMarkup(node);
    if (directMedia) {
      const captionRight =
        node.feat
          ? 'FULL-RES ARCHIVAL FRAME'
          : `ATLAS #${String(node.atlasSheet).padStart(2, '0')} · SLOT ${node.atlasSlot}`;
      mediaHtml = `
        <div class="forensic-media">
          ${directMedia}
          <div class="forensic-media__caption">
            <span>${escapeHtml(node.id)}</span>
            <span>${captionRight}</span>
          </div>
        </div>
      `;
    } else {
      // Collect up to 4 connected sample neighbors that have real images
      const imgNeighbors = [];
      for (let i = 0; i < directNeighbors.length && imgNeighbors.length < 4; i++) {
        const nbNode = dataStore.nodes[directNeighbors[i].neighborIdx];
        if (nbNode && (nbNode.feat || nbNode.atlasSheet >= 0)) {
          imgNeighbors.push(nbNode);
        }
      }
      if (imgNeighbors.length >= 2) {
        mediaHtml = `
          <div class="forensic-media">
            <div class="forensic-mosaic">
              ${imgNeighbors
                .map(
                  (m) =>
                    `<div class="forensic-mosaic__cell">${renderAtlasMediaMarkup(m)}</div>`
                )
                .join('')}
            </div>
            <div class="forensic-media__caption">
              <span>${escapeHtml(typeMeta.name.toUpperCase())}</span>
              <span>${imgNeighbors.length} CONNECTED ARCHIVAL FRAMES</span>
            </div>
          </div>
        `;
      } else if (imgNeighbors.length === 1) {
        mediaHtml = `
          <div class="forensic-media">
            ${renderAtlasMediaMarkup(imgNeighbors[0])}
            <div class="forensic-media__caption">
              <span>REPRESENTATIVE LINKED FRAME</span>
              <span>${escapeHtml(imgNeighbors[0].id)}</span>
            </div>
          </div>
        `;
      } else {
        mediaHtml = `
          <div class="forensic-media forensic-media--mono">
            <span class="forensic-mono-mark">${escapeHtml(srcMeta.name)}</span>
            <span class="forensic-mono-sub">TEXT-ONLY ARCHIVAL SIGNAL · ${escapeHtml(node.id)}</span>
          </div>
        `;
      }
    }

    // Separate visual-reuse matches, connected entities, and general 1-hop neighbors
    const visualMatches = [];
    const linkedEntities = [];
    const allNeighbors = [];
    const seenNb = new Set();

    for (let i = 0; i < directNeighbors.length; i++) {
      const { neighborIdx, edgeType } = directNeighbors[i];
      if (seenNb.has(neighborIdx)) continue;
      seenNb.add(neighborIdx);
      const nbNode = dataStore.nodes[neighborIdx];
      if (!nbNode) continue;
      allNeighbors.push({ node: nbNode, edgeType });
      if (edgeType === 1 && (nbNode.feat || nbNode.atlasSheet >= 0)) {
        visualMatches.push(nbNode);
      }
      if (nbNode.type === 1) {
        linkedEntities.push(nbNode);
      }
    }

    // Sort 1-hop neighbors: Visual Reuse first, then Narrative/Platform hubs, then Entities, then high-degree Samples
    allNeighbors.sort((a, b) => {
      if (a.edgeType === 1 && b.edgeType !== 1) return -1;
      if (b.edgeType === 1 && a.edgeType !== 1) return 1;
      if (a.node.type !== b.node.type) return b.node.type - a.node.type;
      return b.node.deg - a.node.deg;
    });

    const entitiesSectionHtml =
      linkedEntities.length > 0
        ? `
        <div>
          <div class="forensic-section__label">
            <span>CONNECTED ENTITIES</span>
            <span>${linkedEntities.length}</span>
          </div>
          <div class="forensic-entities">
            ${linkedEntities
              .slice(0, 12)
              .map(
                (ent) => `
              <button class="forensic-chip" type="button" data-fly-node="${escapeHtml(ent.id)}">
                ${escapeHtml(ent.label.replace(/^#/, ''))}
              </button>
            `
              )
              .join('')}
          </div>
        </div>
      `
        : '';

    const phashSectionHtml =
      visualMatches.length > 0
        ? `
        <div>
          <div class="forensic-section__label">
            <span>PERCEPTUAL-HASH VISUAL MATCHES (dHash)</span>
            <span>${visualMatches.length} FRAMES</span>
          </div>
          <div class="forensic-phash-grid">
            ${visualMatches
              .slice(0, 6)
              .map((vm) => {
                const vmTax = dataStore.getTaxonomy(vm.tax);
                const vmSrc = dataStore.getSourceMeta(vm.src);
                return `
                  <button class="forensic-phash-card" type="button" data-fly-node="${escapeHtml(vm.id)}">
                    <div class="forensic-phash-card__thumb">${renderAtlasMediaMarkup(vm, 'forensic-img', 'forensic-atlas-sprite')}</div>
                    <div class="forensic-phash-card__info">
                      <span>${escapeHtml(vmSrc.short)}</span>
                      <span class="forensic-phash-card__delta" style="color:${escapeHtml(vmTax.color)}">${escapeHtml(vmTax.name.split(' ')[0])}</span>
                    </div>
                  </button>
                `;
              })
              .join('')}
          </div>
        </div>
      `
        : '';

    const neighborsSectionHtml = `
      <div>
        <div class="forensic-section__label">
          <span>1-HOP NEIGHBORHOOD (${allNeighbors.length} LOADED)</span>
          <span>CLICK TO FLY</span>
        </div>
        <div class="forensic-neighbors">
          ${
            allNeighbors.length === 0
              ? `<div class="wb-search-empty">Increase LOD tier to load additional connected edges for this node.</div>`
              : allNeighbors
                  .slice(0, 40)
                  .map(({ node: nbNode, edgeType }) => {
                    const nbTax = dataStore.getTaxonomy(nbNode.tax);
                    const eMeta = EDGE_TYPE_META[edgeType] || EDGE_TYPE_META[0];
                    const nbSrc = dataStore.getSourceMeta(nbNode.src);
                    return `
                      <button class="forensic-neighbor-btn" type="button" data-fly-node="${escapeHtml(nbNode.id)}">
                        <span class="forensic-neighbor-btn__dot" style="background:${escapeHtml(edgeType === 1 ? '#38bdf8' : nbTax.color)}"></span>
                        <span class="forensic-neighbor-btn__body">
                          <span class="forensic-neighbor-btn__title">${escapeHtml(nbNode.label)}</span>
                          <span class="forensic-neighbor-btn__rel">${escapeHtml(eMeta.name)} · ${escapeHtml(nbSrc.short)} · DEG ${fmtNum(nbNode.deg)}</span>
                        </span>
                        <span class="forensic-neighbor-btn__arrow" aria-hidden="true">→</span>
                      </button>
                    `;
                  })
                  .join('')
          }
        </div>
      </div>
    `;

    drawerBodyEl.innerHTML = `
      ${mediaHtml}

      <div>
        <h3 class="forensic-title">${escapeHtml(node.label)}</h3>
        ${
          node.snippet && node.snippet !== node.label
            ? `<p class="forensic-excerpt" style="margin-top:8px">${escapeHtml(node.snippet)}</p>`
            : ''
        }
      </div>

      <div class="forensic-meta-grid">
        <div class="forensic-meta-cell">
          <span class="forensic-meta-cell__key">ORIGINAL ID</span>
          <span class="forensic-meta-cell__val">${escapeHtml(node.orig || node.id)}</span>
        </div>
        <div class="forensic-meta-cell">
          <span class="forensic-meta-cell__key">GRAPH DEGREE</span>
          <span class="forensic-meta-cell__val">${fmtNum(node.deg)} LINKS</span>
        </div>
        <div class="forensic-meta-cell">
          <span class="forensic-meta-cell__key">1-HOP ACTIVE</span>
          <span class="forensic-meta-cell__val">${fmtNum(nb.hop1Set.size)} NODES</span>
        </div>
        <div class="forensic-meta-cell">
          <span class="forensic-meta-cell__key">2-HOP RIPPLE</span>
          <span class="forensic-meta-cell__val">${fmtNum(nb.hop2Set.size)} NODES</span>
        </div>
      </div>

      ${entitiesSectionHtml}
      ${phashSectionHtml}
      ${neighborsSectionHtml}
    `;

    drawerBodyEl.scrollTop = 0;
    drawerEl.classList.add('is-open');
    drawerEl.setAttribute('aria-hidden', 'false');
  }

  function closeForensicDrawer(clearSelection = true) {
    drawerEl.classList.remove('is-open');
    drawerEl.setAttribute('aria-hidden', 'true');
    if (clearSelection && selectedNodeIdx >= 0) {
      selectedNodeIdx = -1;
      clearHighlightConstellation();
      applyFilterAndFocusToGpu();
    }
  }

  function selectNodeByIdx(idx, shouldFly = true) {
    if (idx < 0 || idx >= dataStore.nodes.length) return;
    selectedNodeIdx = idx;
    rebuildHighlightConstellation(idx);
    applyFilterAndFocusToGpu();
    openForensicDrawer(dataStore.nodes[idx]);
    if (shouldFly) {
      flyToNodeIdx(idx);
    }
  }

  /* ─────────────────────────────────────────────────────────────────────────
     UI HELPERS: TELEMETRY, FILTERS, SEARCH, STORYLINES, LOADER
     ───────────────────────────────────────────────────────────────────────── */

  function setLoadingIndicator(visible, text = 'LOADING GRAPH SHARDS…') {
    loadingPillEl.classList.toggle('is-visible', Boolean(visible));
    if (text) loadingTextEl.textContent = text;
  }

  function updateTelemetry() {
    const totalN = dataStore.nodes.length;
    const totalE = dataStore.edges.length;
    const nodeText =
      visibleNodeCount < totalN
        ? `${fmtNum(visibleNodeCount)} / ${fmtNum(totalN)} NODES`
        : `${fmtNum(totalN)} NODES`;
    const edgeText =
      visibleEdgeCount < totalE && selectedNodeIdx < 0
        ? `${fmtNum(visibleEdgeCount)} / ${fmtNum(totalE)} EDGES`
        : `${fmtNum(totalE)} EDGES`;
    statNodesEl.textContent = nodeText;
    statEdgesEl.textContent = edgeText;
    statLayoutEl.textContent = LAYOUT_LABELS[activeLayout] || activeLayout.toUpperCase();
  }

  function syncFilterButtonsUI() {
    hudEl.querySelectorAll('[data-filter-source]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.filterSource === filters.source);
    });
    hudEl.querySelectorAll('[data-filter-veracity]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.filterVeracity === filters.veracity);
    });
    hudEl.querySelectorAll('[data-filter-type]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.filterType === filters.nodeType);
    });
    hudEl.querySelectorAll('[data-filter-tax]').forEach((btn) => {
      const tid = Number(btn.dataset.filterTax);
      btn.classList.toggle('is-active', filters.taxonomy === tid);
    });

    if (filters.taxonomy !== null && filters.taxonomy !== undefined) {
      const t = dataStore.getTaxonomy(filters.taxonomy);
      taxLabelEl.textContent = `${t.name.toUpperCase()} ×`;
      taxLabelEl.style.cursor = 'pointer';
    } else {
      taxLabelEl.textContent = 'ALL 7 TAXONOMIES';
      taxLabelEl.style.cursor = 'default';
    }
  }

  function syncLodButtonsUI() {
    hudEl.querySelectorAll('[data-lod-tier]').forEach((btn) => {
      btn.classList.toggle('is-active', Number(btn.dataset.lodTier) === currentLodTier);
    });
  }

  function renderStorylinesUI() {
    if (storylinesRendered) return;
    const stories = dataStore.exhibits?.storylines || [];
    if (stories.length === 0) return;

    storyPillsEl.innerHTML = stories
      .map(
        (st, idx) => `
      <button class="wb-story-pill" type="button" data-story-id="${escapeHtml(st.id)}">
        <span style="color:var(--accent-gold)">0${idx + 1}</span>
        <span>${escapeHtml(st.title)}</span>
      </button>
    `
      )
      .join('');
    storylinesRendered = true;
  }

  async function startStoryline(storyId, stepIdx = 0) {
    const stories = dataStore.exhibits?.storylines || [];
    const story = stories.find((s) => s.id === storyId);
    if (!story || !story.steps || story.steps.length === 0) return;

    activeStoryline = story;
    activeStoryStepIdx =
      ((stepIdx % story.steps.length) + story.steps.length) % story.steps.length;
    const step = story.steps[activeStoryStepIdx];

    storyPillsEl.querySelectorAll('[data-story-id]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.storyId === story.id);
    });

    storyStepEl.textContent = `${step.kicker || 'STEP'} · (${activeStoryStepIdx + 1}/${story.steps.length})`;
    storyHeadingEl.textContent = step.heading || story.title;
    storyBodyEl.textContent = step.body || '';
    storyBannerEl.classList.add('is-open');

    if (step.focusNodeId) {
      await focusNode(step.focusNodeId);
    }
  }

  function stopStoryline() {
    activeStoryline = null;
    activeStoryStepIdx = 0;
    storyBannerEl.classList.remove('is-open');
    storyPillsEl.querySelectorAll('[data-story-id]').forEach((btn) => {
      btn.classList.remove('is-active');
    });
  }

  function renderSearchDropdown(query) {
    const q = (query || '').trim();
    searchClearBtn.classList.toggle('is-visible', q.length > 0);

    if (!q && document.activeElement !== searchInput) {
      searchResultsEl.classList.remove('is-open');
      return;
    }

    const matches = dataStore.search(q, null, 24);
    currentSearchMatches = matches;
    searchHighlightIdx = -1;

    if (matches.length === 0) {
      searchResultsEl.innerHTML = `<div class="wb-search-empty">No loaded nodes match "${escapeHtml(q)}". Try switching LOD to Full Atlas.</div>`;
      searchResultsEl.classList.add('is-open');
      return;
    }

    searchResultsEl.innerHTML = matches
      .map((n, idx) => {
        const tax = dataStore.getTaxonomy(n.tax);
        const srcMeta = dataStore.getSourceMeta(n.src);
        const typeMeta = dataStore.getNodeTypeMeta(n.type);
        return `
          <button
            class="wb-search-item"
            type="button"
            role="option"
            data-search-idx="${idx}"
            data-node-id="${escapeHtml(n.id)}"
          >
            <span class="wb-search-item__dot" style="background:${escapeHtml(tax.color)}"></span>
            <span class="wb-search-item__body">
              <span class="wb-search-item__title">${escapeHtml(n.label)}</span>
              <span class="wb-search-item__meta">${escapeHtml(typeMeta.name)} · ${escapeHtml(srcMeta.short)} · DEG ${fmtNum(n.deg)}</span>
            </span>
          </button>
        `;
      })
      .join('');
    searchResultsEl.classList.add('is-open');
  }

  function hideSearchDropdown() {
    searchResultsEl.classList.remove('is-open');
    searchHighlightIdx = -1;
  }

  /* ─────────────────────────────────────────────────────────────────────────
     HOVER TOOLTIP
     ───────────────────────────────────────────────────────────────────────── */

  function updateHoverTooltip(idx, clientX, clientY) {
    if (idx < 0 || idx >= dataStore.nodes.length || isPointerDragging) {
      tooltipEl.classList.remove('is-visible');
      return;
    }
    const n = dataStore.nodes[idx];
    const tax = dataStore.getTaxonomy(n.tax);
    const srcMeta = dataStore.getSourceMeta(n.src);
    const typeMeta = dataStore.getNodeTypeMeta(n.type);

    tipTitleEl.textContent = n.label;
    tipMetaEl.textContent = `${typeMeta.name} · ${srcMeta.short} · ${tax.name} · ${fmtNum(n.deg)} LINKS`;

    const tx = Math.min(window.innerWidth - 296, Math.max(12, clientX + 16));
    const ty = Math.min(window.innerHeight - 84, Math.max(12, clientY - 14));
    tooltipEl.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
    tooltipEl.classList.add('is-visible');
  }

  /* ─────────────────────────────────────────────────────────────────────────
     EVENT WIRING (CANVAS ORBIT/PAN/ZOOM/PICK + HUD + KEYBOARD)
     ───────────────────────────────────────────────────────────────────────── */

  let lastHoverCheck = 0;

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointers.size === 1) {
      isPointerDragging = true;
      dragMoved = false;
      isPanning = e.button === 2 || e.shiftKey;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
      canvas.classList.add('is-dragging');
      camState.isFlying = false;
      userInteractedRecently = performance.now();
      tooltipEl.classList.remove('is-visible');
    } else if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (activePointers.has(e.pointerId)) {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (lastPinchDist > 0) {
        const ratio = lastPinchDist / Math.max(10, dist);
        camState.goalRadius = Math.max(8, Math.min(280, camState.goalRadius * ratio));
      }
      lastPinchDist = dist;
      dragMoved = true;
      return;
    }

    if (isPointerDragging) {
      const dx = e.clientX - lastPointerX;
      const dy = e.clientY - lastPointerY;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;

      if (Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY) > 5) {
        dragMoved = true;
      }

      if (isPanning || e.shiftKey) {
        const panScale = camState.radius * 0.00145;
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
        camState.goalTarget.addScaledVector(right, -dx * panScale);
        camState.goalTarget.addScaledVector(up, dy * panScale);
      } else {
        camState.goalTheta -= dx * 0.0058;
        camState.goalPhi = Math.max(0.14, Math.min(Math.PI - 0.14, camState.goalPhi - dy * 0.0052));
      }
      userInteractedRecently = performance.now();
      return;
    }

    // Throttled screen-space hover picking (~32ms)
    const now = performance.now();
    if (now - lastHoverCheck > 32) {
      lastHoverCheck = now;
      const hitIdx = pickNodeAtScreen(e.clientX, e.clientY, 16);
      if (hitIdx !== hoveredNodeIdx) {
        hoveredNodeIdx = hitIdx;
        canvas.style.cursor = hitIdx >= 0 ? 'pointer' : 'grab';
        if (selectedNodeIdx < 0) {
          applyFilterAndFocusToGpu();
        }
      }
      updateHoverTooltip(hitIdx, e.clientX, e.clientY);
    }
  });

  function onPointerUpOrCancel(e) {
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) lastPinchDist = 0;

    if (isPointerDragging && activePointers.size === 0) {
      isPointerDragging = false;
      isPanning = false;
      canvas.classList.remove('is-dragging');

      if (!dragMoved && e.type === 'pointerup') {
        const hitIdx = pickNodeAtScreen(e.clientX, e.clientY, 20);
        if (hitIdx >= 0) {
          selectNodeByIdx(hitIdx, true);
        } else if (selectedNodeIdx >= 0) {
          closeForensicDrawer(true);
        }
      }
    }
  }

  canvas.addEventListener('pointerup', onPointerUpOrCancel);
  canvas.addEventListener('pointercancel', onPointerUpOrCancel);
  canvas.addEventListener('pointerleave', () => {
    hoveredNodeIdx = -1;
    tooltipEl.classList.remove('is-visible');
  });

  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      camState.isFlying = false;
      const factor = Math.exp(e.deltaY * 0.0011);
      camState.goalRadius = Math.max(8, Math.min(280, camState.goalRadius * factor));
      userInteractedRecently = performance.now();
    },
    { passive: false }
  );

  // Search events
  searchInput.addEventListener('input', () => {
    renderSearchDropdown(searchInput.value);
  });

  searchInput.addEventListener('focus', () => {
    renderSearchDropdown(searchInput.value);
  });

  searchClearBtn.addEventListener('click', () => {
    searchInput.value = '';
    hideSearchDropdown();
    searchClearBtn.classList.remove('is-visible');
    searchInput.focus();
  });

  searchInput.addEventListener('keydown', (e) => {
    if (!searchResultsEl.classList.contains('is-open')) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      searchHighlightIdx = Math.min(currentSearchMatches.length - 1, searchHighlightIdx + 1);
      syncSearchHighlight();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      searchHighlightIdx = Math.max(0, searchHighlightIdx - 1);
      syncSearchHighlight();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target =
        currentSearchMatches[searchHighlightIdx >= 0 ? searchHighlightIdx : 0];
      if (target) {
        hideSearchDropdown();
        focusNode(target.id);
      }
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      hideSearchDropdown();
      searchInput.blur();
    }
  });

  function syncSearchHighlight() {
    const items = searchResultsEl.querySelectorAll('.wb-search-item');
    items.forEach((el, i) => {
      el.classList.toggle('is-selected', i === searchHighlightIdx);
      if (i === searchHighlightIdx) {
        el.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  searchResultsEl.addEventListener('click', (e) => {
    const item = e.target.closest('.wb-search-item');
    if (!item) return;
    const nodeId = item.dataset.nodeId;
    hideSearchDropdown();
    if (nodeId) focusNode(nodeId);
  });

  overlayEl.addEventListener('click', (e) => {
    if (!e.target.closest('.wb-search-panel')) {
      hideSearchDropdown();
    }
  });

  // Filter buttons delegation
  hudEl.addEventListener('click', (e) => {
    const srcBtn = e.target.closest('[data-filter-source]');
    if (srcBtn) {
      setFilter({ source: srcBtn.dataset.filterSource });
      return;
    }

    const verBtn = e.target.closest('[data-filter-veracity]');
    if (verBtn) {
      setFilter({ veracity: verBtn.dataset.filterVeracity });
      return;
    }

    const typeBtn = e.target.closest('[data-filter-type]');
    if (typeBtn) {
      setFilter({ nodeType: typeBtn.dataset.filterType });
      return;
    }

    const taxBtn = e.target.closest('[data-filter-tax]');
    if (taxBtn) {
      const tid = Number(taxBtn.dataset.filterTax);
      setFilter({ taxonomy: filters.taxonomy === tid ? null : tid });
      return;
    }

    if (e.target === taxLabelEl && filters.taxonomy !== null) {
      setFilter({ taxonomy: null });
      return;
    }

    const layoutBtn = e.target.closest('[data-layout-mode]');
    if (layoutBtn) {
      setLayoutMode(layoutBtn.dataset.layoutMode);
      return;
    }

    const lodBtn = e.target.closest('[data-lod-tier]');
    if (lodBtn) {
      setLodTier(Number(lodBtn.dataset.lodTier));
      return;
    }

    const storyBtn = e.target.closest('[data-story-id]');
    if (storyBtn) {
      const sid = storyBtn.dataset.storyId;
      if (activeStoryline && activeStoryline.id === sid) {
        stopStoryline();
      } else {
        startStoryline(sid, 0);
      }
      return;
    }

    if (e.target.closest('[data-story-prev]') && activeStoryline) {
      startStoryline(activeStoryline.id, activeStoryStepIdx - 1);
      return;
    }
    if (e.target.closest('[data-story-next]') && activeStoryline) {
      startStoryline(activeStoryline.id, activeStoryStepIdx + 1);
      return;
    }
    if (e.target.closest('[data-story-close]')) {
      stopStoryline();
    }
  });

  colorModeBtn.addEventListener('click', () => {
    colorMode = colorMode === 'taxonomy' ? 'platform' : 'taxonomy';
    colorModeBtn.textContent =
      colorMode === 'taxonomy' ? 'COLOR: TAXONOMY' : 'COLOR: PLATFORM';
    rebuildColorsAttribute();
  });

  resetBtn.addEventListener('click', () => {
    closeForensicDrawer(true);
    stopStoryline();
    setFilter({ source: 'all', veracity: 'all', nodeType: 'all', taxonomy: null });
    resetCamera(false);
  });

  closeBtn.addEventListener('click', () => {
    close();
  });

  drawerCloseBtn.addEventListener('click', () => {
    closeForensicDrawer(true);
  });

  drawerRefocusBtn.addEventListener('click', () => {
    if (selectedNodeIdx >= 0) {
      flyToNodeIdx(selectedNodeIdx);
    }
  });

  drawerBodyEl.addEventListener('click', (e) => {
    const flyBtn = e.target.closest('[data-fly-node]');
    if (!flyBtn) return;
    const nodeId = flyBtn.dataset.flyNode;
    if (nodeId) focusNode(nodeId);
  });

  // Global keyboard shortcuts while workbench is open
  function onKeyDown(e) {
    if (!openState) return;
    if (e.key === 'Escape') {
      if (searchResultsEl.classList.contains('is-open')) {
        hideSearchDropdown();
      } else {
        close();
      }
      return;
    }
    if (
      e.key === '/' &&
      document.activeElement !== searchInput &&
      !e.metaKey &&
      !e.ctrlKey
    ) {
      e.preventDefault();
      searchInput.focus();
      searchInput.select();
    }
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('resize', () => {
    if (openState) resize();
  });

  /* ─────────────────────────────────────────────────────────────────────────
     60 FPS RENDER LOOP (RUNS ONLY WHILE OPEN)
     ───────────────────────────────────────────────────────────────────────── */

  function tick(now) {
    if (!openState) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(tick);

    const dt = lastFrameTime ? Math.min(0.05, (now - lastFrameTime) / 1000) : 0.016;
    lastFrameTime = now;

    // 1. GPU Layout Morph interpolation (1.2s smooth cubic)
    if (morphProgress < 1.0) {
      morphElapsed += dt;
      morphProgress = Math.min(1.0, morphElapsed / morphDuration);
      const eased = easeInOutCubic(morphProgress);
      if (pointsMat) pointsMat.uniforms.uMorph.value = eased;
      if (ambientEdgesMat) ambientEdgesMat.uniforms.uMorph.value = eased;
      if (highlightEdgesMat) highlightEdgesMat.uniforms.uMorph.value = eased;
    }

    // 2. Shader time pulse
    if (pointsMat) {
      pointsMat.uniforms.uTime.value = now * 0.001;
    }

    // 3. Camera fly-to or damped orbit
    if (camState.isFlying) {
      camState.flyElapsed += dt;
      const u = Math.min(1.0, camState.flyElapsed / camState.flyDuration);
      const k = easeOutCubic(u);
      camState.target.lerpVectors(camState.flyStartTarget, camState.flyEndTarget, k);
      camState.radius =
        camState.flyStartRadius + (camState.flyEndRadius - camState.flyStartRadius) * k;
      camState.theta =
        camState.flyStartTheta + (camState.flyEndTheta - camState.flyStartTheta) * k;
      camState.phi =
        camState.flyStartPhi + (camState.flyEndPhi - camState.flyStartPhi) * k;
      if (u >= 1.0) {
        camState.isFlying = false;
      }
    } else {
      // Gentle living-observatory drift when idle and no node is focused
      if (
        !isPointerDragging &&
        selectedNodeIdx < 0 &&
        now - userInteractedRecently > 2800
      ) {
        camState.goalTheta += dt * 0.055;
      }
      const damp = 1 - Math.exp(-8.5 * dt);
      camState.theta += (camState.goalTheta - camState.theta) * damp;
      camState.phi += (camState.goalPhi - camState.phi) * damp;
      camState.radius += (camState.goalRadius - camState.radius) * damp;
      camState.target.lerp(camState.goalTarget, damp);
    }

    syncCameraTransform();
    renderer.render(scene, camera);
  }

  /* ─────────────────────────────────────────────────────────────────────────
     PUBLIC API
     ───────────────────────────────────────────────────────────────────────── */

  async function setLodTier(tier) {
    const tiers = getLodTiers();
    const clamped = Math.max(0, Math.min(tiers.length - 1, tier | 0));
    const maxShard =
      typeof tiers[clamped]?.maxShard === 'number'
        ? tiers[clamped].maxShard
        : [0, 2, 4, 7][clamped] ?? 7;

    currentLodTier = clamped;
    syncLodButtonsUI();

    const needsLoad = dataStore.loadedMaxShard < maxShard;
    if (needsLoad) {
      setLoadingIndicator(true, `LOADING ${tiers[clamped]?.name || 'SHARDS'}…`);
    }

    try {
      await dataStore.loadUpToShard(maxShard, (prog) => {
        setLoadingIndicator(
          true,
          `SHARD ${prog.shard + 1}/${dataStore.totalShards} · ${fmtNum(prog.nodeCount)} NODES`
        );
      });

      if (
        dataStore.nodes.length !== lastBuiltNodeCount ||
        dataStore.edges.length !== lastBuiltEdgeCount
      ) {
        buildGraphBuffers();
      }
      if (typeof onLodLoaded === 'function') {
        onLodLoaded({
          tier: currentLodTier,
          nodeCount: dataStore.nodes.length,
          edgeCount: dataStore.edges.length,
        });
      }
    } finally {
      setLoadingIndicator(false);
    }

    return {
      tier: currentLodTier,
      nodeCount: dataStore.nodes.length,
      edgeCount: dataStore.edges.length,
    };
  }

  function setFilter(nextFilter = {}) {
    if (!nextFilter) return;
    if (nextFilter.reset) {
      filters.source = 'all';
      filters.veracity = 'all';
      filters.nodeType = 'all';
      filters.taxonomy = null;
    }

    const srcVal = nextFilter.source ?? nextFilter.platform;
    if (srcVal !== undefined) {
      const low = String(srcVal).toLowerCase();
      filters.source =
        low === 'all' || low === ''
          ? 'all'
          : SOURCE_KEY_TO_CODE[low] !== undefined
            ? low
            : 'all';
    }

    if (nextFilter.veracity !== undefined) {
      const low = String(nextFilter.veracity).toLowerCase();
      filters.veracity =
        low === 'disinfo' || low === 'authentic' ? low : 'all';
    }

    const ntVal = nextFilter.nodeType ?? nextFilter.type;
    if (ntVal !== undefined) {
      const low = String(ntVal).toLowerCase();
      filters.nodeType =
        ['all', 'samples', 'entities', 'visual', 'hubs'].includes(low)
          ? low
          : 'all';
    }

    if (nextFilter.taxonomy !== undefined) {
      if (nextFilter.taxonomy === null || nextFilter.taxonomy === 'all' || nextFilter.taxonomy === '') {
        filters.taxonomy = null;
      } else {
        const tid = Number(nextFilter.taxonomy);
        filters.taxonomy = Number.isNaN(tid) ? null : tid;
      }
    }

    syncFilterButtonsUI();
    applyFilterAndFocusToGpu();
  }

  async function focusNode(nodeId) {
    if (!nodeId) return null;

    let node = dataStore.nodeById.get(nodeId);
    if (!node && dataStore.loadedMaxShard < dataStore.totalShards - 1) {
      // Automatically expand to Full Atlas so focusing ANY archival record always works
      await setLodTier(getLodTiers().length - 1);
      node = dataStore.nodeById.get(nodeId);
    }

    if (!node) return null;

    // Ensure node buffers exist if called right on open
    if (dataStore.nodes.length !== lastBuiltNodeCount) {
      buildGraphBuffers();
    }

    // If current filter hides this node, clear conflicting filters softly so user sees it clearly
    if (!dataStore.matchesFilters(node, filters)) {
      setFilter({ reset: true });
    }

    selectNodeByIdx(node.idx, true);
    return node;
  }

  async function searchAndFocus(query) {
    const q = String(query || '').trim();
    searchInput.value = q;
    if (!q) {
      searchInput.focus();
      renderSearchDropdown('');
      return null;
    }

    let matches = dataStore.search(q, null, 24);
    if (matches.length === 0 && dataStore.loadedMaxShard < dataStore.totalShards - 1) {
      await setLodTier(getLodTiers().length - 1);
      matches = dataStore.search(q, null, 24);
    }

    renderSearchDropdown(q);
    if (matches.length > 0) {
      hideSearchDropdown();
      await focusNode(matches[0].id);
      return matches[0];
    }
    return null;
  }

  function setTheme(theme) {
    currentTheme = theme === 'light' ? 'light' : 'dark';
    const isLight = currentTheme === 'light';

    renderer.setClearColor(isLight ? 0xf6f3ee : 0x050508, 1);
    ringMat.color.setHex(isLight ? 0x16141a : 0xf2f1ed);
    ringMat.opacity = isLight ? 0.08 : 0.06;

    if (pointsMat) {
      pointsMat.uniforms.uLightMode.value = isLight ? 1.0 : 0.0;
      pointsMat.blending = isLight ? THREE.NormalBlending : THREE.AdditiveBlending;
      pointsMat.needsUpdate = true;
      rebuildColorsAttribute();
    }

    if (ambientEdgesMat) {
      ambientEdgesMat.uniforms.uColor.value.setHex(isLight ? 0x26232e : 0x9aa4c2);
      ambientEdgesMat.uniforms.uOpacity.value =
        selectedNodeIdx >= 0
          ? isLight
            ? 0.032
            : 0.022
          : isLight
            ? 0.11
            : 0.085;
      ambientEdgesMat.blending = isLight ? THREE.NormalBlending : THREE.AdditiveBlending;
      ambientEdgesMat.needsUpdate = true;
    }

    if (selectedNodeIdx >= 0) {
      rebuildHighlightConstellation(selectedNodeIdx);
    }
  }

  let hideTimer = 0;

  async function open(options = {}) {
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = 0;
    }

    const wasOpen = openState;
    openState = true;

    overlayEl.hidden = false;
    overlayEl.removeAttribute('hidden');
    overlayEl.setAttribute('aria-hidden', 'false');
    document.body.classList.add('workbench-open');

    // Trigger transition on next frame
    requestAnimationFrame(() => {
      overlayEl.classList.add('is-open');
    });

    resize();
    renderStorylinesUI();

    if (!wasOpen) {
      lastFrameTime = 0;
      rafId = requestAnimationFrame(tick);
    }

    // Determine target LOD tier (default to tier 2 "Deep Matrix" for rich immediate edges, or honor requested/existing tier)
    const targetTier =
      typeof options.lodTier === 'number'
        ? options.lodTier
        : currentLodTier >= 0
          ? currentLodTier
          : 2;

    if (currentLodTier < targetTier || lastBuiltNodeCount === 0) {
      await setLodTier(targetTier);
    } else if (dataStore.nodes.length !== lastBuiltNodeCount) {
      buildGraphBuffers();
    }

    if (options.layout && LAYOUT_MODES.includes(options.layout)) {
      setLayoutMode(options.layout);
    }

    if (options.filter) {
      setFilter({ reset: true, ...options.filter });
    } else if (!wasOpen && !options.keepFilter) {
      syncFilterButtonsUI();
    }

    if (options.storylineId) {
      await startStoryline(options.storylineId, options.stepIdx || 0);
    } else if (options.focusNodeId) {
      await focusNode(options.focusNodeId);
    } else if (options.searchQuery) {
      await searchAndFocus(options.searchQuery);
    } else if (options.focusSearch) {
      setTimeout(() => searchInput.focus(), 140);
    } else if (!wasOpen) {
      resetCamera(true);
    }
  }

  function close() {
    if (!openState) return;
    openState = false;

    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }

    hideSearchDropdown();
    tooltipEl.classList.remove('is-visible');
    overlayEl.classList.remove('is-open');
    overlayEl.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('workbench-open');

    hideTimer = setTimeout(() => {
      if (!openState) {
        overlayEl.hidden = true;
      }
      hideTimer = 0;
    }, 440);

    if (typeof onClose === 'function') {
      onClose();
    }
  }

  function isOpen() {
    return openState;
  }

  // Initialize camera coordinates
  syncCameraTransform();

  return {
    open,
    close,
    isOpen,
    setLodTier,
    focusNode,
    searchAndFocus,
    setFilter,
    setTheme,
  };
}
