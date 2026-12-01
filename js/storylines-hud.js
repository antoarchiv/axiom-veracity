const ACTS = [
  ["act-hero", "Nexus"],
  ["act-sphere", "Sphere"],
  ["act-ribbon", "Ribbon"],
  ["act-ring", "Forensics"],
  ["act-anatomy", "Anatomy"],
];

const HUD_STYLES = `
  .axiom-hud {
    --hud-surface: var(--surface, var(--bg-surface, var(--bg)));
    --hud-glass: color-mix(in srgb, var(--hud-surface) 90%, transparent);
    color: var(--ink);
    font: 0.75rem/1.5 var(--font-mono, ui-monospace, monospace);
  }
  .axiom-hud [hidden] { display: none; }
  .axiom-hud :is(button, input) { font: inherit; }
  .axiom-hud :is(button, input):focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  .axiom-hud button { cursor: pointer; }
  .axiom-hud button:disabled { cursor: default; opacity: 0.45; }
  .axiom-hud .hud-dock {
    position: fixed;
    z-index: 90;
    inset-inline-start: max(1rem, env(safe-area-inset-left));
    inset-block-end: max(1rem, env(safe-area-inset-bottom));
    display: grid;
    justify-items: start;
    gap: 0.55rem;
    width: min(25rem, calc(100vw - 2rem));
    pointer-events: none;
  }
  .axiom-hud .hud-dock > * { pointer-events: auto; }
  .axiom-hud .hud-actions { display: flex; flex-wrap: wrap; gap: 0.45rem; }
  .axiom-hud .hud-glass {
    color: var(--ink);
    border: 1px solid var(--line-strong, var(--line));
    background: var(--hud-surface);
    background: var(--hud-glass);
    backdrop-filter: blur(20px) saturate(145%);
    box-shadow: 0 12px 35px rgb(0 0 0 / 16%), inset 0 1px var(--line);
  }
  .axiom-hud .hud-pill {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 2.5rem;
    padding: 0.4rem 0.75rem;
    border-radius: 999px;
  }
  .axiom-hud .hud-pill:is(:hover, [aria-expanded="true"]) { border-color: var(--accent); }
  .axiom-hud .hud-signal {
    width: 0.42rem;
    aspect-ratio: 1;
    border-radius: 50%;
    background: var(--accent-gold);
  }
  .axiom-hud kbd {
    flex: none;
    padding: 0.06rem 0.35rem;
    border: 1px solid var(--line);
    border-radius: 0.25rem;
    color: var(--ink-soft, var(--ink));
    font: inherit;
    white-space: nowrap;
  }
  .axiom-hud .hud-card {
    width: 100%;
    max-height: 45vh;
    overflow: auto;
    border-radius: 0.9rem;
    padding: 0.95rem 1rem;
  }
  .axiom-hud .hud-card-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.75rem;
  }
  .axiom-hud .hud-label {
    color: var(--accent);
    font-size: 0.68rem;
    font-weight: 600;
    letter-spacing: 0.095em;
    text-transform: uppercase;
  }
  .axiom-hud .hud-story-name {
    color: var(--ink-soft, var(--ink));
    font-size: 0.68rem;
  }
  .axiom-hud .hud-progress {
    display: flex;
    gap: 0.35rem;
    list-style: none;
    flex: none;
  }
  .axiom-hud .hud-progress li {
    width: 0.42rem;
    aspect-ratio: 1;
    border: 1px solid var(--line-strong, var(--line));
    border-radius: 50%;
  }
  .axiom-hud .hud-progress .hud-complete { background: var(--accent); border-color: var(--accent); }
  .axiom-hud .hud-progress [aria-current="step"] {
    background: var(--accent-gold);
    border-color: var(--accent-gold);
    outline: 1px solid var(--accent-gold);
    outline-offset: 2px;
  }
  .axiom-hud .hud-step, .axiom-hud .hud-row-list { margin-top: 0.65rem; }
  .axiom-hud .hud-step-title {
    margin: 0.15rem 0 0.35rem;
    font: 400 clamp(1.35rem, 4vw, 1.8rem)/1.05 var(--font-serif, Georgia, serif);
  }
  .axiom-hud .hud-step-body {
    color: var(--ink-soft, var(--ink));
    font: 0.85rem/1.45 var(--font-sans, system-ui, sans-serif);
  }
  .axiom-hud .hud-tour-actions { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-top: 0.75rem; }
  .axiom-hud .hud-control {
    padding: 0.35rem 0.55rem;
    border: 1px solid var(--line);
    border-radius: 0.35rem;
    color: inherit;
    background: transparent;
  }
  .axiom-hud .hud-control:not(:disabled):hover { border-color: var(--accent); }
  .axiom-hud .hud-primary { color: var(--bg); background: var(--accent); border-color: var(--accent); }
  .axiom-hud .hud-exit { margin-inline-start: auto; }
  .axiom-hud .hud-row-list { list-style: none; }
  .axiom-hud .hud-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.65rem;
    width: 100%;
    min-height: 2.35rem;
    padding: 0.45rem 0.55rem;
    text-align: start;
    color: inherit;
    background: transparent;
    border: 1px solid transparent;
    border-radius: 0.35rem;
  }
  .axiom-hud .hud-row:is(:hover, :focus-visible) {
    background: color-mix(in srgb, var(--accent) 10%, transparent);
    border-color: var(--line);
  }
  .axiom-hud .hud-row small {
    display: block;
    margin-top: 0.15rem;
    color: var(--ink-soft, var(--ink));
    font-size: 0.67rem;
  }
  .axiom-hud .hud-palette {
    position: fixed;
    inset: 0;
    width: min(34rem, calc(100vw - 2rem));
    max-height: min(38rem, calc(100dvh - 2rem));
    margin: auto;
    padding: 0;
    border-radius: 0.85rem;
    overflow: auto;
    overscroll-behavior: contain;
    cursor: auto;
  }
  .axiom-hud .hud-palette::backdrop {
    background: rgb(5 5 8 / 52%);
    backdrop-filter: blur(5px);
  }
  .axiom-hud .hud-palette-head, .axiom-hud .hud-palette-foot {
    padding: 0.8rem 1rem;
  }
  .axiom-hud .hud-palette-head { border-bottom: 1px solid var(--line); }
  .axiom-hud .hud-palette h2 { font: inherit; font-weight: 700; }
  .axiom-hud .hud-palette-list { padding: 0 0.55rem 0.55rem; }
  .axiom-hud .hud-field {
    display: block;
    width: 100%;
    margin-top: 0.55rem;
    padding: 0.55rem 0.65rem;
    border: 1px solid var(--line-strong, var(--line));
    border-radius: 0.35rem;
    background: var(--bg);
    color: var(--ink);
  }
  .axiom-hud .hud-palette-foot {
    border-top: 1px solid var(--line);
    color: var(--ink-soft, var(--ink));
  }
  .axiom-hud .hud-status:not(:empty) { margin-top: 0.45rem; color: var(--accent); }
  .axiom-hud .hud-empty { padding: 0.5rem 1rem; color: var(--ink-soft, var(--ink)); }
  @media (max-width: 62rem) {
    .axiom-hud .hud-dock { inset-block-end: max(4.5rem, calc(env(safe-area-inset-bottom) + 3.5rem)); }
  }
  @media (max-width: 40rem) {
    .axiom-hud .hud-dock[data-touring] {
      inset-block: max(4.5rem, calc(env(safe-area-inset-top) + 3.5rem)) auto;
      inset-inline: 1rem;
      margin-inline: auto;
    }
  }
`;

