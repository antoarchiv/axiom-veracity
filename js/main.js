/**
 * AXIOM — Main orchestrator
 *
 * Boots the theme engine and data store, fills the corpus telemetry, mounts
 * Acts I–V, the dock, the storylines HUD and the 3D Knowledge Graph Workbench,
 * and wires every cross-act interaction (trace → open workbench → load shard →
 * fly to node → open forensic drawer).
 *
 * Every feature module is imported dynamically, so a missing or broken module
 * degrades that one exhibit instead of the whole page.
 */

const ACT_IDS = ['act-hero', 'act-sphere', 'act-ribbon', 'act-ring', 'act-anatomy'];

const SECTION_ALIASES = {
  hero: 'act-hero',
  nexus: 'act-hero',
  top: 'act-hero',
  sphere: 'act-sphere',
  orbit: 'act-sphere',
  ribbon: 'act-ribbon',
  grid: 'act-ribbon',
  ring: 'act-ring',
  forensics: 'act-ring',
  prints: 'act-ring',
  anatomy: 'act-anatomy',
  narratives: 'act-anatomy',
  harp: 'act-anatomy',
  footer: 'site-footer',
};

const CURSOR_MODES = {
  'DRAG · ORBIT': 'orbit',
  'STIR FLUID': 'orbit',
  INSPECT: 'inspect',
  COMPARE: 'compare',
  EXPLORE: 'explore',
};

const SOURCE_KEYS = ['reddit', 'twitter', 'fakenewsnet'];

const prefersReducedMotion = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

const finePointer = () =>
  window.matchMedia?.('(hover: hover) and (pointer: fine)').matches ?? false;

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const fmt = (n) => (typeof n === 'number' && Number.isFinite(n) ? n.toLocaleString('en-US') : '—');
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/* ═══════════════════════════════════════════════════════════════════════════
   App state
   ═══════════════════════════════════════════════════════════════════════════ */

const app = {
  theme: null,          // theme engine API
  store: null,          // data store
  manifest: null,
  exhibits: null,
  scenes: {},           // act id → controller ({ setActive, setTheme, resize, destroy, updateScroll? })
  anatomy: null,        // Act V controller (setTheme, destroy)
  dock: null,
  storylines: null,
  workbench: null,      // graph-workbench.js controller (lazily created)
  workbenchModule: null,
  workbenchOpen: false,
  visibleActs: new Set(),
  activeSection: 'act-hero',
  currentTier: 0,
  lodChosen: false,
  modules: {},
};

window.AXIOM = app; // handy for debugging from the console

/* ═══════════════════════════════════════════════════════════════════════════
   Utilities
   ═══════════════════════════════════════════════════════════════════════════ */

async function safeImport(path) {
  try {
    return await import(path);
  } catch (err) {
    console.warn(`[AXIOM] Optional module ${path} unavailable:`, err);
    return null;
  }
}

function safeInit(label, fn) {
  try {
    return fn();
  } catch (err) {
    console.error(`[AXIOM] ${label} failed to initialise:`, err);
    return null;
  }
}

function pickExport(mod, names) {
  if (!mod) return null;
  for (const n of names) {
    if (typeof mod[n] === 'function') return mod[n];
  }
  return typeof mod.default === 'function' ? mod.default : null;
}

