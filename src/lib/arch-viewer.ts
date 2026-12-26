// Interactive controller for EdgeFetch architecture diagrams:
// - Animations start paused by default; users opt in per diagram or page-wide.
// - Syncs SVG data-theme with Starlight's light/dark toggle.
// - Provides a full-viewport <dialog> zoom & pan lightbox with keyboard navigation.

const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

interface CardState {
  el: HTMLElement;
  svg: SVGSVGElement | null;
  prefix: string;
  num: string;
  title: string;
  summary: string;
  rawHref: string;
  pauseBtn: HTMLButtonElement | null;
  onScreen: boolean;
  userPaused: boolean;
}

const cards: CardState[] = [];
let globalPaused = true;

function currentTheme(): 'light' | 'dark' {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

function setSvgMotion(svg: SVGSVGElement | null, paused: boolean) {
  if (!svg) return;
  svg.dataset.theme = currentTheme();
  svg.classList.toggle('animate-flow', !paused);
  try {
    if (paused) {
      svg.pauseAnimations();
    } else {
      svg.unpauseAnimations();
      svg.querySelectorAll<SVGAnimationElement>('animateMotion[begin="indefinite"]').forEach((el) => {
        if (!el.dataset.efStarted) {
          el.dataset.efStarted = '1';
          el.beginElement();
        }
      });
    }
  } catch {
    // Some non-DOM SVG shims may not implement pauseAnimations/beginElement.
  }
}

function syncCard(card: CardState) {
  const paused = calm.matches || globalPaused || card.userPaused || !card.onScreen;
  card.el.classList.toggle('is-paused', paused);
  setSvgMotion(card.svg, paused);
  if (card.pauseBtn) {
    card.pauseBtn.hidden = calm.matches;
    const manualPaused = globalPaused || card.userPaused;
    card.pauseBtn.textContent = manualPaused ? 'Animate flow' : 'Pause';
    card.pauseBtn.setAttribute('aria-pressed', String(manualPaused));
  }
}

function syncGlobalButtons() {
  document.querySelectorAll<HTMLButtonElement>('[data-arch-pause-all]').forEach((btn) => {
    btn.hidden = calm.matches;
    btn.textContent = globalPaused ? 'Animate all flow' : 'Pause all flow';
    btn.setAttribute('aria-pressed', String(globalPaused));
  });
}

// --- Shared full-screen zoom & pan lightbox ---
let dialogEl: HTMLDialogElement | null = null;
let activeIndex = -1;
let modalZoom = 0; // 0 = Fit to viewport, otherwise percentage scale (e.g., 1, 1.5, 2)
let modalPaused = false;
let modalSvg: SVGSVGElement | null = null;
let naturalW = 1920;
let naturalH = 1100;

function ensureDialog(): HTMLDialogElement {
  if (dialogEl) return dialogEl;
  const dlg = document.createElement('dialog');
  dlg.className = 'ef-arch-dialog';
  dlg.setAttribute('aria-label', 'Interactive architecture diagram viewer');
  dlg.innerHTML = `
    <div class="ef-arch-dlg__bar">
      <div class="ef-arch-dlg__id">
        <div class="ef-arch-dlg__nav" data-dlg-nav>
          <button type="button" class="ef-arch-btn" data-dlg-prev aria-label="Previous diagram" title="Previous diagram (←)">← Prev</button>
          <button type="button" class="ef-arch-btn" data-dlg-next aria-label="Next diagram" title="Next diagram (→)">Next →</button>
        </div>
        <span class="ef-arch-badge" data-dlg-num>01</span>
        <div class="ef-arch-dlg__titles">
          <strong data-dlg-title></strong>
          <span data-dlg-summary></span>
        </div>
      </div>
      <div class="ef-arch-dlg__tools">
        <div class="ef-arch-zoom-group" role="group" aria-label="Zoom controls">
          <button type="button" class="ef-arch-btn" data-dlg-zoom-out title="Zoom out (-)">−</button>
          <button type="button" class="ef-arch-btn" data-dlg-zoom="0" title="Fit to window (0)">Fit</button>
          <button type="button" class="ef-arch-btn" data-dlg-zoom="1" title="100% native size">100%</button>
          <button type="button" class="ef-arch-btn" data-dlg-zoom="1.5" title="150% zoom">150%</button>
          <button type="button" class="ef-arch-btn" data-dlg-zoom="2" title="200% zoom">200%</button>
          <button type="button" class="ef-arch-btn" data-dlg-zoom-in title="Zoom in (+)">+</button>
        </div>
        <button type="button" class="ef-arch-btn" data-dlg-pause title="Pause or play motion (Space)">Pause</button>
        <a class="ef-arch-btn" data-dlg-raw target="_blank" rel="noopener">Raw SVG ↗</a>
        <button type="button" class="ef-arch-btn ef-arch-btn--close" data-dlg-close aria-label="Close viewer" title="Close (Esc)">✕ Close</button>
      </div>
    </div>
    <div class="ef-arch-dlg__viewport" data-dlg-viewport>
      <div class="ef-arch-dlg__canvas" data-dlg-canvas></div>
    </div>
    <div class="ef-arch-dlg__foot">
      <span>Drag to pan when zoomed · Ctrl+scroll to zoom · ← / → switch diagrams · Space animate/pause · Esc close</span>
      <span class="ef-arch-dlg__scale" data-dlg-scale>Fit</span>
    </div>
  `;
  document.body.appendChild(dlg);
  dialogEl = dlg;

  const viewport = dlg.querySelector<HTMLElement>('[data-dlg-viewport]')!;

  dlg.querySelector<HTMLButtonElement>('[data-dlg-close]')!.addEventListener('click', () => dlg.close());
  dlg.querySelector<HTMLButtonElement>('[data-dlg-prev]')!.addEventListener('click', () => stepBlueprint(-1));
  dlg.querySelector<HTMLButtonElement>('[data-dlg-next]')!.addEventListener('click', () => stepBlueprint(1));
  dlg.querySelector<HTMLButtonElement>('[data-dlg-pause]')!.addEventListener('click', () => {
    modalPaused = !modalPaused;
    syncModalMotion();
  });
  dlg.querySelectorAll<HTMLButtonElement>('[data-dlg-zoom]').forEach((btn) => {
    btn.addEventListener('click', () => applyModalZoom(Number(btn.dataset.dlgZoom)));
  });
  dlg.querySelector<HTMLButtonElement>('[data-dlg-zoom-in]')!.addEventListener('click', () => nudgeZoom(0.25));
  dlg.querySelector<HTMLButtonElement>('[data-dlg-zoom-out]')!.addEventListener('click', () => nudgeZoom(-0.25));

  // Click backdrop outside dialog box closes it.
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) dlg.close();
  });

  // Keyboard navigation while modal is open.
  dlg.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      stepBlueprint(-1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      stepBlueprint(1);
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      nudgeZoom(0.25);
    } else if (e.key === '-') {
      e.preventDefault();
      nudgeZoom(-0.25);
    } else if (e.key === '0') {
      e.preventDefault();
      applyModalZoom(0);
    } else if (e.key === ' ') {
      const target = e.target as HTMLElement | null;
      if (!target || (target.tagName !== 'BUTTON' && target.tagName !== 'A')) {
        e.preventDefault();
        modalPaused = !modalPaused;
        syncModalMotion();
      }
    }
  });

  // Ctrl/Cmd + wheel zoom inside viewport.
  viewport.addEventListener(
    'wheel',
    (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      nudgeZoom(e.deltaY < 0 ? 0.2 : -0.2);
    },
    { passive: false },
  );

  // Drag-to-pan inside viewport when zoomed.
  let dragging = false;
  let startX = 0;
  let startY = 0;
  let startScrollLeft = 0;
  let startScrollTop = 0;

  viewport.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || modalZoom === 0) return;
    dragging = true;
    startX = e.clientX;
    startY = e.clientY;
    startScrollLeft = viewport.scrollLeft;
    startScrollTop = viewport.scrollTop;
    viewport.classList.add('is-dragging');
    viewport.setPointerCapture(e.pointerId);
  });
  viewport.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    viewport.scrollLeft = startScrollLeft - (e.clientX - startX);
    viewport.scrollTop = startScrollTop - (e.clientY - startY);
  });
  const endDrag = () => {
    dragging = false;
    viewport.classList.remove('is-dragging');
  };
  viewport.addEventListener('pointerup', endDrag);
  viewport.addEventListener('pointercancel', endDrag);

  // Recompute Fit scale cleanly if the viewport resizes while the modal is open.
  window.addEventListener('resize', () => {
    if (dialogEl?.open && modalZoom === 0) applyModalZoom(0);
  });

  dlg.addEventListener('close', () => {
    const canvas = dlg.querySelector<HTMLElement>('[data-dlg-canvas]');
    if (canvas) canvas.innerHTML = '';
    modalSvg = null;
  });

  return dlg;
}