export function initStorylinesHud(rootEl, {
  storylines = [],
  manifest,
  onFocusNode,
  onJumpSection,
  onOpenWorkbench,
  onToggleTheme,
} = {}) {
  const document = rootEl.ownerDocument;
  const window = document.defaultView;
  const stories = storylines.filter((story) => story.steps?.length);
  const platform = window.navigator.userAgentData?.platform ?? window.navigator.platform;
  const paletteShortcut = /Mac|iPhone|iPad/.test(platform) ? "⌘ K" : "Ctrl K";
  const hud = document.createElement("div");
  hud.className = "axiom-hud";
  hud.innerHTML = `
    <style>${HUD_STYLES}</style>
    <div class="hud-dock">
      <section class="hud-card hud-glass" id="axiom-storyline-drawer" aria-labelledby="axiom-storyline-title" hidden>
        <h2 class="hud-label" id="axiom-storyline-title">Forensic storylines</h2>
        <ul class="hud-row-list"></ul>
      </section>
      <section class="hud-card hud-glass hud-tour" aria-label="Guided forensic tour" hidden>
        <div class="hud-card-head">
          <p class="hud-story-name"></p>
          <ol class="hud-progress" aria-label="Tour progress"></ol>
        </div>
        <div class="hud-step" aria-live="polite" aria-atomic="true">
          <p class="hud-label"></p>
          <h2 class="hud-step-title" tabindex="-1"></h2>
          <p class="hud-step-body"></p>
        </div>
        <p class="hud-status hud-tour-status" role="status"></p>
        <div class="hud-tour-actions">
          <button type="button" class="hud-control hud-prev">Prev</button>
          <button type="button" class="hud-control hud-primary hud-next">Next Step →</button>
          <button type="button" class="hud-control hud-exit">Exit Tour</button>
        </div>
      </section>
      <div class="hud-actions">
        <button type="button" class="hud-pill hud-glass hud-story-trigger" aria-expanded="false" aria-controls="axiom-storyline-drawer">
          <span class="hud-signal" aria-hidden="true"></span>Forensic storylines
        </button>
        <button type="button" class="hud-pill hud-glass hud-palette-trigger" aria-haspopup="dialog" aria-keyshortcuts="Meta+K Control+K ?">
          Commands <kbd aria-hidden="true">${paletteShortcut}</kbd>
        </button>
      </div>
    </div>
    <dialog class="hud-palette hud-glass" aria-labelledby="axiom-command-title">
      <div class="hud-palette-head">
        <div class="hud-card-head">
          <h2 id="axiom-command-title">Command palette</h2>
          <button type="button" class="hud-control hud-palette-close" aria-label="Close command palette">Esc ×</button>
        </div>
        <input type="search" class="hud-field hud-search" aria-label="Filter commands" placeholder="Search commands…" autocomplete="off" spellcheck="false">
      </div>
      <ul class="hud-row-list hud-palette-list" aria-label="Available commands"></ul>
      <p class="hud-empty" role="status" hidden>No matching commands.</p>
      <div class="hud-palette-foot">
        <span><kbd>↑</kbd> <kbd>↓</kbd> Navigate <kbd>Enter</kbd> Run <kbd>?</kbd> Open palette</span>
        <p class="hud-status hud-share-status" role="status"></p>
        <input type="text" class="hud-field hud-share-url" aria-label="Shareable node link" readonly hidden>
      </div>
    </dialog>
  `;
  rootEl.append(hud);

  const find = (selector) => hud.querySelector(selector);
  const dock = find(".hud-dock");
  const drawer = find("#axiom-storyline-drawer");
  const storyTrigger = find(".hud-story-trigger");
  const paletteTrigger = find(".hud-palette-trigger");
  const tour = find(".hud-tour");
  const storyName = find(".hud-story-name");
  const dots = find(".hud-progress");
  const kicker = find(".hud-step .hud-label");
  const heading = find(".hud-step-title");
  const narrative = find(".hud-step-body");
  const previous = find(".hud-prev");
  const next = find(".hud-next");
  const tourStatus = find(".hud-tour-status");
  const palette = find(".hud-palette");
  const search = find(".hud-search");
  const commandList = find(".hud-palette-list");
  const noCommands = find(".hud-empty");
  const shareStatus = find(".hud-share-status");
  const shareField = find(".hud-share-url");

  let activeStep = null;
  let paletteOpener = null;
  let shareAttempt = 0;

  function setDrawerOpen(open) {
    if (!open && drawer.contains(document.activeElement)) storyTrigger.focus();
    drawer.hidden = !open;
    tour.hidden = open || activeStep === null;
    storyTrigger.setAttribute("aria-expanded", String(open));
  }

  function exitTour() {
    activeStep = null;
    if (tour.contains(document.activeElement)) storyTrigger.focus();
    tour.hidden = true;
    dock.removeAttribute("data-touring");
  }

  function showStep(story, index) {
    const current = { story, index };
    const step = story.steps[index];
    activeStep = current;
    tour.hidden = false;
    dock.setAttribute("data-touring", "");
    storyName.textContent = story.title;
    dots.setAttribute("aria-label", `Step ${index + 1} of ${story.steps.length}`);
    dots.replaceChildren(...story.steps.map((_, position) => {
      const dot = document.createElement("li");
      dot.setAttribute("aria-label", `Step ${position + 1}`);
      if (position === index) dot.setAttribute("aria-current", "step");
      if (position < index) dot.className = "hud-complete";
      return dot;
    }));
    kicker.textContent = step.kicker;
    heading.textContent = step.heading;
    narrative.textContent = step.body;
    if (index === 0 && document.activeElement === previous) next.focus();
    previous.disabled = index === 0;
    next.textContent = index === story.steps.length - 1 ? "Finish Tour" : "Next Step →";
    tourStatus.textContent = "";

    const focusStep = () => {
      if (activeStep === current) return onFocusNode?.(step.focusNodeId);
    };
    const reportFocusError = () => {
      if (activeStep === current) tourStatus.textContent = "The graph could not focus this step.";
    };
    try {
      const ready = onOpenWorkbench?.();
      const focused = ready?.then ? Promise.resolve(ready).then(focusStep) : focusStep();
      Promise.resolve(focused).catch(reportFocusError);
    } catch {
      reportFocusError();
    }
  }

  function startStoryline(id) {
    const story = stories.find((item) => item.id === id);
    if (!story) return;
    closePalette();
    setDrawerOpen(false);
    showStep(story, 0);
    heading.focus({ preventScroll: true });
  }

  function closePalette() {
    if (!palette.open) return;
    shareAttempt += 1;
    palette.close();
    paletteOpener?.focus({ preventScroll: true });
    paletteOpener = null;
  }

  function openCommandPalette() {
    if (palette.open) return;
    paletteOpener = document.activeElement;
    search.value = "";
    shareStatus.textContent = "";
    shareField.hidden = true;
    filterCommands();
    palette.showModal();
    search.focus();
  }

  function closeAll() {
    closePalette();
    setDrawerOpen(false);
    exitTour();
  }

  async function copyNodeLink() {
    const url = new URL(window.location.href);
    const nodeId = new URLSearchParams(url.hash.slice(1)).get("node")
      || activeStep?.story.steps[activeStep.index].focusNodeId
      || manifest?.platforms?.[0]?.focusNodeId
      || stories[0]?.steps[0].focusNodeId;
    if (!nodeId) {
      shareStatus.textContent = "No graph node is available to share.";
      return;
    }
    url.hash = `node=${encodeURIComponent(nodeId)}`;
    const attempt = ++shareAttempt;
    shareField.hidden = true;
    shareStatus.textContent = "";
    try {
      await window.navigator.clipboard.writeText(url.href);
      if (attempt === shareAttempt) shareStatus.textContent = `Link copied for ${nodeId}.`;
    } catch {
      if (attempt !== shareAttempt) return;
      shareStatus.textContent = "Copy the selected link to share this node.";
      shareField.value = url.href;
      shareField.hidden = false;
      shareField.focus();
      shareField.select();
    }
  }

  function addRow(list, label, action, { hint, subtitle } = {}) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    const text = document.createElement("span");
    button.type = "button";
    button.className = "hud-row";
    text.textContent = label;
    if (subtitle) {
      const detail = document.createElement("small");
      detail.textContent = subtitle;
      text.append(detail);
    }
    button.append(text);
    if (hint) {
      const key = document.createElement("kbd");
      key.textContent = hint;
      key.setAttribute("aria-hidden", "true");
      button.setAttribute("aria-keyshortcuts", hint);
      button.append(key);
    }
    button.addEventListener("click", action);
    item.append(button);
    list.append(item);
    return { item, button };
  }

  const storyList = drawer.querySelector("ul");
  for (const story of stories) {
    addRow(storyList, story.title, () => startStoryline(story.id), { subtitle: story.subtitle });
  }
  storyTrigger.hidden = stories.length === 0;

  const commands = [
    ...ACTS.map(([id, name], index) => ({
      label: `Act ${index + 1} · ${name}`,
      key: String(index + 1),
      run: () => onJumpSection?.(id),
    })),
    { label: "Open the 3D Knowledge Graph", key: "G", run: () => onOpenWorkbench?.() },
    { label: "Toggle Liquid Theme", key: "T", run: () => onToggleTheme?.() },
    ...stories.map((story) => ({
      label: story.title,
      searchText: `forensic storyline tour ${story.subtitle ?? ""}`,
      run: () => startStoryline(story.id),
    })),
    { label: "Copy shareable node link", searchText: "share deep link URL", run: copyNodeLink, keepOpen: true },
  ];
  const commandRows = commands.map((command) => ({
    ...addRow(commandList, command.label, () => runCommand(command), { hint: command.key }),
    searchText: `${command.label} ${command.searchText ?? ""} ${command.key ?? ""}`.toLowerCase(),
  }));
  const shortcuts = new Map(commands.filter((command) => command.key)
    .map((command) => [command.key.toLowerCase(), command]));

  function runCommand(command) {
    if (!command.keepOpen) closePalette();
    command.run();
  }

  function filterCommands() {
    const terms = search.value.toLowerCase().trim().split(/\s+/);
    for (const row of commandRows) {
      row.item.hidden = !terms.every((term) => row.searchText.includes(term));
    }
    noCommands.hidden = commandRows.some((row) => !row.item.hidden);
  }

  storyTrigger.addEventListener("click", () => {
    setDrawerOpen(drawer.hidden);
  });
  paletteTrigger.addEventListener("click", openCommandPalette);
  find(".hud-palette-close").addEventListener("click", closePalette);
  search.addEventListener("input", filterCommands);
  previous.addEventListener("click", () => {
    const { story, index } = activeStep;
    showStep(story, index - 1);
  });
  next.addEventListener("click", () => {
    const { story, index } = activeStep;
    if (index + 1 === story.steps.length) exitTour();
    else showStep(story, index + 1);
  });
  find(".hud-exit").addEventListener("click", exitTour);

  palette.addEventListener("cancel", (event) => {
    event.preventDefault();
    closePalette();
  });
  palette.addEventListener("click", (event) => {
    if (event.target !== palette) return;
    const bounds = palette.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right
      || event.clientY < bounds.top || event.clientY > bounds.bottom) closePalette();
  });
  palette.addEventListener("keydown", (event) => {
    if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    const buttons = commandRows.filter((row) => !row.item.hidden).map((row) => row.button);
    if (event.target === search && event.key === "Enter" && buttons.length) {
      event.preventDefault();
      buttons[0].click();
      return;
    }
    const index = buttons.indexOf(event.target);
    if ((event.target !== search && index === -1) || !["ArrowDown", "ArrowUp"].includes(event.key)) return;
    event.preventDefault();
    if (event.key === "ArrowDown") (buttons[index + 1] ?? search).focus();
    else if (event.target === search) buttons.at(-1)?.focus();
    else (buttons[index - 1] ?? search).focus();
  });

  window.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.isComposing || event.repeat || event.altKey) return;
    const key = event.key.toLowerCase();
    const modified = event.metaKey || event.ctrlKey;
    const target = event.target;
    const editing = target?.isContentEditable || target?.closest?.("input, textarea, select, [role='textbox']");
    if ((modified && key === "k") || (!modified && key === "?" && !editing)) {
      event.preventDefault();
      event.stopPropagation();
      if (palette.open) closePalette();
      else openCommandPalette();
      return;
    }
    if (key === "escape" && (palette.open || !drawer.hidden)) {
      event.preventDefault();
      event.stopPropagation();
      if (palette.open) closePalette();
      else setDrawerOpen(false);
      return;
    }
    const command = shortcuts.get(key);
    if (modified || event.shiftKey || editing || !command) return;
    event.preventDefault();
    event.stopPropagation();
    runCommand(command);
  }, { capture: true });

  return { startStoryline, openCommandPalette, closeAll };
}