function resolveSectionId(raw) {
  if (!raw) return null;
  const s = String(raw).replace(/^#/, '').trim().toLowerCase();
  if (document.getElementById(s)) return s;
  if (SECTION_ALIASES[s]) return SECTION_ALIASES[s];
  const prefixed = `act-${s}`;
  return document.getElementById(prefixed) ? prefixed : null;
}

const shortSectionId = (id) => (id || '').replace(/^act-/, '');

function showBootError(message) {
  let el = $('.axiom-boot-error');
  if (!el) {
    el = document.createElement('div');
    el.className = 'axiom-boot-error';
    el.setAttribute('role', 'alert');
    document.body.appendChild(el);
  }
  el.textContent = message;
}

/* ═══════════════════════════════════════════════════════════════════════════
   Corpus telemetry
   ═══════════════════════════════════════════════════════════════════════════ */

function computeMetrics(manifest) {
  const c = manifest?.corpus || {};
  const total = c.totalSamples || 0;
  const disinfoShare = total ? (c.disinfoCount || 0) / total : 0;
  return {
    ...c,
    disinfoRate: `${(disinfoShare * 100).toFixed(1)}%`,
    authenticRate: total ? `${(((c.authenticCount || 0) / total) * 100).toFixed(1)}%` : '—',
    version: manifest?.version || '1.0',
    _disinfoShare: disinfoShare,
  };
}

function populateMetrics(manifest) {
  const m = computeMetrics(manifest);

  $$('[data-metric]').forEach((el) => {
    const key = el.dataset.metric;
    if (!(key in m)) return;
    const v = m[key];
    const text = typeof v === 'number' ? fmt(v) : String(v);
    if (el.hasAttribute('data-count-up') && typeof v === 'number') {
      el.dataset.target = String(v);
      el.textContent = prefersReducedMotion() ? text : '0';
    } else {
      el.textContent = text;
    }
  });

  // Telemetry ring: arc length = disinformation share of the corpus.
  const arc = $('#hero-ring-arc');
  if (arc) {
    const len = 120;
    const on = Math.max(2, m._disinfoShare * len);
    arc.style.strokeDasharray = `${on.toFixed(1)} ${(len - on).toFixed(1)}`;
  }
  const badge = $('#hero-counter-badge');
  if (badge) badge.textContent = `${Math.round(m._disinfoShare * 100)}%`;
  const label = $('#hero-counter-label');
  if (label) label.textContent = `RECORDS · ${m.disinfoRate} DISINFO`;

  // Hero taxonomy chips: real colours and counts from the manifest.
  const tax = manifest?.taxonomy || [];
  $$('.hero-tags [data-taxonomy]').forEach((chip) => {
    const t = tax.find((x) => String(x.id) === chip.dataset.taxonomy);
    if (!t) {
      if (chip.dataset.taxonomy === 'all') chip.title = `${fmt(m.totalSamples)} records across ${tax.length} classes`;
      return;
    }
    chip.style.setProperty('--tag', t.color);
    chip.title = `${t.name} · ${fmt(t.count)} records (${t.share}%)`;
  });

  // Act III legend.
  const legend = $('#ribbon-legend');
  if (legend && tax.length) {
    legend.innerHTML = tax
      .map(
        (t) =>
          `<li class="ribbon-legend__item"><span class="ribbon-legend__dot" style="background:${t.color}"></span>${escapeHtml(
            t.name,
          )} · ${fmt(t.count)}</li>`,
      )
      .join('');
  }

  // Act II readout denominator.
  const sphereCount = app.exhibits?.orbitalSphere?.length;
  const sphereCounter = $('#sphere-counter');
  if (sphereCounter && sphereCount) sphereCounter.textContent = `01 / ${String(sphereCount).padStart(2, '0')}`;
}

function runCountUps() {
  const els = $$('[data-count-up][data-target]');
  if (!els.length || prefersReducedMotion()) return;
  const start = performance.now();
  const dur = 1600;
  const step = (now) => {
    const t = clamp((now - start) / dur, 0, 1);
    const e = 1 - Math.pow(1 - t, 4);
    els.forEach((el) => {
      el.textContent = fmt(Math.round(Number(el.dataset.target) * e));
    });
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
}

/* ═══════════════════════════════════════════════════════════════════════════
   Navigation: smooth jumps, active section, nav pill indicator
   ═══════════════════════════════════════════════════════════════════════════ */

function jumpToSection(raw, { updateHash = true } = {}) {
  const id = resolveSectionId(raw);
  if (!id) return false;
  if (app.workbenchOpen) closeWorkbench();
  const el = document.getElementById(id);
  if (!el) return false;
  el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  setActiveSection(id);
  if (updateHash) setHash(id === 'act-hero' ? '' : `act=${shortSectionId(id)}`);
  return true;
}

function setActiveSection(id) {
  if (!ACT_IDS.includes(id)) return;
  if (app.activeSection === id && $('.top-nav__link.is-active')?.dataset.navTarget === id) return;
  app.activeSection = id;
  $$('.top-nav__link').forEach((a) => {
    const on = a.dataset.navTarget === id;
    a.classList.toggle('is-active', on);
    if (on) a.setAttribute('aria-current', 'true');
    else a.removeAttribute('aria-current');
  });
  moveNavIndicator();
  app.dock?.setActiveSection?.(shortSectionId(id));
}

function moveNavIndicator() {
  const indicator = $('.top-nav__indicator');
  const link = $('.top-nav__link.is-active');
  if (!indicator || !link || !link.offsetWidth) return;
  indicator.style.width = `${link.offsetWidth}px`;
  indicator.style.transform = `translateX(${link.offsetLeft - 4}px)`;
  indicator.classList.add('is-ready');
}

function bindNavigation() {
  // Delegated at document level so module-level handlers (Act I binds its own
  // CTA and scroll cue and calls preventDefault) run first and win.
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented) return;
    const launch = e.target.closest('#nav-launch-graph, #hero-launch-graph, #footer-launch-graph, [data-open-graph]');
    if (launch) {
      e.preventDefault();
      openWorkbench();
      return;
    }
    const link = e.target.closest('[data-nav-target]');
    if (!link) return;
    e.preventDefault();
    jumpToSection(link.dataset.navTarget);
  });

  window.addEventListener('resize', moveNavIndicator, { passive: true });
  document.fonts?.ready?.then(moveNavIndicator);
}