function syncModalMotion() {
  if (!dialogEl) return;
  const paused = calm.matches || modalPaused;
  dialogEl.classList.toggle('is-paused', paused);
  setSvgMotion(modalSvg, paused);
  const btn = dialogEl.querySelector<HTMLButtonElement>('[data-dlg-pause]');
  if (btn) {
    btn.hidden = calm.matches;
    btn.textContent = modalPaused ? 'Animate flow' : 'Pause';
    btn.setAttribute('aria-pressed', String(modalPaused));
  }
}

function getEffectiveScale(): number {
  if (modalZoom > 0) return modalZoom;
  if (!dialogEl) return 1;
  const viewport = dialogEl.querySelector<HTMLElement>('[data-dlg-viewport]')!;
  const pad = 32;
  const availW = Math.max(300, viewport.clientWidth - pad);
  const availH = Math.max(200, viewport.clientHeight - pad);
  return Math.min(availW / naturalW, availH / naturalH, 1);
}

function nudgeZoom(delta: number) {
  const base = modalZoom === 0 ? getEffectiveScale() : modalZoom;
  const next = Math.min(2.5, Math.max(0.5, Math.round((base + delta) * 20) / 20));
  applyModalZoom(next);
}

function applyModalZoom(zoom: number) {
  if (!dialogEl) return;
  modalZoom = zoom;
  const viewport = dialogEl.querySelector<HTMLElement>('[data-dlg-viewport]')!;
  const canvas = dialogEl.querySelector<HTMLElement>('[data-dlg-canvas]')!;
  const scaleBadge = dialogEl.querySelector<HTMLElement>('[data-dlg-scale]')!;

  if (zoom === 0) {
    viewport.classList.remove('is-zoomed');
    const fitScale = getEffectiveScale();
    const fitW = Math.round(naturalW * fitScale);
    const fitH = Math.round(naturalH * fitScale);
    canvas.style.width = `${fitW}px`;
    canvas.style.height = `${fitH}px`;
    if (modalSvg) {
      modalSvg.style.width = `${fitW}px`;
      modalSvg.style.height = `${fitH}px`;
    }
    scaleBadge.textContent = `Fit (${Math.round(fitScale * 100)}%)`;
  } else {
    viewport.classList.add('is-zoomed');
    const targetW = Math.round(naturalW * zoom);
    const targetH = Math.round(naturalH * zoom);
    canvas.style.width = `${targetW}px`;
    canvas.style.height = `${targetH}px`;
    if (modalSvg) {
      modalSvg.style.width = `${targetW}px`;
      modalSvg.style.height = `${targetH}px`;
    }
    scaleBadge.textContent = `${Math.round(zoom * 100)}% (${targetW}×${targetH}px)`;
  }

  dialogEl.querySelectorAll<HTMLButtonElement>('[data-dlg-zoom]').forEach((btn) => {
    btn.classList.toggle('is-active', Number(btn.dataset.dlgZoom) === zoom);
  });
}

