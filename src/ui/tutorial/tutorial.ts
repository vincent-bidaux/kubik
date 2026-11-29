// ─────────────────────────────────────────────────────────────
// Onboarding tutorial — modal sheet, "chapters on the left, stage on the
// right" (design B). Loaded on demand by ./index.ts.
//
//  · 7 chapters: click a row, Précédent / Suivant, ← →; Esc, ×, backdrop
//    or "Commencer" (last chapter) close.
//  · Auto-advance every DWELL ms, driven by the progress bar's CSS
//    animation (animationend) so hovering the stage pauses both. Any click
//    or key press inside the sheet stops it for the rest of the session
//    (the bar hides). Never with prefers-reduced-motion.
//  · Chapters seen are remembered for the page session (✓).
//  · "Ne plus afficher" writes / clears localStorage immediately.
//  · A native modal <dialog>: the rest of the app is inert and the global
//    keyboard handler ignores keys while a dialog is open; Tab is wrapped
//    inside the sheet; focus returns to the opener on close.
// ─────────────────────────────────────────────────────────────
import './tutorial.css';
import { h, svg } from '../dom';
import { icon } from '../icons';
import { t, type TKey } from '../../core/i18n';
import { SCENES, STAGE_VIEWBOX } from './tutorial-scenes';
import { LS_TUTORIAL_HIDDEN, isTutorialHidden } from './index';

const N = 7;
const DWELL = 8000;
/** Narrower than this: chapters stack as a horizontal row above the stage. */
const STACK_BELOW = 760;
const DESIGN = { w: 1040, h: 620 };

const key = (i: number, part: 'label' | 'title' | 'body' | 'chips') => `tuto.c${i + 1}.${part}` as TKey;

/** Chapters seen during this page session. */
const seen = new Set<number>();

export interface OpenOptions {
  /** 0-based chapter to start at (default 0). */
  chapter?: number;
  /** Element to focus on close (default: the element focused when opening). */
  returnFocus?: HTMLElement | null;
}

export interface Tutorial {
  open(opts?: OpenOptions): void;
  close(): void;
  isOpen(): boolean;
}

let instance: Tutorial | null = null;
export function tutorial(): Tutorial { return instance ??= build(); }

