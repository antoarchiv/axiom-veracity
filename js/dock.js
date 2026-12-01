/**
 * AXIOM — Floating Liquid-Glass Bottom Dock & 4-Tier Elastic-Snap LOD Slider
 */

const DEFAULT_TIERS = [
  { id: 0, label: '2.4K', name: 'Curated Core', maxShard: 0 },
  { id: 1, label: '9.5K', name: 'Cluster Field', maxShard: 2 },
  { id: 2, label: '17K', name: 'Deep Matrix', maxShard: 4 },
  { id: 3, label: '25K+', name: 'Full Atlas', maxShard: 7 },
];

const SECTIONS = [
  {
    id: 'hero',
    label: 'Nexus',
    icon: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4m-2.9-7.1-2.8 2.8m-8.6 8.6-2.8 2.8m14.2 0-2.8-2.8M7.7 7.7 4.9 4.9"/></svg>`,
  },
  {
    id: 'sphere',
    label: 'Sphere',
    icon: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3.6 9h16.8M3.6 15h16.8"/></svg>`,
  },
  {
    id: 'ribbon',
    label: 'Ribbon',
    icon: `<svg viewBox="0 0 24 24"><path d="M3 16c3-7 6-7 9 0s6 7 9 0"/><path d="M3 9c3-4 6-4 9 0s6 4 9 0" opacity="0.55"/></svg>`,
  },
  {
    id: 'ring',
    label: 'Forensics',
    icon: `<svg viewBox="0 0 24 24"><rect x="4" y="5" width="7" height="10" rx="1.5"/><rect x="13" y="9" width="7" height="10" rx="1.5"/><path d="M7.5 3v2m9 4V7"/></svg>`,
  },
  {
    id: 'anatomy',
    label: 'Anatomy',
    icon: `<svg viewBox="0 0 24 24"><path d="M4 19V9m5 10V5m5 14v-7m5 7V8"/></svg>`,
  },
];

const ICONS = {
  graph: `<svg viewBox="0 0 24 24"><circle cx="6" cy="7" r="2.2"/><circle cx="18" cy="6" r="2.2"/><circle cx="12" cy="18" r="2.5"/><path d="m7.9 8.4 3 7.5m5.4-8.1-3.2 7.8M8.2 6.8l7.6-.6"/></svg>`,
  search: `<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.8"/><path d="m20 20-4.2-4.2"/></svg>`,
  sun: `<svg class="icon-sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2.4M12 19.6V22M4.9 4.9l1.7 1.7m10.8 10.8 1.7 1.7M2 12h2.4M19.6 12H22M4.9 19.1l1.7-1.7m10.8-10.8 1.7-1.7"/></svg>`,
  moon: `<svg class="icon-moon" viewBox="0 0 24 24"><path d="M20.4 14.5A8.5 8.5 0 0 1 9.5 3.6a8.5 8.5 0 1 0 10.9 10.9Z"/></svg>`,
};

function formatCompactCount(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
  if (n >= 10000) return `${(n / 1000).toFixed(1)}K`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return n.toLocaleString('en-US');
}

function normalizeTiers(manifest) {
  const src = Array.isArray(manifest?.lodTiers) && manifest.lodTiers.length === 4
    ? manifest.lodTiers
    : DEFAULT_TIERS;
  return src.map((t, idx) => ({
    id: idx,
    label: t.label || DEFAULT_TIERS[idx].label,
    name: t.name || DEFAULT_TIERS[idx].name,
    maxShard: typeof t.maxShard === 'number' ? t.maxShard : DEFAULT_TIERS[idx].maxShard,
  }));
}

