/**
 * AXIOM — Dual-Theme Liquid-Drop Transition Engine
 * Implements a circular liquid-drop wave ripple transition,
 * combining the native View Transitions API with a custom organic refractive
 * canvas pulse over 900ms on cubic-bezier(0.65, 0.04, 0.4, 1).
 */

const STORAGE_KEY = 'axiom-theme';
const DURATION_MS = 900;
const EASING_CSS = 'cubic-bezier(0.65, 0.04, 0.4, 1)';

const THEME_META = {
  dark: {
    bg: '#050508',
    ringPrimary: 'rgba(167, 139, 250, 0.72)',
    ringSecondary: 'rgba(230, 194, 128, 0.42)',
    ringGlow: 'rgba(167, 139, 250, 0.25)',
  },
  light: {
    bg: '#f6f3ee',
    ringPrimary: 'rgba(91, 63, 214, 0.62)',
    ringSecondary: 'rgba(154, 107, 36, 0.42)',
    ringGlow: 'rgba(91, 63, 214, 0.18)',
  },
};

/**
 * Exact solver for CSS cubic-bezier(x1, y1, x2, y2)
 */
function createCubicBezier(x1, y1, x2, y2) {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;

  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;

  const sampleX = (t) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t) => ((ay * t + by) * t + cy) * t;
  const sampleDerivX = (t) => (3 * ax * t + 2 * bx) * t + cx;

  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i++) {
      const err = sampleX(t) - x;
      if (Math.abs(err) < 1e-6) break;
      const d = sampleDerivX(t);
      if (Math.abs(d) < 1e-6) break;
      t -= err / d;
    }
    return sampleY(Math.min(1, Math.max(0, t)));
  };
}

const liquidEase = createCubicBezier(0.65, 0.04, 0.4, 1);

function prefersReducedMotion() {
  return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function readStoredTheme() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // Ignore storage access errors in restricted environments
  }
  const attr = document.documentElement.dataset.theme;
  return attr === 'light' ? 'light' : 'dark';
}

function saveStoredTheme(theme) {
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Ignore storage access errors
  }
}

function updateThemeColorMeta(theme) {
  let meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.appendChild(meta);
  }
  meta.content = THEME_META[theme]?.bg || THEME_META.dark.bg;
}

function updateToggleButtons(theme) {
  const nextLabel = theme === 'dark' ? 'Switch to light gallery theme' : 'Switch to dark obsidian theme';
  const toggles = document.querySelectorAll('#theme-toggle, [data-theme-toggle]');
  toggles.forEach((btn) => {
    btn.setAttribute('aria-label', nextLabel);
    btn.setAttribute('title', nextLabel);
    btn.setAttribute('aria-pressed', theme === 'light' ? 'true' : 'false');
    const labelSpan = btn.querySelector('.dock-btn__label');
    if (labelSpan) {
      labelSpan.textContent = theme === 'dark' ? 'Light' : 'Dark';
    }
  });
}

function ensureRippleCanvas() {
  let canvas = document.getElementById('theme-ripple-canvas');
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'theme-ripple-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
  }
  return canvas;
}

function getOriginFromEvent(e) {
  if (e && e.currentTarget && typeof e.currentTarget.getBoundingClientRect === 'function') {
    const r = e.currentTarget.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.5 };
    }
  }
  if (e && typeof e.clientX === 'number' && typeof e.clientY === 'number' && (e.clientX || e.clientY)) {
    return { x: e.clientX, y: e.clientY };
  }
  const btn = document.getElementById('theme-toggle');
  if (btn) {
    const r = btn.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.5 };
    }
  }
  return { x: window.innerWidth - 42, y: 34 };
}

/**
 * Draw the undulating 3-lobe organic liquid wave ring pulse on #theme-ripple-canvas.
 * When `fillDrop` is true (fallback without View Transitions), also paints the
 * expanding theme fill behind the refractive meniscus.
 */