/* ═══════════════════════════════════════════════════════════════════════════
   Scroll: Act III progress, active section, nav state
   ═══════════════════════════════════════════════════════════════════════════ */

let scrollTicking = false;

function onScrollFrame() {
  scrollTicking = false;
  const vh = window.innerHeight;

  // Act III: normalized 0..1 progress through the sticky track.
  const track = $('#ribbon-track');
  if (track) {
    const r = track.getBoundingClientRect();
    const span = Math.max(1, r.height - vh);
    const p = clamp(-r.top / span, 0, 1);
    app.scenes['act-ribbon']?.updateScroll?.(p);
    const readout = $('#ribbon-progress');
    if (readout) readout.textContent = `${String(Math.round(p * 100)).padStart(3, '0')}%`;
  }

  // Active section: the act that covers the upper-middle of the viewport.
  const probe = vh * 0.42;
  for (const id of ACT_IDS) {
    const el = document.getElementById(id);
    if (!el) continue;
    const r = el.getBoundingClientRect();
    if (r.top <= probe && r.bottom > probe) {
      setActiveSection(id);
      break;
    }
  }

  $('#top-nav')?.classList.toggle('is-scrolled', window.scrollY > 24);
}

function requestScrollFrame() {
  if (scrollTicking) return;
  scrollTicking = true;
  requestAnimationFrame(onScrollFrame);
}

function bindScroll() {
  window.addEventListener('scroll', requestScrollFrame, { passive: true });
  window.addEventListener('resize', requestScrollFrame, { passive: true });
  requestScrollFrame();
}

/* ═══════════════════════════════════════════════════════════════════════════
   Visibility: only visible WebGL scenes render
   ═══════════════════════════════════════════════════════════════════════════ */

function syncSceneActivity() {
  for (const id of ACT_IDS) {
    const scene = app.scenes[id];
    if (!scene?.setActive) continue;
    scene.setActive(!app.workbenchOpen && !document.hidden && app.visibleActs.has(id));
  }
}

function bindVisibility() {
  if (!('IntersectionObserver' in window)) {
    ACT_IDS.forEach((id) => app.visibleActs.add(id));
    syncSceneActivity();
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const id = entry.target.id;
        if (entry.isIntersecting) app.visibleActs.add(id);
        else app.visibleActs.delete(id);
      }
      syncSceneActivity();
    },
    { rootMargin: '80px 0px 80px 0px', threshold: 0 },
  );
  ACT_IDS.forEach((id) => {
    const el = document.getElementById(id);
    if (el) io.observe(el);
  });
  document.addEventListener('visibilitychange', syncSceneActivity);
}