export function initDock({
  manifest = null,
  onSectionJump = () => {},
  onLodChange = () => {},
  onOpenWorkbench = () => {},
  onOpenSearch = () => {},
  onToggleTheme = () => {},
} = {}) {
  const tiers = normalizeTiers(manifest);
  const maxTier = tiers.length - 1;

  let currentSection = 'hero';
  let currentTier = 0;
  let workbenchOpen = false;
  let isDragging = false;

  let dockEl = document.getElementById('axiom-dock');
  if (!dockEl) {
    dockEl = document.createElement('nav');
    dockEl.id = 'axiom-dock';
    document.body.appendChild(dockEl);
  }
  dockEl.className = 'axiom-dock';
  dockEl.setAttribute('aria-label', 'AXIOM navigation and 3D level-of-detail controls');

  const initialNodes = manifest?.shards?.[0]?.cumulativeNodes ?? 2400;
  const initialEdges = manifest?.shards?.[0]?.cumulativeEdges ?? 12000;
  const currentTheme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';

  dockEl.innerHTML = `
    <div class="dock-group dock-group--sections" role="group" aria-label="Narrative acts">
      ${SECTIONS.map(
        (s) => `
          <button type="button" class="dock-btn${s.id === currentSection ? ' is-active' : ''}" data-dock-section="${s.id}" aria-label="Jump to ${s.label}">
            <span class="dock-btn__icon" aria-hidden="true">${s.icon}</span>
            <span class="dock-btn__label">${s.label}</span>
          </button>
        `,
      ).join('')}
    </div>

    <span class="dock-sep" aria-hidden="true"></span>

    <div class="dock-group dock-group--actions" role="group" aria-label="Workbench actions">
      <button type="button" class="dock-btn dock-btn--workbench" data-dock-action="workbench" aria-label="Open 3D Knowledge Graph Workbench" aria-pressed="false">
        <span class="dock-btn__icon" aria-hidden="true">${ICONS.graph}</span>
        <span class="dock-btn__label">3D Graph</span>
      </button>
      <button type="button" class="dock-btn" data-dock-action="search" aria-label="Search claims and entities">
        <span class="dock-btn__icon" aria-hidden="true">${ICONS.search}</span>
        <span class="dock-btn__label">Search</span>
      </button>
    </div>

    <span class="dock-sep" aria-hidden="true"></span>

    <div class="dock-lod" data-dock-lod>
      <div class="dock-lod__control">
        <div
          class="dock-lod__track-wrap"
          role="slider"
          tabindex="0"
          aria-label="Knowledge graph node density"
          aria-valuemin="0"
          aria-valuemax="${maxTier}"
          aria-valuenow="0"
          aria-valuetext="${tiers[0].label} — ${tiers[0].name}"
          data-lod-slider
        >
          <div class="dock-lod__track">
            <div class="dock-lod__fill" data-lod-fill></div>
            <div class="dock-lod__ticks" aria-hidden="true">
              ${tiers.map((t) => `<span class="dock-lod__tick" data-lod-tick="${t.id}"></span>`).join('')}
            </div>
            <div class="dock-lod__thumb" data-lod-thumb></div>
          </div>
        </div>
        <div class="dock-lod__labels">
          ${tiers
            .map(
              (t) => `
                <button type="button" class="dock-lod__tier-btn${t.id === 0 ? ' is-active' : ''}" data-lod-tier="${t.id}" title="${t.name}">
                  ${t.label}
                </button>
              `,
            )
            .join('')}
        </div>
      </div>

      <div class="dock-lod__stats" aria-live="polite" title="Currently loaded 3D graph nodes and edges">
        <span class="dock-lod__nodes" data-lod-nodes>${formatCompactCount(initialNodes)} NODES</span>
        <span class="dock-lod__edges" data-lod-edges>${formatCompactCount(initialEdges)} EDGES</span>
      </div>
    </div>

    <span class="dock-sep dock-sep--theme" aria-hidden="true"></span>

    <button
      type="button"
      class="dock-btn dock-btn--theme"
      data-dock-action="theme"
      data-theme-toggle
      aria-label="Toggle color theme"
      aria-pressed="${currentTheme === 'light' ? 'true' : 'false'}"
    >
      <span class="dock-btn__icon" style="position:relative;" aria-hidden="true">${ICONS.sun}${ICONS.moon}</span>
      <span class="dock-btn__label">${currentTheme === 'dark' ? 'Light' : 'Dark'}</span>
    </button>
  `;

  // Cached element references
  const sectionButtons = Array.from(dockEl.querySelectorAll('[data-dock-section]'));
  const workbenchBtn = dockEl.querySelector('[data-dock-action="workbench"]');
  const searchBtn = dockEl.querySelector('[data-dock-action="search"]');
  const themeBtn = dockEl.querySelector('[data-dock-action="theme"]');

  const lodContainer = dockEl.querySelector('[data-dock-lod]');
  const sliderEl = dockEl.querySelector('[data-lod-slider]');
  const fillEl = dockEl.querySelector('[data-lod-fill]');
  const thumbEl = dockEl.querySelector('[data-lod-thumb]');
  const tickEls = Array.from(dockEl.querySelectorAll('[data-lod-tick]'));
  const tierBtns = Array.from(dockEl.querySelectorAll('[data-lod-tier]'));
  const nodesEl = dockEl.querySelector('[data-lod-nodes]');
  const edgesEl = dockEl.querySelector('[data-lod-edges]');

  function renderSliderFraction(frac, activeIdx) {
    const clamped = Math.min(1, Math.max(0, frac));
    const pct = `${(clamped * 100).toFixed(2)}%`;
    fillEl.style.width = pct;
    thumbEl.style.left = pct;

    tickEls.forEach((tick, i) => {
      tick.classList.toggle('is-passed', i <= activeIdx);
    });
    tierBtns.forEach((btn, i) => {
      btn.classList.toggle('is-active', i === activeIdx);
    });

    const tierMeta = tiers[activeIdx] || tiers[0];
    sliderEl.setAttribute('aria-valuenow', String(activeIdx));
    sliderEl.setAttribute('aria-valuetext', `${tierMeta.label} — ${tierMeta.name}`);
  }

  function commitLod(tier, notify = true) {
    const clamped = Math.min(maxTier, Math.max(0, Math.round(tier)));
    const changed = clamped !== currentTier;
    currentTier = clamped;
    renderSliderFraction(currentTier / maxTier, currentTier);
    if (notify && changed) {
      onLodChange(currentTier, tiers[currentTier]);
    }
  }

  function pointerToFraction(clientX) {
    const rect = sliderEl.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  }

  // Pointer drag + elastic magnetic snap
  sliderEl.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    isDragging = true;
    lodContainer.classList.add('is-dragging');
    if (typeof sliderEl.setPointerCapture === 'function') {
      sliderEl.setPointerCapture(e.pointerId);
    }
    const frac = pointerToFraction(e.clientX);
    const nearest = Math.round(frac * maxTier);
    renderSliderFraction(frac, nearest);
  });

  sliderEl.addEventListener('pointermove', (e) => {
    if (!isDragging) return;
    const frac = pointerToFraction(e.clientX);
    const nearest = Math.round(frac * maxTier);
    renderSliderFraction(frac, nearest);
  });

  function finishDrag(e) {
    if (!isDragging) return;
    isDragging = false;
    lodContainer.classList.remove('is-dragging');
    const frac = pointerToFraction(e.clientX);
    const snapped = Math.round(frac * maxTier);
    commitLod(snapped, true);
  }

  sliderEl.addEventListener('pointerup', finishDrag);
  sliderEl.addEventListener('pointercancel', finishDrag);

  // Keyboard support on LOD slider
  sliderEl.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      commitLod(currentTier + 1, true);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      commitLod(currentTier - 1, true);
    } else if (e.key === 'Home') {
      e.preventDefault();
      commitLod(0, true);
    } else if (e.key === 'End') {
      e.preventDefault();
      commitLod(maxTier, true);
    }
  });

  // Direct tier label buttons
  tierBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.lodTier);
      if (Number.isFinite(idx)) {
        commitLod(idx, true);
      }
    });
  });

  // Section jump buttons
  sectionButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.dataset.dockSection;
      setActiveSection(targetId);
      onSectionJump(targetId);
    });
  });

  // Action buttons
  workbenchBtn?.addEventListener('click', () => {
    onOpenWorkbench(!workbenchOpen);
  });

  searchBtn?.addEventListener('click', () => {
    onOpenSearch();
  });

  themeBtn?.addEventListener('click', (e) => {
    onToggleTheme(e);
  });

  // Sync theme icon state when theme changes externally
  window.addEventListener('axiom:theme', (e) => {
    const theme = e?.detail?.theme === 'light' ? 'light' : 'dark';
    if (themeBtn) {
      themeBtn.setAttribute('aria-pressed', theme === 'light' ? 'true' : 'false');
      const lbl = themeBtn.querySelector('.dock-btn__label');
      if (lbl) lbl.textContent = theme === 'dark' ? 'Light' : 'Dark';
    }
  });

  // Initial slider render
  renderSliderFraction(0, 0);

  // Public API
  function setActiveSection(id) {
    if (!id) return;
    currentSection = id;
    sectionButtons.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.dockSection === id);
    });
  }

  function setLod(tier) {
    commitLod(tier, false);
  }

  function setWorkbenchOpen(isOpen) {
    workbenchOpen = Boolean(isOpen);
    if (workbenchBtn) {
      workbenchBtn.classList.toggle('is-open', workbenchOpen);
      workbenchBtn.setAttribute('aria-pressed', workbenchOpen ? 'true' : 'false');
      const lbl = workbenchBtn.querySelector('.dock-btn__label');
      if (lbl) lbl.textContent = workbenchOpen ? 'Exit 3D' : '3D Graph';
    }
  }

  function updateStats(loadedNodes, loadedEdges) {
    if (nodesEl && typeof loadedNodes === 'number') {
      nodesEl.textContent = `${formatCompactCount(loadedNodes)} NODES`;
    }
    if (edgesEl && typeof loadedEdges === 'number') {
      edgesEl.textContent = `${formatCompactCount(loadedEdges)} EDGES`;
    }
  }

  return {
    setActiveSection,
    setLod,
    setWorkbenchOpen,
    updateStats,
  };
}