function build(): Tutorial {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  // ── left: brand · chapters · checkbox ──
  const appIcon = h('div', { class: 'tuto-appicon', 'aria-hidden': 'true' },
    svg('<svg width="34" height="34" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><rect width="100" height="100" rx="22.5" fill="#1d4f91"/><rect x="22" y="52" width="26" height="26" rx="4" fill="#fff"/><rect x="52" y="52" width="26" height="26" rx="4" fill="#fff"/><rect x="22" y="22" width="26" height="26" rx="4" fill="#fff"/><rect x="57" y="13" width="26" height="26" rx="4" fill="#64d2ff" transform="rotate(14 70 26)"/></svg>'));
  const brand = h('div', { class: 'tuto-brand' }, appIcon,
    h('div', null, h('div', { class: 'tuto-name' }, t('app.title')), h('div', { class: 'tuto-sub' }, t('tuto.sub'))));

  const rows: HTMLButtonElement[] = [];
  const list = h('ol', { class: 'tuto-chapters' });
  for (let i = 0; i < N; i++) {
    const b = h('button', { type: 'button', class: 'tuto-ch' },
      h('span', { class: 'tuto-num', 'aria-hidden': 'true' }, String(i + 1)),
      h('span', { class: 'tuto-ch-label' }, t(key(i, 'label'))),
      h('span', { class: 'tuto-sr' }));
    b.addEventListener('click', () => go(i, true));
    rows.push(b);
    list.append(h('li', null, b));
  }
  const nav = h('nav', { class: 'tuto-side', 'aria-label': t('tuto.chaptersAria') }, brand, list);

  const hideBox = h('input', { type: 'checkbox', id: 'tuto-hide' });
  hideBox.addEventListener('change', () => {
    try {
      if (hideBox.checked) localStorage.setItem(LS_TUTORIAL_HIDDEN, '1');
      else localStorage.removeItem(LS_TUTORIAL_HIDDEN);
    } catch { /* private mode: nothing to remember */ }
  });
  const hideLabel = h('label', { class: 'tuto-hide', for: 'tuto-hide' }, hideBox, t('tuto.hide'));
  nav.append(h('div', { class: 'tuto-spacer' }), hideLabel);

  // ── right: stage · copy · actions ──
  const art = h('div', { class: 'tuto-art' });
  const bar = h('div', null);
  const progress = h('div', { class: 'tuto-progress', 'aria-hidden': 'true' }, bar);
  const closeBtn = h('button', { type: 'button', class: 'tuto-close', 'aria-label': t('common.close') }, icon('xmark', 14));
  const stage = h('div', { class: 'tuto-stage' }, art, progress, closeBtn);

  const copy = h('div', { class: 'tuto-copy' });
  const live = h('div', { class: 'tuto-sr', 'aria-live': 'polite' });
  const prevBtn = h('button', { type: 'button', class: 'tuto-btn' }, t('tuto.prev'));
  const nextBtn = h('button', { type: 'button', class: 'tuto-btn primary' }, t('tuto.next'));
  const actions = h('div', { class: 'tuto-actions' }, prevBtn, nextBtn);
  const main = h('div', { class: 'tuto-main' }, stage, copy);

  const sheet = h('div', { class: 'tuto-sheet', tabindex: '-1' }, nav, main);
  const dlg = h('dialog', {
    class: 'tuto', role: 'dialog', 'aria-modal': 'true',
    'aria-labelledby': 'tuto-title', 'aria-describedby': 'tuto-body',
  }, sheet, live);
  document.body.appendChild(dlg);

  // ── state ──
  let cur = 0;
  let auto = false;
  let returnTo: HTMLElement | null = null;
  let closing = 0;

  function layout() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const stacked = vw < STACK_BELOW;
    dlg.classList.toggle('stacked', stacked);
    const z = stacked ? 1 : Math.min(1, (vw * .92) / DESIGN.w, (vh * .92) / DESIGN.h);
    sheet.style.setProperty('--tuto-zoom', String(Math.round(z * 1000) / 1000));
  }

  function renderScene(i: number) {
    const { x, y, w, h: hh } = STAGE_VIEWBOX;
    art.replaceChildren(svg(`<svg viewBox="${x} ${y} ${w} ${hh}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs><pattern id="tuto-grid" width="22" height="22" patternUnits="userSpaceOnUse"><path d="M22 0H0V22" fill="none" stroke="rgba(255,255,255,.09)"/></pattern></defs>
      <rect x="${x}" y="${y}" width="${w}" height="${hh}" fill="url(#tuto-grid)"/>${SCENES[i]()}</svg>`));
  }

  function restartProgress() {
    progress.classList.remove('run');
    const on = auto && cur < N - 1 && !reduced.matches;
    progress.classList.toggle('off', !on);
    if (on) { void bar.offsetWidth; progress.classList.add('run'); }
  }

  function scrollRowIntoView(i: number) {
    if (!dlg.classList.contains('stacked')) return;
    const li = rows[i].parentElement!;
    const left = li.offsetLeft - list.offsetLeft, right = left + li.offsetWidth;
    if (left < list.scrollLeft + 12) list.scrollTo({ left: Math.max(0, left - 12), behavior: reduced.matches ? 'auto' : 'smooth' });
    else if (right > list.scrollLeft + list.clientWidth - 12) list.scrollTo({ left: right - list.clientWidth + 12, behavior: reduced.matches ? 'auto' : 'smooth' });
  }

  function render(announce: boolean) {
    seen.add(cur);
    rows.forEach((b, i) => {
      const isCur = i === cur, wasSeen = seen.has(i);
      b.classList.toggle('seen', wasSeen);
      if (isCur) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      const num = b.firstElementChild as HTMLElement;
      if (wasSeen && !isCur) num.replaceChildren(icon('check', 12));
      else num.textContent = String(i + 1);
      (b.lastElementChild as HTMLElement).textContent = wasSeen && !isCur ? ` (${t('tuto.seen')})` : '';
    });
    renderScene(cur);
    // fresh nodes replay the little copy fade
    const chips = t(key(cur, 'chips')).split('|');
    copy.replaceChildren(
      h('h2', { id: 'tuto-title' }, t(key(cur, 'title'))),
      h('p', { id: 'tuto-body' }, t(key(cur, 'body'))),
      h('ul', { class: 'tuto-chips' }, chips.map(c => h('li', null, c))),
      actions);
    prevBtn.disabled = cur === 0;
    nextBtn.textContent = cur === N - 1 ? t('tuto.start') : t('tuto.next');
    restartProgress();
    scrollRowIntoView(cur);
    live.textContent = announce ? `${t('tuto.stepOf', { n: cur + 1, total: N })} : ${t(key(cur, 'title'))}` : '';
  }

  /** Jump to chapter `i`. `user`: a person did it (stops auto-advance). */
  function go(i: number, user: boolean) {
    if (user) stopAuto();
    const j = Math.max(0, Math.min(N - 1, i));
    if (j === cur && art.firstChild) return;
    cur = j;
    render(user);
  }

  function stopAuto() {
    if (!auto) return;
    auto = false;
    restartProgress();
  }

  bar.addEventListener('animationend', () => { if (auto && dlg.open && cur < N - 1) go(cur + 1, false); });

  prevBtn.addEventListener('click', () => go(cur - 1, true));
  nextBtn.addEventListener('click', () => { if (cur === N - 1) close(); else go(cur + 1, true); });
  closeBtn.addEventListener('click', () => close());

  // any press inside the sheet stops the auto-advance
  sheet.addEventListener('pointerdown', () => stopAuto());
  // backdrop click (outside the sheet) closes
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  dlg.addEventListener('keydown', (e) => {
    // never let a key reach the app behind
    e.stopPropagation();
    if (!['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) stopAuto();
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); go(cur + 1, true); return; }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(cur - 1, true); return; }
    if (e.key === 'Tab') {
      const f = [...dlg.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)')].filter(el => el.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      const a = document.activeElement;
      if (e.shiftKey && (a === first || a === sheet || !dlg.contains(a))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (a === last || !dlg.contains(a))) { e.preventDefault(); first.focus(); }
    }
  });

  const onResize = () => { if (dlg.open) layout(); };
  window.addEventListener('resize', onResize);
  reduced.addEventListener('change', () => { if (reduced.matches) stopAuto(); });

  function open(opts: OpenOptions = {}) {
    if (closing) { clearTimeout(closing); closing = 0; dlg.classList.remove('closing'); }
    const active = document.activeElement as HTMLElement | null;
    returnTo = opts.returnFocus ?? (active && active !== document.body ? active : null);
    try { hideBox.checked = isTutorialHidden(); } catch { hideBox.checked = false; }
    auto = !reduced.matches;
    cur = Math.max(0, Math.min(N - 1, opts.chapter ?? 0));
    layout();
    if (!dlg.open) dlg.showModal();
    art.replaceChildren();
    render(false);
    sheet.focus({ preventScroll: true });
  }

  function close() {
    if (!dlg.open || closing) return;
    auto = false;
    progress.classList.remove('run');
    dlg.classList.add('closing');
    closing = window.setTimeout(() => {
      closing = 0;
      dlg.classList.remove('closing');
      dlg.close();
      art.replaceChildren(); // stop the looping scene
      const r = returnTo;
      returnTo = null;
      if (r && r.isConnected && r.offsetParent !== null) r.focus({ preventScroll: true });
    }, 160);
  }

  return { open, close, isOpen: () => dlg.open };
}