/* ═══════════════════════════════════════════════════════════════════════════
   Contextual cursor
   ═══════════════════════════════════════════════════════════════════════════ */

function initCursor() {
  const cursor = $('.axiom-cursor');
  if (!cursor || !finePointer()) return;
  const labelEl = $('.axiom-cursor__label', cursor);
  document.documentElement.classList.add('has-axiom-cursor');

  let tx = -100;
  let ty = -100;
  let x = tx;
  let y = ty;
  let pressed = false;
  let hoverInteractive = false;
  let currentLabel = '';
  let raf = 0;
  const reduced = prefersReducedMotion();

  const render = () => {
    raf = 0;
    const k = reduced ? 1 : 0.24;
    x += (tx - x) * k;
    y += (ty - y) * k;
    const scale = (pressed ? 0.92 : 1) * (hoverInteractive && !currentLabel ? 2.2 : 1);
    cursor.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) translate(-50%, -50%) scale(${scale})`;
    cursor.style.setProperty('--cx', `${x.toFixed(1)}px`);
    cursor.style.setProperty('--cy', `${y.toFixed(1)}px`);
    if (Math.abs(tx - x) > 0.1 || Math.abs(ty - y) > 0.1) raf = requestAnimationFrame(render);
  };
  const kick = () => {
    if (!raf) raf = requestAnimationFrame(render);
  };

  const setLabel = (label) => {
    if (label === currentLabel) return;
    currentLabel = label;
    if (labelEl) labelEl.textContent = label;
    if (label) {
      cursor.classList.add('is-labeled');
      cursor.dataset.cursorMode = CURSOR_MODES[label] || 'explore';
    } else {
      cursor.classList.remove('is-labeled');
      delete cursor.dataset.cursorMode;
    }
  };

  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      tx = e.clientX;
      ty = e.clientY;
      cursor.classList.add('is-visible');

      const t = e.target instanceof Element ? e.target : null;
      const interactive = t?.closest('a, button, [role="button"], input, select, textarea, label, summary');
      const zone = t?.closest('[data-cursor]');
      // An interactive element without its own label shows the plain enlarged dot.
      const ownLabel = interactive?.closest('[data-cursor]') === interactive ? interactive.dataset.cursor : '';
      const typing = interactive && /^(INPUT|TEXTAREA|SELECT)$/.test(interactive.tagName);
      hoverInteractive = Boolean(interactive) && !typing;
      setLabel(typing ? '' : interactive ? ownLabel || '' : zone?.dataset.cursor || '');
      cursor.style.opacity = typing ? '0' : '';
      kick();
    },
    { passive: true },
  );
  window.addEventListener('pointerdown', () => {
    pressed = true;
    cursor.classList.add('is-pressed');
    kick();
  });
  window.addEventListener('pointerup', () => {
    pressed = false;
    cursor.classList.remove('is-pressed');
    kick();
  });
  document.documentElement.addEventListener('pointerleave', () => cursor.classList.remove('is-visible'));
  window.addEventListener('blur', () => cursor.classList.remove('is-visible'));
}

/* ═══════════════════════════════════════════════════════════════════════════
   Magnetic CTAs
   ═══════════════════════════════════════════════════════════════════════════ */

function initMagnetic() {
  if (!finePointer() || prefersReducedMotion()) return;
  $$('[data-magnetic], .magnetic').forEach((el) => {
    const strength = 0.28;
    el.style.transition = `${getComputedStyle(el).transition}, translate 0.45s cubic-bezier(0.22, 1, 0.36, 1)`;
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) * strength;
      const dy = (e.clientY - (r.top + r.height / 2)) * strength;
      el.style.translate = `${dx.toFixed(1)}px ${dy.toFixed(1)}px`;
    });
    el.addEventListener('pointerleave', () => {
      el.style.translate = '0px 0px';
    });
  });
}

/* ═══════════════════════════════════════════════════════════════════════════
   Theme propagation
   ═══════════════════════════════════════════════════════════════════════════ */

function currentTheme() {
  return app.theme?.getTheme?.() || (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
}

function broadcastTheme(theme) {
  Object.values(app.scenes).forEach((s) => s?.setTheme?.(theme));
  app.anatomy?.setTheme?.(theme);
  app.workbench?.setTheme?.(theme);
  const meta = $('meta[name="theme-color"]');
  if (meta) meta.content = theme === 'light' ? '#f6f3ee' : '#050508';
}

function toggleTheme(e) {
  if (app.theme?.toggle) return app.theme.toggle(e);
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  broadcastTheme(next);
  return Promise.resolve(next);
}

/* ═══════════════════════════════════════════════════════════════════════════
   Graph data & LOD
   ═══════════════════════════════════════════════════════════════════════════ */

function reportGraphStats(stats) {
  const s = app.store;
  if (!s) return;
  app.dock?.updateStats?.(stats?.nodeCount ?? s.nodes.length, stats?.edgeCount ?? s.edges.length);
}

/** Dock LOD slider → load shards (through the workbench when it exists, so it rebuilds its buffers). */
async function changeLod(tierIdx) {
  const tiers = app.manifest?.lodTiers || [];
  const tier = clamp(tierIdx | 0, 0, Math.max(0, tiers.length - 1));
  app.currentTier = tier;
  app.lodChosen = true;
  if (app.workbench) {
    await app.workbench.setLodTier(tier);
  } else {
    await app.store.loadUpToShard(tiers[tier]?.maxShard ?? 0, reportGraphStats);
  }
  reportGraphStats();
}

/* ═══════════════════════════════════════════════════════════════════════════
   3D Knowledge Graph Workbench (js/graph-workbench.js)
   API: open({ focusNodeId, filter, focusSearch, lodTier }), close(), isOpen(),
        focusNode(id), setFilter(f), setLodTier(t), searchAndFocus(q), setTheme(t)
   ═══════════════════════════════════════════════════════════════════════════ */

let workbenchInitPromise = null;

function ensureWorkbench() {
  if (app.workbench) return Promise.resolve(app.workbench);
  if (workbenchInitPromise) return workbenchInitPromise;

  workbenchInitPromise = (async () => {
    const overlay = $('#workbench-overlay');
    const mod = app.workbenchModule || (await safeImport('./graph-workbench.js'));
    app.workbenchModule = mod;
    const init = pickExport(mod, ['initGraphWorkbench']);
    if (!init || !overlay) {
      console.warn('[AXIOM] Graph workbench module not available.');
      return null;
    }
    app.workbench = safeInit('Graph workbench', () =>
      init(overlay, {
        dataStore: app.store,
        manifest: app.manifest,
        onClose: onWorkbenchClosed,
        onLodLoaded: ({ tier, nodeCount, edgeCount } = {}) => {
          if (typeof tier === 'number') {
            app.currentTier = tier;
            app.dock?.setLod?.(tier); // display only; does not re-notify
          }
          reportGraphStats({ nodeCount, edgeCount });
        },
      }),
    );
    app.workbench?.setTheme?.(currentTheme());
    return app.workbench;
  })();

  return workbenchInitPromise;
}

function markWorkbenchOpen() {
  const overlay = $('#workbench-overlay');
  app.workbenchOpen = true;
  overlay?.removeAttribute('inert');
  app.dock?.setWorkbenchOpen?.(true);
  syncSceneActivity(); // pause every narrative scene while the graph renders
}

/** Called by the workbench whenever it closes (close button, Esc, or our closeWorkbench). */
function onWorkbenchClosed() {
  if (!app.workbenchOpen) return;
  app.workbenchOpen = false;
  $('#workbench-overlay')?.setAttribute('inert', '');
  app.dock?.setWorkbenchOpen?.(false);
  syncSceneActivity();
  const sec = app.activeSection;
  setHash(sec && sec !== 'act-hero' ? `act=${shortSectionId(sec)}` : '');
  requestScrollFrame();
}

/**
 * Opens the workbench. With `nodeId`, the workbench streams in shards until
 * that node exists, flies the camera to it and opens its forensic drawer.
 */
async function openWorkbench({ nodeId = null, filter = null, focusSearch = false, updateHash = true } = {}) {
  if (!app.store) return null;
  const wb = await ensureWorkbench();
  if (!wb) return null;

  const wasOpen = wb.isOpen?.() ?? app.workbenchOpen;
  markWorkbenchOpen();

  if (!wasOpen) {
    const opts = {};
    if (app.lodChosen) opts.lodTier = app.currentTier;
    if (filter) opts.filter = filter;
    if (nodeId) opts.focusNodeId = nodeId;
    if (focusSearch) opts.focusSearch = true;
    await wb.open(opts);
  } else {
    if (filter) wb.setFilter({ reset: true, ...filter });
    if (nodeId) await wb.focusNode(nodeId);
    else if (focusSearch) $('#wb-search-input')?.focus();
  }

  if (updateHash) setHash(nodeId ? `node=${encodeURIComponent(nodeId)}` : 'graph');
  return wb;
}

function closeWorkbench() {
  if (app.workbench?.isOpen?.()) app.workbench.close(); // triggers onWorkbenchClosed
  else onWorkbenchClosed();
}

/** Focuses a node (opening the workbench if needed). Resolves to the node or null. */
async function focusNode(nodeId, { filter = null, updateHash = true } = {}) {
  if (!nodeId) return null;
  if (!app.workbench?.isOpen?.()) {
    await openWorkbench({ nodeId, filter, updateHash });
    return app.store?.nodeById.get(nodeId) || null;
  }
  if (filter) app.workbench.setFilter({ reset: true, ...filter });
  const node = await app.workbench.focusNode(nodeId);
  if (node && updateHash) setHash(`node=${encodeURIComponent(nodeId)}`);
  return node;
}

/** Focuses the first candidate id that exists in the graph (e.g. cluster hub → lead frame). */
async function focusFirstAvailable(candidates, { filter = null } = {}) {
  const ids = [...new Set(candidates.filter(Boolean))];
  const wb = await openWorkbench({ filter, updateHash: !ids.length });
  if (!wb || !ids.length) return null;
  for (const id of ids) {
    const node = await wb.focusNode(id);
    if (node) {
      setHash(`node=${encodeURIComponent(id)}`);
      return node;
    }
  }
  console.warn('[AXIOM] None of these nodes exist in the graph:', ids);
  setHash('graph');
  return null;
}

/* ═══════════════════════════════════════════════════════════════════════════
   URL hash deep-linking: #graph · #node=ID · #act=sphere · #act-sphere
   ═══════════════════════════════════════════════════════════════════════════ */

function setHash(value) {
  const next = value ? `#${value}` : '';
  if (window.location.hash === next) return;
  const url = `${window.location.pathname}${window.location.search}${next}`;
  history.replaceState(history.state, '', url);
}