function renderModalBlueprint(index: number) {
  if (!dialogEl || !cards.length) return;
  activeIndex = ((index % cards.length) + cards.length) % cards.length;
  const card = cards[activeIndex]!;

  const nav = dialogEl.querySelector<HTMLElement>('[data-dlg-nav]')!;
  nav.hidden = cards.length <= 1;

  dialogEl.querySelector<HTMLElement>('[data-dlg-num]')!.textContent = `DIAGRAM ${card.num}`;
  dialogEl.querySelector<HTMLElement>('[data-dlg-title]')!.textContent = card.title;
  dialogEl.querySelector<HTMLElement>('[data-dlg-summary]')!.textContent = card.summary;
  const rawLink = dialogEl.querySelector<HTMLAnchorElement>('[data-dlg-raw]')!;
  rawLink.href = card.rawHref;

  const canvas = dialogEl.querySelector<HTMLElement>('[data-dlg-canvas]')!;
  canvas.innerHTML = '';

  if (card.svg) {
    // Re-prefix internal SVG IDs so the open modal never collides with the inline SVG behind it.
    const prefixEsc = card.prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const idRe = new RegExp(`\\b${prefixEsc}-`, 'g');
    const clonedMarkup = card.svg.outerHTML.replace(idRe, `efmodal-${card.prefix}-`);
    canvas.innerHTML = clonedMarkup;
    modalSvg = canvas.querySelector('svg');
    const vb = modalSvg?.getAttribute('viewBox')?.split(/\s+/).map(Number);
    if (vb && vb.length === 4 && vb[2]! > 0 && vb[3]! > 0) {
      naturalW = vb[2]!;
      naturalH = vb[3]!;
    }
  }

  modalPaused = globalPaused || card.userPaused;
  syncModalMotion();
  applyModalZoom(0);
  const viewport = dialogEl.querySelector<HTMLElement>('[data-dlg-viewport]')!;
  viewport.scrollTo({ left: 0, top: 0 });
}

