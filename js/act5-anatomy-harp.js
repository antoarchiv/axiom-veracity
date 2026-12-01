/**
 * AXIOM — Act V: Cross-Platform Narrative Matrix, Circular-Flood Platform Anatomy Cards,
 * and 60-Bar Spectral Taxonomy Harp.
 * Harmonized 1:1 with css/narrative.css & css/tokens.css.
 */

const PLATFORM_SHORT = {
  reddit: 'REDDIT',
  twitter: 'TWITTER',
  fakenewsnet: 'FAKENEWSNET',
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

function ensureAct5MicroStyles() {
  if (document.getElementById('axiom-act5-micro-styles')) return;
  const style = document.createElement('style');
  style.id = 'axiom-act5-micro-styles';
  style.textContent = `
    /* Minimal complementary helpers for elements inside Act V cards & harp */
    .matrix-row__entities-inline {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
      margin-top: 7px;
    }
    .matrix-ent-chip {
      padding: 2px 7px;
      border-radius: 999px;
      border: 1px solid var(--line);
      background: var(--chip-bg);
      font-family: var(--font-mono);
      font-size: 9.5px;
      letter-spacing: 0.03em;
      color: var(--ink-soft);
      white-space: nowrap;
    }
    .platform-card__split {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .platform-card__split-bar {
      display: flex;
      height: 4px;
      border-radius: 999px;
      overflow: hidden;
      background: var(--line);
      gap: 2px;
    }
    .platform-card__split-auth {
      background: var(--authentic);
      border-radius: 999px 0 0 999px;
      transition: background-color 0.42s ease;
    }
    .platform-card__split-dis {
      background: var(--disinfo);
      border-radius: 0 999px 999px 0;
      transition: background-color 0.42s ease;
    }
    .platform-card.is-lit .platform-card__split-auth {
      background: var(--flood-ink);
    }
    .platform-card.is-lit .platform-card__split-dis {
      background: var(--flood-line);
    }
    .platform-card__split-meta {
      display: flex;
      justify-content: space-between;
      font-family: var(--font-mono);
      font-size: 9.5px;
      letter-spacing: 0.06em;
      color: var(--muted);
      transition: color 0.42s ease;
    }
    .platform-card.is-lit .platform-card__split-meta {
      color: var(--flood-ink-soft);
    }
    .platform-card__chips {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
    }
    .platform-card__chip {
      padding: 3px 8px;
      border-radius: 999px;
      border: 1px solid var(--line);
      background: var(--chip-bg);
      font-family: var(--font-mono);
      font-size: 9.5px;
      color: var(--ink-soft);
      transition: color 0.42s ease, border-color 0.42s ease, background-color 0.42s ease;
    }
    .platform-card.is-lit .platform-card__chip {
      color: var(--flood-ink);
      border-color: var(--flood-line);
      background: transparent;
    }
    .harp-bar {
      cursor: pointer;
    }
    .harp-bar.is-entering .harp-bar__stem {
      transform: scaleY(0);
      transform-origin: bottom center;
    }
    .harp-bar__stem {
      transform: scaleY(1);
      transform-origin: bottom center;
      transition:
        transform 0.72s var(--ease-spring) var(--bar-delay, 0ms),
        height 0.22s var(--ease-spring),
        opacity 0.18s ease,
        width 0.18s ease;
    }
    .harp-bar.is-dimmed .harp-bar__stem {
      opacity: 0.16;
    }
    .harp-axis__legend {
      display: flex;
      flex-wrap: wrap;
      gap: 6px 12px;
      align-items: center;
    }
    .harp-axis__item {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 3px 8px;
      border-radius: 999px;
      border: 1px solid transparent;
      font-family: var(--font-mono);
      font-size: 9.5px;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--muted);
      transition: color 0.2s ease, border-color 0.2s ease, background-color 0.2s ease;
    }
    .harp-axis__item:hover,
    .harp-axis__item.is-active {
      color: var(--ink);
      border-color: var(--line-strong);
      background: var(--chip-bg);
    }
    .harp-axis__dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
    }
    .narrative-preview__cap {
      flex-direction: column;
      align-items: flex-start;
      gap: 4px;
    }
    .narrative-preview__headline {
      font-family: var(--font-sans);
      font-size: 12px;
      font-weight: 500;
      text-transform: none;
      letter-spacing: 0;
      line-height: 1.35;
      color: var(--ink);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .narrative-preview__meta {
      width: 100%;
      display: flex;
      justify-content: space-between;
      font-size: 9.5px;
      color: var(--accent-gold);
    }
  `;
  document.head.appendChild(style);
}

export function initAnatomyAndHarp(
  narrativeContainer,
  platformsContainer,
  harpContainer,
  {
    narratives = [],
    platforms = [],
    spectralBars = [],
    onFocusEntity,
    onFilterPlatform,
    onFilterTaxonomy,
  } = {}
) {
  ensureAct5MicroStyles();

  let currentTheme =
    document.documentElement.getAttribute('data-theme') || 'dark';
  const cleanups = [];

  /* ═══════════════════════════════════════════════════════════════════════
     V.1 — CROSS-PLATFORM NARRATIVE MATRIX + SPRING-DAMPED PREVIEW CARD
     ═══════════════════════════════════════════════════════════════════════ */
  let previewEl = document.getElementById('narrative-preview');
  if (narrativeContainer) {
    if (!previewEl) {
      previewEl = document.createElement('figure');
      previewEl.id = 'narrative-preview';
      previewEl.className = 'narrative-preview';
      previewEl.setAttribute('aria-hidden', 'true');
      previewEl.innerHTML = '<img alt="" loading="lazy"><figcaption class="narrative-preview__cap"></figcaption>';
      document.body.appendChild(previewEl);
    } else {
      if (previewEl.parentElement !== document.body) {
        document.body.appendChild(previewEl);
      }
      const existingCap = previewEl.querySelector('figcaption');
      if (existingCap) existingCap.classList.add('narrative-preview__cap');
    }

    const previewImg = previewEl.querySelector('img');
    const previewCap = previewEl.querySelector('figcaption');

    const rowsHtml = narratives
      .map((nar, idx) => {
        const num = String(idx + 1).padStart(2, '0');
        const disPct = Math.round((nar.disinfoRatio || 0) * 100);
        const entitiesHtml = (nar.entities || [])
          .slice(0, 4)
          .map((e) => `<span class="matrix-ent-chip">${escapeHtml(e)}</span>`)
          .join('');
        const platsHtml = (nar.platforms || [])
          .map(
            (p) =>
              `<span class="matrix-plat-tag">${escapeHtml(PLATFORM_SHORT[p] || p)}</span>`
          )
          .join('');

        return `
          <div
            class="matrix-row"
            role="button"
            tabindex="0"
            data-narrative-idx="${idx}"
            data-focus-node="${escapeHtml(nar.focusNodeId || nar.id)}"
            data-cursor="INSPECT"
          >
            <span class="matrix-row__idx">${num}</span>
            <div>
              <div class="matrix-row__title">${escapeHtml(nar.name)}</div>
              <div class="matrix-row__entities-inline">${entitiesHtml}</div>
            </div>
            <div class="matrix-row__platforms">${platsHtml}</div>
            <div class="matrix-row__volume">${fmtNum(nar.totalCount)}</div>
            <div class="matrix-row__ratio" aria-label="${disPct}% disinformation">
              <div class="matrix-ratio-bar">
                <div class="matrix-ratio-bar__disinfo" style="width:${disPct}%"></div>
              </div>
              <span class="matrix-ratio-label">${disPct}% DISINFO</span>
            </div>
            <span class="matrix-row__arrow" aria-hidden="true">→</span>
          </div>
        `;
      })
      .join('');

    narrativeContainer.innerHTML = `
      <div class="matrix-head" aria-hidden="true">
        <span>NO.</span>
        <span>NARRATIVE CLUSTER &amp; ENTITIES</span>
        <span>PLATFORMS</span>
        <span>RECORDS</span>
        <span>DISINFO RATIO</span>
        <span></span>
      </div>
      <div class="matrix-rows">${rowsHtml}</div>
    `;

    // Spring-damped cursor tracking for #narrative-preview
    let previewVisible = false;
    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;
    let velX = 0;
    let velY = 0;
    let rafId = 0;
    let lastPreviewSrc = '';

    function clampPreviewPos(clientX, clientY) {
      const cardW = 276;
      const cardH = 260;
      const pad = 18;
      let x = clientX + 26;
      let y = clientY - cardH * 0.44;
      if (x + cardW + pad > window.innerWidth) {
        x = clientX - cardW - 26;
      }
      x = Math.max(pad, Math.min(window.innerWidth - cardW - pad, x));
      y = Math.max(pad + 64, Math.min(window.innerHeight - cardH - pad, y));
      return { x, y };
    }

    function stepPreview() {
      const dx = targetX - curX;
      const dy = targetY - curY;
      velX = velX * 0.72 + dx * 0.22;
      velY = velY * 0.72 + dy * 0.22;
      curX += velX;
      curY += velY;

      const tilt = Math.max(-5.5, Math.min(5.5, velX * 0.14));
      const scale = previewVisible ? 1 : 0.9;
      previewEl.style.transform = `translate3d(${curX.toFixed(1)}px, ${curY.toFixed(1)}px, 0) scale(${scale}) rotate(${tilt.toFixed(2)}deg)`;

      if (previewVisible || Math.abs(dx) > 0.35 || Math.abs(dy) > 0.35) {
        rafId = requestAnimationFrame(stepPreview);
      } else {
        rafId = 0;
      }
    }

    function showPreviewForRow(nar, clientX, clientY) {
      if (!nar) return;
      const pos = clampPreviewPos(clientX, clientY);
      targetX = pos.x;
      targetY = pos.y;
      if (!previewVisible) {
        curX = pos.x;
        curY = pos.y + 8;
        velX = 0;
        velY = 0;
      }

      if (nar.previewImage && nar.previewImage !== lastPreviewSrc) {
        lastPreviewSrc = nar.previewImage;
        if (previewImg) {
          previewImg.src = nar.previewImage;
          previewImg.alt = nar.sampleTitle || nar.name;
          previewImg.style.display = 'block';
        }
      } else if (!nar.previewImage && previewImg) {
        previewImg.style.display = 'none';
      }

      if (previewCap) {
        const disPct = Math.round((nar.disinfoRatio || 0) * 100);
        previewCap.innerHTML = `
          <div class="narrative-preview__meta">
            <span>${fmtNum(nar.totalCount)} RECORDS</span>
            <span>${disPct}% DISINFO</span>
          </div>
          <div class="narrative-preview__headline">${escapeHtml(nar.sampleTitle || nar.name)}</div>
        `;
      }

      previewVisible = true;
      previewEl.classList.add('is-visible');
      previewEl.setAttribute('aria-hidden', 'false');
      if (!rafId) {
        rafId = requestAnimationFrame(stepPreview);
      }
    }

    function hidePreview() {
      previewVisible = false;
      previewEl.classList.remove('is-visible');
      previewEl.setAttribute('aria-hidden', 'true');
    }

    const onMatrixOver = (e) => {
      const row = e.target.closest('.matrix-row');
      if (!row) return;
      const idx = Number(row.dataset.narrativeIdx);
      const nar = narratives[idx];
      if (nar) {
        showPreviewForRow(
          nar,
          e.clientX || window.innerWidth * 0.5,
          e.clientY || window.innerHeight * 0.5
        );
      }
    };

    const onMatrixMove = (e) => {
      const row = e.target.closest('.matrix-row');
      if (!row) return;
      const idx = Number(row.dataset.narrativeIdx);
      const nar = narratives[idx];
      if (!nar) return;
      if (!previewVisible) {
        showPreviewForRow(nar, e.clientX, e.clientY);
      } else {
        const pos = clampPreviewPos(e.clientX, e.clientY);
        targetX = pos.x;
        targetY = pos.y;
      }
    };

    const onMatrixLeave = () => {
      hidePreview();
    };

    const triggerRow = (row) => {
      const idx = Number(row.dataset.narrativeIdx);
      const nar = narratives[idx];
      if (!nar) return;
      hidePreview();
      if (typeof onFocusEntity === 'function') {
        onFocusEntity(nar.focusNodeId || nar.id, nar);
      }
    };

    const onMatrixClick = (e) => {
      const row = e.target.closest('.matrix-row');
      if (row) triggerRow(row);
    };

    const onMatrixKeyDown = (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const row = e.target.closest('.matrix-row');
      if (!row) return;
      e.preventDefault();
      triggerRow(row);
    };

    narrativeContainer.addEventListener('pointerover', onMatrixOver);
    narrativeContainer.addEventListener('pointermove', onMatrixMove);
    narrativeContainer.addEventListener('pointerleave', onMatrixLeave);
    narrativeContainer.addEventListener('click', onMatrixClick);
    narrativeContainer.addEventListener('keydown', onMatrixKeyDown);

    cleanups.push(() => {
      if (rafId) cancelAnimationFrame(rafId);
      narrativeContainer.removeEventListener('pointerover', onMatrixOver);
      narrativeContainer.removeEventListener('pointermove', onMatrixMove);
      narrativeContainer.removeEventListener('pointerleave', onMatrixLeave);
      narrativeContainer.removeEventListener('click', onMatrixClick);
      narrativeContainer.removeEventListener('keydown', onMatrixKeyDown);
      hidePreview();
    });
  }

  /* ═══════════════════════════════════════════════════════════════════════
     V.2 — THREE PLATFORM ANATOMY CARDS (TOP-RIGHT CIRCULAR FLOOD FILL)
     ═══════════════════════════════════════════════════════════════════════ */
  if (platformsContainer) {
    platformsContainer.classList.add('platform-grid');

    platformsContainer.innerHTML = platforms
      .map((plat, idx) => {
        const veracityPct = ((plat.veracityRate || 0) * 100).toFixed(1);
        const disinfoPct = ((plat.disinfoRate || 0) * 100).toFixed(1);
        const authW = Math.max(2, Math.min(98, (plat.veracityRate || 0) * 100));
        const disW = Math.max(2, 100 - authW);
        const chipsHtml = (plat.topEntities || [])
          .slice(0, 6)
          .map((e) => `<span class="platform-card__chip">${escapeHtml(e)}</span>`)
          .join('');

        return `
          <article
            class="platform-card"
            role="button"
            tabindex="0"
            data-platform-id="${escapeHtml(plat.id)}"
            data-cursor="EXPLORE"
          >
            <div class="platform-card__inner">
              <div>
                <div class="platform-card__tag">0${idx + 1} · ${escapeHtml(plat.tag || plat.id)}</div>
                <h4 class="platform-card__name">${escapeHtml(plat.name)}</h4>
                <p class="platform-card__desc">${escapeHtml(plat.description || '')}</p>
              </div>

              <div class="platform-card__split">
                <div class="platform-card__split-meta">
                  <span>${fmtNum(plat.authentic)} AUTHENTIC</span>
                  <span>${fmtNum(plat.disinfo)} DISINFO</span>
                </div>
                <div class="platform-card__split-bar" aria-hidden="true">
                  <span class="platform-card__split-auth" style="width:${authW.toFixed(1)}%"></span>
                  <span class="platform-card__split-dis" style="width:${disW.toFixed(1)}%"></span>
                </div>
              </div>

              <div class="platform-card__chips">${chipsHtml}</div>

              <div class="platform-card__stats">
                <div>
                  <span class="platform-card__stat-val">${fmtNum(plat.total)}</span>
                  <span class="platform-card__stat-key">RECORDS</span>
                </div>
                <div>
                  <span class="platform-card__stat-val">${plat.images > 0 ? fmtNum(plat.images) : 'TEXT-ONLY'}</span>
                  <span class="platform-card__stat-key">${plat.images > 0 ? 'ARCHIVAL FRAMES' : 'MODALITY'}</span>
                </div>
                <div>
                  <span class="platform-card__stat-val">${veracityPct}%</span>
                  <span class="platform-card__stat-key">VERACITY RATE</span>
                </div>
                <div>
                  <span class="platform-card__stat-val">${disinfoPct}%</span>
                  <span class="platform-card__stat-key">DISINFO SHARE</span>
                </div>
              </div>

              <div class="platform-card__footer">
                <span>FILTER IN 3D KNOWLEDGE GRAPH</span>
                <span aria-hidden="true">→</span>
              </div>
            </div>
          </article>
        `;
      })
      .join('');

    const cardEls = Array.from(platformsContainer.querySelectorAll('.platform-card'));

    // Strictly ONE card illuminated (.is-lit) across the row
    function setLitCard(target) {
      platformsContainer.classList.toggle('has-lit', Boolean(target));
      for (let i = 0; i < cardEls.length; i++) {
        cardEls[i].classList.toggle('is-lit', cardEls[i] === target);
      }
    }

    const onPlatOver = (e) => {
      const card = e.target.closest('.platform-card');
      if (card) setLitCard(card);
    };

    const onPlatLeave = () => {
      setLitCard(null);
    };

    const onPlatFocusIn = (e) => {
      const card = e.target.closest('.platform-card');
      if (card) setLitCard(card);
    };

    const onPlatFocusOut = (e) => {
      if (!platformsContainer.contains(e.relatedTarget)) {
        setLitCard(null);
      }
    };

    const triggerPlatform = (card) => {
      const pid = card.dataset.platformId;
      const plat = platforms.find((p) => p.id === pid);
      if (typeof onFilterPlatform === 'function') {
        onFilterPlatform(pid, plat);
      }
    };

    const onPlatClick = (e) => {
      const card = e.target.closest('.platform-card');
      if (card) triggerPlatform(card);
    };

    const onPlatKeyDown = (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const card = e.target.closest('.platform-card');
      if (!card) return;
      e.preventDefault();
      triggerPlatform(card);
    };

    platformsContainer.addEventListener('pointerover', onPlatOver);
    platformsContainer.addEventListener('pointerleave', onPlatLeave);
    platformsContainer.addEventListener('focusin', onPlatFocusIn);
    platformsContainer.addEventListener('focusout', onPlatFocusOut);
    platformsContainer.addEventListener('click', onPlatClick);
    platformsContainer.addEventListener('keydown', onPlatKeyDown);

    cleanups.push(() => {
      platformsContainer.removeEventListener('pointerover', onPlatOver);
      platformsContainer.removeEventListener('pointerleave', onPlatLeave);
      platformsContainer.removeEventListener('focusin', onPlatFocusIn);
      platformsContainer.removeEventListener('focusout', onPlatFocusOut);
      platformsContainer.removeEventListener('click', onPlatClick);
      platformsContainer.removeEventListener('keydown', onPlatKeyDown);
    });
  }

  /* ═══════════════════════════════════════════════════════════════════════
     V.3 — 60-BAR SPECTRAL TAXONOMY HARP
     ═══════════════════════════════════════════════════════════════════════ */
  if (harpContainer && spectralBars.length > 0) {
    harpContainer.classList.add('spectral-section');

    const uniqueTax = [];
    const seenTax = new Set();
    for (let i = 0; i < spectralBars.length; i++) {
      const b = spectralBars[i];
      if (!seenTax.has(b.taxonomyId)) {
        seenTax.add(b.taxonomyId);
        uniqueTax.push({
          id: b.taxonomyId,
          name: b.taxonomyName,
          color: b.color,
          share: b.classShare,
          total: b.classTotal,
          firstBarIdx: i,
        });
      }
    }

    const initialBar = spectralBars[0];

    harpContainer.innerHTML = `
      <div class="harp-top" aria-live="polite">
        <div class="harp-readout">
          <div class="harp-readout__category" data-harp-cat style="color:${escapeHtml(initialBar.color)}">
            <span class="harp-readout__swatch"></span>
            <span data-harp-class>${escapeHtml(initialBar.taxonomyName)}</span>
          </div>
          <div class="harp-readout__giant">
            <span class="harp-readout__value" data-harp-count>${fmtNum(initialBar.count)}</span>
            <span class="harp-readout__unit">SIGNAL WEIGHT · ${fmtNum(initialBar.classTotal)} IN CLASS</span>
          </div>
        </div>

        <div class="harp-metrics">
          <div class="harp-metric">
            <span class="harp-metric__label">CORPUS SHARE</span>
            <span class="harp-metric__val" data-harp-share>${Number(initialBar.classShare || 0).toFixed(1)}%</span>
          </div>
          <div class="harp-metric">
            <span class="harp-metric__label">DOMINANT SOURCE</span>
            <span class="harp-metric__val" data-harp-source>${escapeHtml(initialBar.source || 'CORPUS')}</span>
          </div>
          <div class="harp-metric">
            <span class="harp-metric__label">SALIENT ENTITY</span>
            <span class="harp-metric__val" data-harp-keyword>${escapeHtml(initialBar.keyword || '—')}</span>
          </div>
        </div>
      </div>

      <div class="harp-stage" data-harp-stage>
        <div class="harp-crosshair" data-harp-crosshair style="left:0" aria-hidden="true"></div>
        <div class="harp-bars" data-harp-bars role="list" aria-label="60 spectral taxonomy bars">
          ${spectralBars
            .map((bar, idx) => {
              const hPct = Math.max(12, Math.min(88, (bar.normalized || 0.2) * 86));
              const delayMs = Math.min(680, idx * 11);
              return `
                <button
                  class="harp-bar is-entering"
                  type="button"
                  role="listitem"
                  data-bar-idx="${idx}"
                  data-tax-id="${bar.taxonomyId}"
                  aria-label="${escapeHtml(bar.taxonomyName)} — ${escapeHtml(bar.keyword)} (${fmtNum(bar.count)})"
                  style="--bar-h:${hPct.toFixed(1)}%;--bar-color:${escapeHtml(bar.color)};--bar-delay:${delayMs}ms;--bar-proximity:0;--bar-boost:0%"
                >
                  <span class="harp-bar__stem"></span>
                </button>
              `;
            })
            .join('')}
        </div>
      </div>

      <div class="harp-axis">
        <div class="harp-axis__legend" data-harp-legend>
          ${uniqueTax
            .map(
              (t) => `
            <button
              class="harp-axis__item"
              type="button"
              data-legend-tax="${t.id}"
              data-first-bar="${t.firstBarIdx}"
            >
              <span class="harp-axis__dot" style="background:${escapeHtml(t.color)}"></span>
              <span>${escapeHtml(t.name)}</span>
            </button>
          `
            )
            .join('')}
        </div>
        <span>SWEEP HARP · CLICK BAR TO OPEN IN 3D GRAPH</span>
      </div>
    `;

    const catEl = harpContainer.querySelector('[data-harp-cat]');
    const classEl = harpContainer.querySelector('[data-harp-class]');
    const countEl = harpContainer.querySelector('[data-harp-count]');
    const unitEl = harpContainer.querySelector('.harp-readout__unit');
    const shareEl = harpContainer.querySelector('[data-harp-share]');
    const sourceEl = harpContainer.querySelector('[data-harp-source]');
    const keywordEl = harpContainer.querySelector('[data-harp-keyword]');
    const stageEl = harpContainer.querySelector('[data-harp-stage]');
    const crosshairEl = harpContainer.querySelector('[data-harp-crosshair]');
    const barEls = Array.from(harpContainer.querySelectorAll('.harp-bar'));
    const legendBtns = Array.from(harpContainer.querySelectorAll('.harp-axis__item'));

    let activeIdx = -1;
    let hoveredTaxFilter = null;

    function updateReadout(bar) {
      if (!bar) return;
      catEl.style.color = bar.color;
      classEl.textContent = bar.taxonomyName;
      countEl.textContent = fmtNum(bar.count);
      unitEl.textContent = `SIGNAL WEIGHT · ${fmtNum(bar.classTotal)} IN CLASS`;
      shareEl.textContent = `${Number(bar.classShare || 0).toFixed(1)}%`;
      sourceEl.textContent = bar.source || 'CORPUS';
      keywordEl.textContent = bar.keyword || '—';
    }

    function applyResonance(centerIdx, relX) {
      const clamped = Math.max(0, Math.min(spectralBars.length - 1, centerIdx));
      const bar = spectralBars[clamped];
      if (!bar) return;

      if (clamped !== activeIdx) {
        activeIdx = clamped;
        updateReadout(bar);

        for (let i = 0; i < barEls.length; i++) {
          const el = barEls[i];
          const dist = Math.abs(i - clamped);
          const prox = dist <= 5 ? Math.exp(-(dist * dist) / 5.5) : 0;
          el.classList.toggle('is-active', dist === 0);
          el.classList.toggle(
            'is-dimmed',
            hoveredTaxFilter !== null && Number(el.dataset.taxId) !== hoveredTaxFilter
          );
          el.style.setProperty('--bar-proximity', prox.toFixed(3));
          el.style.setProperty('--bar-boost', `${(prox * 11).toFixed(1)}%`);
        }

        for (let i = 0; i < legendBtns.length; i++) {
          legendBtns[i].classList.toggle(
            'is-active',
            Number(legendBtns[i].dataset.legendTax) === bar.taxonomyId
          );
        }
      }

      const rect = stageEl.getBoundingClientRect();
      const px =
        relX !== null
          ? Math.max(0, Math.min(rect.width, relX))
          : ((clamped + 0.5) / spectralBars.length) * rect.width;
      stageEl.classList.add('is-scrubbing');
      crosshairEl.style.transform = `translate3d(${px.toFixed(1)}px, 0, 0)`;
    }

    function clearHarpState() {
      activeIdx = -1;
      stageEl.classList.remove('is-scrubbing');
      for (let i = 0; i < barEls.length; i++) {
        const el = barEls[i];
        el.classList.remove('is-active');
        if (hoveredTaxFilter === null) {
          el.classList.remove('is-dimmed');
        }
        el.style.setProperty('--bar-proximity', '0');
        el.style.setProperty('--bar-boost', '0%');
      }
      for (let i = 0; i < legendBtns.length; i++) {
        legendBtns[i].classList.toggle(
          'is-active',
          hoveredTaxFilter !== null &&
            Number(legendBtns[i].dataset.legendTax) === hoveredTaxFilter
        );
      }
    }

    function sweepAtClientX(clientX) {
      const rect = stageEl.getBoundingClientRect();
      if (rect.width <= 0) return;
      const relX = Math.max(0, Math.min(rect.width - 0.01, clientX - rect.left));
      const idx = Math.floor((relX / rect.width) * spectralBars.length);
      applyResonance(idx, relX);
    }

    const onStagePointerMove = (e) => sweepAtClientX(e.clientX);
    const onStageTouchMove = (e) => {
      if (e.touches && e.touches.length > 0) {
        sweepAtClientX(e.touches[0].clientX);
      }
    };
    const onStageLeave = () => clearHarpState();

    const onStageClick = (e) => {
      const rect = stageEl.getBoundingClientRect();
      let idx = activeIdx;
      if (idx < 0 && rect.width > 0) {
        const relX = Math.max(0, Math.min(rect.width - 0.01, e.clientX - rect.left));
        idx = Math.floor((relX / rect.width) * spectralBars.length);
      }
      const bar = spectralBars[idx];
      if (bar && typeof onFilterTaxonomy === 'function') {
        onFilterTaxonomy(bar);
      }
    };

    const onStageFocusIn = (e) => {
      const btn = e.target.closest('.harp-bar');
      if (!btn) return;
      const idx = Number(btn.dataset.barIdx);
      if (!Number.isNaN(idx)) applyResonance(idx, null);
    };

    const legendEl = harpContainer.querySelector('[data-harp-legend]');
    const onLegendOver = (e) => {
      const btn = e.target.closest('.harp-axis__item');
      if (!btn) return;
      const tid = Number(btn.dataset.legendTax);
      const firstIdx = Number(btn.dataset.firstBar);
      hoveredTaxFilter = tid;
      for (let i = 0; i < barEls.length; i++) {
        barEls[i].classList.toggle('is-dimmed', Number(barEls[i].dataset.taxId) !== tid);
      }
      if (!Number.isNaN(firstIdx)) applyResonance(firstIdx, null);
    };

    const onLegendLeave = () => {
      hoveredTaxFilter = null;
      clearHarpState();
    };

    const onLegendClick = (e) => {
      const btn = e.target.closest('.harp-axis__item');
      if (!btn) return;
      const firstIdx = Number(btn.dataset.firstBar);
      const bar = spectralBars[firstIdx];
      if (bar && typeof onFilterTaxonomy === 'function') {
        onFilterTaxonomy({ ...bar, focusNodeId: '' });
      }
    };

    stageEl.addEventListener('pointermove', onStagePointerMove);
    stageEl.addEventListener('touchmove', onStageTouchMove, { passive: true });
    stageEl.addEventListener('pointerleave', onStageLeave);
    stageEl.addEventListener('click', onStageClick);
    stageEl.addEventListener('focusin', onStageFocusIn);
    legendEl.addEventListener('pointerover', onLegendOver);
    legendEl.addEventListener('pointerleave', onLegendLeave);
    legendEl.addEventListener('click', onLegendClick);

    // Subtle staggered entrance animation on reveal
    function revealBars() {
      for (let i = 0; i < barEls.length; i++) {
        barEls[i].classList.remove('is-entering');
      }
    }

    let io = null;
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              revealBars();
              io.disconnect();
              break;
            }
          }
        },
        { threshold: 0.12 }
      );
      io.observe(harpContainer);
    } else {
      revealBars();
    }

    cleanups.push(() => {
      if (io) io.disconnect();
      stageEl.removeEventListener('pointermove', onStagePointerMove);
      stageEl.removeEventListener('touchmove', onStageTouchMove);
      stageEl.removeEventListener('pointerleave', onStageLeave);
      stageEl.removeEventListener('click', onStageClick);
      stageEl.removeEventListener('focusin', onStageFocusIn);
      legendEl.removeEventListener('pointerover', onLegendOver);
      legendEl.removeEventListener('pointerleave', onLegendLeave);
      legendEl.removeEventListener('click', onLegendClick);
    });
  }

  function setTheme(theme) {
    currentTheme = theme === 'light' ? 'light' : 'dark';
    if (narrativeContainer) narrativeContainer.dataset.theme = currentTheme;
    if (platformsContainer) platformsContainer.dataset.theme = currentTheme;
    if (harpContainer) harpContainer.dataset.theme = currentTheme;
    if (previewEl) previewEl.dataset.theme = currentTheme;
  }

  function destroy() {
    for (let i = 0; i < cleanups.length; i++) {
      cleanups[i]();
    }
    cleanups.length = 0;
  }

  return {
    setTheme,
    destroy,
  };
}