function parseHash() {
  const raw = decodeURIComponent(window.location.hash.slice(1) || '');
  if (!raw) return {};
  if (raw === 'graph' || raw === 'workbench' || raw === '3d') return { graph: true };
  if (resolveSectionId(raw) && !raw.includes('=')) return { act: raw };
  const params = new URLSearchParams(window.location.hash.slice(1));
  return {
    graph: params.has('graph'),
    node: params.get('node'),
    act: params.get('act'),
    lod: params.has('lod') ? Number(params.get('lod')) : null,
  };
}

async function applyHash({ initial = false } = {}) {
  const h = parseHash();
  if (h.lod != null && Number.isFinite(h.lod)) {
    app.dock?.setLod?.(h.lod);
    await changeLod(h.lod);
  }
  if (h.node) {
    await focusNode(h.node, { updateHash: false });
  } else if (h.graph) {
    await openWorkbench({ updateHash: false });
  } else if (h.act) {
    // On first load let the browser settle layout before scrolling.
    if (initial) requestAnimationFrame(() => jumpToSection(h.act, { updateHash: false }));
    else jumpToSection(h.act, { updateHash: false });
  } else if (!initial && app.workbenchOpen) {
    closeWorkbench();
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   Act initialisation
   ═══════════════════════════════════════════════════════════════════════════ */

function initActs(mods) {
  const { manifest, exhibits } = app;
  const theme = currentTheme();

  // Act I — fluid particle nexus
  const initFluidHero = pickExport(mods.act1, ['initFluidHero']);
  const heroEl = $('#act-hero');
  if (initFluidHero && heroEl) {
    app.scenes['act-hero'] = safeInit('Act I', () =>
      initFluidHero(heroEl, {
        manifest,
        onExploreGraph: () => openWorkbench(),
        onScrollToAct2: () => jumpToSection('act-sphere'),
      }),
    );
  }

  // Act II — geodesic orbital sphere
  const initOrbitalSphere = pickExport(mods.act2, ['initOrbitalSphere']);
  const sphereEl = $('#act-sphere');
  if (initOrbitalSphere && sphereEl) {
    app.scenes['act-sphere'] = safeInit('Act II', () =>
      initOrbitalSphere(sphereEl, {
        items: exhibits?.orbitalSphere || [],
        onInspectInGraph: (id) => focusNode(id),
      }),
    );
  }

  // Act III — scroll-driven ribbon → taxonomy grid
  const initRibbonGrid = pickExport(mods.act3, ['initRibbonGrid']);
  const ribbonEl = $('#act-ribbon');
  if (initRibbonGrid && ribbonEl) {
    app.scenes['act-ribbon'] = safeInit('Act III', () =>
      initRibbonGrid(ribbonEl, {
        cards: exhibits?.ribbonCards || [],
        taxonomy: manifest?.taxonomy || [],
        onSelectCard: (card) => {
          if (!card) return;
          focusFirstAvailable([card.id, card.focusNodeId]);
        },
      }),
    );
  }

  // Act IV — hanging print ring (perceptual-hash visual reuse)
  const initPrintRing = pickExport(mods.act4, ['initPrintRing']);
  const ringEl = $('#act-ring');
  if (initPrintRing && ringEl) {
    app.scenes['act-ring'] = safeInit('Act IV', () =>
      initPrintRing(ringEl, {
        clusters: exhibits?.visualReuseRing || [],
        onInspectInGraph: (cluster, variant) => {
          focusFirstAvailable([cluster?.clusterId, variant?.id, cluster?.lead?.id]);
        },
      }),
    );
  }

  // Act V — narrative matrix, platform cards, spectral harp
  const initAnatomyAndHarp = pickExport(mods.act5, ['initAnatomyAndHarp']);
  if (initAnatomyAndHarp) {
    app.anatomy = safeInit('Act V', () =>
      initAnatomyAndHarp($('#narrative-matrix'), $('#platform-cards'), $('#spectral-harp'), {
        narratives: exhibits?.narrativeMatrix || [],
        platforms: manifest?.platforms || [],
        spectralBars: exhibits?.spectralBars || [],
        onFocusEntity: (id, nar) => focusFirstAvailable([id, nar?.focusNodeId, nar?.id]),
        onFilterPlatform: (pid, plat) => {
          const filter = SOURCE_KEYS.includes(pid) ? { source: pid } : null;
          focusFirstAvailable([plat?.focusNodeId, `PLAT_${pid}`], { filter });
        },
        onFilterTaxonomy: (bar) => {
          if (!bar) return;
          const filter = Number.isInteger(bar.taxonomyId) ? { taxonomy: bar.taxonomyId } : null;
          if (bar.focusNodeId) focusFirstAvailable([bar.focusNodeId], { filter });
          else openWorkbench({ filter });
        },
      }),
    );
  }

  // Every scene starts paused; the IntersectionObserver wakes the visible ones.
  for (const id of ACT_IDS) {
    const s = app.scenes[id];
    if (!s) continue;
    s.setTheme?.(theme);
    s.setActive?.(false);
  }
  app.anatomy?.setTheme?.(theme);
}

function initDockAndHud(mods) {
  const initDock = pickExport(mods.dock, ['initDock']);
  if (initDock) {
    app.dock = safeInit('Dock', () =>
      initDock({
        manifest: app.manifest,
        onSectionJump: (id) => jumpToSection(id),
        onLodChange: (tierIdx) => changeLod(tierIdx),
        onOpenWorkbench: (open) => (open ? openWorkbench() : closeWorkbench()),
        onOpenSearch: () => openWorkbench({ focusSearch: true }),
        onToggleTheme: (e) => toggleTheme(e),
      }),
    );
    app.dock?.setActiveSection?.(shortSectionId(app.activeSection));
  }

  const initStorylinesHud = pickExport(mods.storylines, ['initStorylinesHud']);
  const root = $('#storylines-root');
  if (initStorylinesHud && root) {
    app.storylines = safeInit('Storylines HUD', () =>
      initStorylinesHud(root, {
        storylines: app.exhibits?.storylines || [],
        manifest: app.manifest,
        onFocusNode: (id) => focusNode(id),
        onJumpSection: (id) => jumpToSection(id),
        onOpenWorkbench: () => openWorkbench(),
        onToggleTheme: () => toggleTheme(),
      }),
    );
  }
}

function bindGlobalKeys() {
  // The workbench handles Esc and its own close button; we only follow the URL.
  window.addEventListener('hashchange', () => applyHash());
}

/* ═══════════════════════════════════════════════════════════════════════════
   Boot
   ═══════════════════════════════════════════════════════════════════════════ */

async function boot() {
  initCursor();
  bindNavigation();
  initMagnetic();

  const overlay = $('#workbench-overlay');
  if (overlay && !app.workbenchOpen) overlay.setAttribute('inert', '');

  // Theme first so the page never flashes the wrong palette.
  const themeMod = await safeImport('./theme.js');
  const initThemeEngine = pickExport(themeMod, ['initThemeEngine']);
  app.theme = initThemeEngine ? safeInit('Theme engine', () => initThemeEngine({ onThemeChange: broadcastTheme })) : null;
  if (!app.theme) {
    $('#theme-toggle')?.addEventListener('click', (e) => toggleTheme(e));
  }

  // Data + every feature module in parallel.
  const [storeMod, act1, act2, act3, act4, act5, dock, storylines, workbench] = await Promise.all([
    safeImport('./dataStore.js'),
    safeImport('./act1-fluid-hero.js'),
    safeImport('./act2-orbital-sphere.js'),
    safeImport('./act3-ribbon-grid.js'),
    safeImport('./act4-print-ring.js'),
    safeImport('./act5-anatomy-harp.js'),
    safeImport('./dock.js'),
    safeImport('./storylines-hud.js'),
    safeImport('./graph-workbench.js'),
  ]);
  app.modules = { act1, act2, act3, act4, act5, dock, storylines, workbench };
  app.workbenchModule = workbench;

  const createDataStore = pickExport(storeMod, ['createDataStore']);
  if (!createDataStore) {
    showBootError('AXIOM could not load its data layer. Serve the site over HTTP (not file://) and reload.');
    return;
  }
  app.store = createDataStore('');

  try {
    const { manifest, exhibits } = await app.store.loadCore();
    app.manifest = manifest;
    app.exhibits = exhibits;
  } catch (err) {
    console.error('[AXIOM] Failed to load manifest/exhibits:', err);
    showBootError('AXIOM could not load data/manifest.json. Serve the site over HTTP (not file://) and reload.');
    return;
  }

  populateMetrics(app.manifest);
  initActs(app.modules);
  initDockAndHud(app.modules);
  broadcastTheme(currentTheme());

  bindVisibility();
  bindScroll();
  bindGlobalKeys();
  moveNavIndicator();

  // Count up once the hero telemetry is on screen.
  runCountUps();
  document.body.classList.add('is-ready');

  // Warm the curated core shard in the background so the first workbench open is instant.
  const warm = () => app.store.loadUpToShard(0, reportGraphStats).then(reportGraphStats).catch(() => {});
  if ('requestIdleCallback' in window) requestIdleCallback(warm, { timeout: 2500 });
  else setTimeout(warm, 1200);

  await applyHash({ initial: true });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