function stepBlueprint(delta: number) {
  if (cards.length <= 1) return;
  renderModalBlueprint(activeIndex + delta);
}

function openBlueprint(index: number) {
  const dlg = ensureDialog();
  if (!dlg.open) dlg.showModal();
  renderModalBlueprint(index);
}

function initArchViewer() {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const card = cards.find((c) => c.el === entry.target);
        if (!card) continue;
        card.onScreen = entry.isIntersecting;
        syncCard(card);
      }
    },
    { threshold: 0.05 },
  );

  document.querySelectorAll<HTMLElement>('[data-arch-card]').forEach((el) => {
    if (el.dataset.archReady === 'yes') return;
    el.dataset.archReady = 'yes';

    const state: CardState = {
      el,
      svg: el.querySelector<SVGSVGElement>('svg.ef-arch-svg'),
      prefix: el.dataset.archPrefix || 'ef',
      num: el.dataset.archNum || '01',
      title: el.dataset.archTitle || '',
      summary: el.dataset.archSummary || '',
      rawHref: el.dataset.archRaw || '',
      pauseBtn: el.querySelector<HTMLButtonElement>('[data-arch-pause]'),
      onScreen: false,
      userPaused: false,
    };
    const idx = cards.length;
    cards.push(state);

    state.pauseBtn?.addEventListener('click', () => {
      if (globalPaused) {
        globalPaused = false;
        cards.forEach((c) => {
          c.userPaused = c !== state;
          syncCard(c);
        });
        syncGlobalButtons();
        return;
      }
      state.userPaused = !state.userPaused;
      syncCard(state);
    });

    el.querySelector<HTMLButtonElement>('[data-arch-expand]')?.addEventListener('click', () => openBlueprint(idx));

    const stage = el.querySelector<HTMLElement>('[data-arch-open]');
    stage?.addEventListener('click', () => {
      // Allow text selection (Ctrl+F / copy) without accidentally triggering lightbox.
      const sel = window.getSelection()?.toString();
      if (sel && sel.trim().length > 0) return;
      openBlueprint(idx);
    });
    stage?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openBlueprint(idx);
      }
    });

    observer.observe(el);
    syncCard(state);
  });

  document.querySelectorAll<HTMLButtonElement>('[data-arch-pause-all]').forEach((btn) => {
    if (btn.dataset.archReady === 'yes') return;
    btn.dataset.archReady = 'yes';
    btn.addEventListener('click', () => {
      globalPaused = !globalPaused;
      cards.forEach((c) => {
        c.userPaused = false;
        syncCard(c);
      });
      syncGlobalButtons();
    });
  });

  calm.addEventListener('change', () => {
    cards.forEach(syncCard);
    syncGlobalButtons();
    syncModalMotion();
  });

  new MutationObserver(() => {
    cards.forEach((c) => {
      if (c.svg) c.svg.dataset.theme = currentTheme();
    });
    if (modalSvg) modalSvg.dataset.theme = currentTheme();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  syncGlobalButtons();
}

initArchViewer();