function runLiquidWaveCanvas({ originX, originY, maxRadius, nextTheme, fillDrop, onMidpoint }) {
  const canvas = ensureRippleCanvas();
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    if (onMidpoint) onMidpoint();
    return Promise.resolve();
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = window.innerWidth;
  const H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  canvas.classList.add('is-active');

  const palette = THEME_META[nextTheme] || THEME_META.dark;
  const startTime = performance.now();
  const segments = 96;
  let midpointFired = false;

  return new Promise((resolve) => {
    function drawOrganicPath(radius, e, phaseOffset) {
      const wobble = 0.045 * (1 - e);
      ctx.beginPath();
      for (let i = 0; i <= segments; i++) {
        const theta = (i / segments) * Math.PI * 2;
        const mod = 1 + wobble * Math.sin(3 * theta + phaseOffset);
        const r = Math.max(0.5, radius * mod);
        const px = originX + Math.cos(theta) * r;
        const py = originY + Math.sin(theta) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }

    function frame(now) {
      const raw = Math.min(1, (now - startTime) / DURATION_MS);
      const e = liquidEase(raw);
      const radius = e * maxRadius;
      const phase = raw * 2.4;

      ctx.clearRect(0, 0, W, H);

      if (fillDrop) {
        if (!midpointFired && raw >= 0.58) {
          midpointFired = true;
          if (onMidpoint) onMidpoint();
        }
        // Fade out the painted drop smoothly after DOM swap commits
        const fillAlpha = raw < 0.58 ? 0.96 : Math.max(0, 1 - (raw - 0.58) / 0.42);
        ctx.save();
        ctx.globalAlpha = fillAlpha;
        drawOrganicPath(radius, e, phase);
        ctx.fillStyle = palette.bg;
        ctx.fill();
        ctx.restore();
      }

      // Outer refractive dispersion halo
      const ringAlpha = Math.sin(raw * Math.PI) * (1 - raw * 0.25);
      if (ringAlpha > 0.005 && radius > 2) {
        ctx.save();
        ctx.globalAlpha = ringAlpha;

        // Soft trailing wave ring
        drawOrganicPath(radius * 0.988, e, phase - 0.35);
        ctx.strokeStyle = palette.ringSecondary;
        ctx.lineWidth = Math.max(1.5, 10 * (1 - e));
        ctx.stroke();

        // Crisp luminous meniscus rim
        drawOrganicPath(radius, e, phase);
        ctx.strokeStyle = palette.ringPrimary;
        ctx.lineWidth = Math.max(1.2, 3.2 * (1 - e * 0.65));
        ctx.shadowColor = palette.ringGlow;
        ctx.shadowBlur = 18;
        ctx.stroke();

        ctx.restore();
      }

      if (raw < 1) {
        requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, W, H);
        canvas.classList.remove('is-active');
        resolve();
      }
    }

    requestAnimationFrame(frame);
  });
}

export function initThemeEngine({ onThemeChange } = {}) {
  let currentTheme = readStoredTheme();
  let isTransitioning = false;

  function applyThemeImmediate(next) {
    currentTheme = next === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = currentTheme;
    saveStoredTheme(currentTheme);
    updateThemeColorMeta(currentTheme);
    updateToggleButtons(currentTheme);

    if (typeof onThemeChange === 'function') {
      try {
        onThemeChange(currentTheme);
      } catch (err) {
        console.error('[AXIOM theme] onThemeChange error:', err);
      }
    }

    window.dispatchEvent(
      new CustomEvent('axiom:theme', {
        detail: { theme: currentTheme },
      }),
    );
  }

  // Apply initial theme on boot without ripple
  applyThemeImmediate(currentTheme);

  async function setTheme(next, originX, originY) {
    const normalized = next === 'light' ? 'light' : 'dark';
    if (normalized === currentTheme || isTransitioning) {
      return currentTheme;
    }

    if (prefersReducedMotion()) {
      applyThemeImmediate(normalized);
      return currentTheme;
    }

    isTransitioning = true;

    const W = window.innerWidth;
    const H = window.innerHeight;
    const ox = typeof originX === 'number' && Number.isFinite(originX) ? originX : W - 42;
    const oy = typeof originY === 'number' && Number.isFinite(originY) ? originY : 34;
    const maxRadius = Math.hypot(Math.max(ox, W - ox), Math.max(oy, H - oy)) * 1.12 + 14;

    const supportsVT = typeof document.startViewTransition === 'function';

    try {
      if (supportsVT) {
        const vt = document.startViewTransition(() => {
          applyThemeImmediate(normalized);
        });

        await vt.ready;

        const clipAnim = document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${ox}px ${oy}px)`,
              `circle(${maxRadius}px at ${ox}px ${oy}px)`,
            ],
          },
          {
            duration: DURATION_MS,
            easing: EASING_CSS,
            pseudoElement: '::view-transition-new(root)',
          },
        );

        const canvasPulse = runLiquidWaveCanvas({
          originX: ox,
          originY: oy,
          maxRadius,
          nextTheme: normalized,
          fillDrop: false,
        });

        await Promise.allSettled([clipAnim.finished, canvasPulse, vt.finished]);
      } else {
        await runLiquidWaveCanvas({
          originX: ox,
          originY: oy,
          maxRadius,
          nextTheme: normalized,
          fillDrop: true,
          onMidpoint: () => applyThemeImmediate(normalized),
        });
      }
    } catch {
      // Ensure theme always lands cleanly even if ViewTransition was aborted
      if (currentTheme !== normalized) {
        applyThemeImmediate(normalized);
      }
    } finally {
      isTransitioning = false;
    }

    return currentTheme;
  }

  function toggle(e) {
    const next = currentTheme === 'dark' ? 'light' : 'dark';
    const { x, y } = getOriginFromEvent(e);
    return setTheme(next, x, y);
  }

  function getTheme() {
    return currentTheme;
  }

  // Auto-bind top-nav #theme-toggle if present and not already bound
  const headerToggle = document.getElementById('theme-toggle');
  if (headerToggle && !headerToggle.dataset.axiomThemeBound) {
    headerToggle.dataset.axiomThemeBound = 'true';
    headerToggle.addEventListener('click', (e) => {
      e.preventDefault();
      toggle(e);
    });
  }

  return {
    toggle,
    setTheme,
    getTheme,
  };
}
