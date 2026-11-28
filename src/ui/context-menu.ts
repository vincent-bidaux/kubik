// ─────────────────────────────────────────────────────────────
// Apple-style context menu (right-click): translucent glass panel, a
// checkmark column on the left, shortcut hints right-aligned, separators,
// submenus (hover or →), disabled items, keyboard navigation (↑ ↓ → ← Home
// End Enter Space Esc), dismissal on Esc / click outside / wheel / blur /
// resize. The menu and its submenus always stay inside the window: opened at
// the pointer, flipped left / shifted up near the edges.
//
// Only one menu at a time. Actions run after the menu has closed (the chosen
// item blinks first, as on macOS).
// ─────────────────────────────────────────────────────────────
import './context-menu.css';
import { h } from './dom';
import { icon } from './icons';
import { hideTip } from './controls';

export interface CtxItem {
  label: string;
  /** Shortcut hint, right-aligned (display only). */
  kbd?: string;
  action?: () => void;
  disabled?: boolean;
  destructive?: boolean;
  /** Checkable item: true = checkmark shown in the left column. */
  checked?: boolean;
  submenu?: CtxEntry[];
}
/** '-' = separator. Falsy entries are skipped (handy for conditional items). */
export type CtxEntry = CtxItem | '-' | null | undefined | false;

interface Level {
  el: HTMLElement;
  items: { btn: HTMLButtonElement; def: CtxItem }[];
  parent: Level | null;
  /** Item of the parent level that opened this one. */
  owner: HTMLButtonElement | null;
  child: Level | null;
}

const EDGE = 6;
const SUB_DELAY = 140;

let root: Level | null = null;
let restoreFocus: HTMLElement | null = null;
let onCloseCb: (() => void) | null = null;
let subTimer = 0;
let busy = false;

export function contextMenuOpen(): boolean { return !!root; }

/** Clean entries: drop falsy ones, leading / trailing / doubled separators. */
function clean(entries: CtxEntry[]): (CtxItem | '-')[] {
  const out: (CtxItem | '-')[] = [];
  for (const e of entries) {
    if (!e) continue;
    if (e === '-') { if (out.length && out[out.length - 1] !== '-') out.push('-'); continue; }
    out.push(e);
  }
  while (out[out.length - 1] === '-') out.pop();
  return out;
}

function buildLevel(entries: CtxEntry[], parent: Level | null, owner: HTMLButtonElement | null, label?: string): Level {
  const el = h('div', { class: 'ctx-menu', role: 'menu', tabindex: '-1', 'aria-label': label ?? owner?.querySelector('.ctx-label')?.textContent ?? '', 'aria-orientation': 'vertical' });
  const level: Level = { el, items: [], parent, owner, child: null };
  for (const e of clean(entries)) {
    if (e === '-') { el.appendChild(h('div', { class: 'ctx-sep', role: 'separator' })); continue; }
    const checkable = e.checked !== undefined;
    const btn = h('button', {
      type: 'button', tabindex: '-1',
      role: checkable ? 'menuitemcheckbox' : 'menuitem',
      class: `ctx-item${e.destructive ? ' destructive' : ''}${e.submenu ? ' has-sub' : ''}`,
      'aria-checked': checkable ? String(!!e.checked) : undefined,
      'aria-haspopup': e.submenu ? 'menu' : undefined,
      'aria-expanded': e.submenu ? 'false' : undefined,
      'aria-disabled': e.disabled ? 'true' : undefined,
    },
      h('span', { class: 'ctx-check', 'aria-hidden': 'true' }, e.checked ? icon('check', 12) : null),
      h('span', { class: 'ctx-label' }, e.label),
      e.submenu ? h('span', { class: 'ctx-sub', 'aria-hidden': 'true' }, icon('chevronRight', 11))
        : e.kbd ? h('kbd', { class: 'ctx-kbd' }, e.kbd) : null);
    if (e.disabled) btn.classList.add('disabled');
    level.items.push({ btn, def: e });
    btn.addEventListener('pointermove', () => hoverItem(level, btn, e));
    btn.addEventListener('click', (ev) => { ev.stopPropagation(); activate(level, btn, e, false); });
    el.appendChild(btn);
  }
  el.addEventListener('pointerenter', () => {
    // back into a submenu: keep it (and its owner highlighted)
    clearTimeout(subTimer);
    if (level.owner) level.owner.classList.add('sub-open');
  });
  el.addEventListener('pointerleave', (ev) => {
    // leaving a menu towards nowhere: drop the hover highlight (not the open submenu's owner)
    const to = ev.relatedTarget as Node | null;
    if (to && allLevels().some(l => l.el.contains(to))) return;
    if (document.activeElement && el.contains(document.activeElement) && !level.child) el.focus({ preventScroll: true });
  });
  el.addEventListener('contextmenu', (ev) => ev.preventDefault());
  return level;
}

function allLevels(): Level[] {
  const out: Level[] = [];
  for (let l = root; l; l = l.child) out.push(l);
  return out;
}

function place(el: HTMLElement, x: number, y: number, flipFrom?: DOMRect) {
  el.style.left = '0px'; el.style.top = '0px';
  const w = el.offsetWidth, hh = el.offsetHeight;
  const W = window.innerWidth, H = window.innerHeight;
  let left = x, top = y;
  if (left + w > W - EDGE) left = flipFrom ? flipFrom.left - w + 4 : x - w;
  left = Math.max(EDGE, Math.min(W - EDGE - w, left));
  if (top + hh > H - EDGE) top = flipFrom ? H - EDGE - hh : Math.max(EDGE, y - hh);
  top = Math.max(EDGE, Math.min(H - EDGE - hh, top));
  if (hh > H - 2 * EDGE) { el.style.maxHeight = `${H - 2 * EDGE}px`; top = EDGE; }
  el.style.left = `${Math.round(left)}px`;
  el.style.top = `${Math.round(top)}px`;
  el.style.transformOrigin = `${x <= left + 1 ? 'left' : 'right'} ${y <= top + 1 ? 'top' : 'bottom'}`;
}

function closeChild(level: Level) {
  const c = level.child;
  if (!c) return;
  closeChild(c);
  c.el.remove();
  level.child = null;
  if (c.owner) { c.owner.classList.remove('sub-open'); c.owner.setAttribute('aria-expanded', 'false'); }
}

function openSub(level: Level, btn: HTMLButtonElement, def: CtxItem, focusFirst: boolean) {
  if (!def.submenu || def.disabled) return;
  if (level.child?.owner === btn) { if (focusFirst) focusIndex(level.child, 0); return; }
  closeChild(level);
  const sub = buildLevel(def.submenu, level, btn);
  level.child = sub;
  btn.classList.add('sub-open');
  btn.setAttribute('aria-expanded', 'true');
  document.body.appendChild(sub.el);
  const r = btn.getBoundingClientRect();
  place(sub.el, r.right - 2, r.top - 5, level.el.getBoundingClientRect());
  sub.el.classList.add('open');
  if (focusFirst) focusIndex(sub, 0);
}

function enabled(level: Level) { return level.items.filter(i => !i.def.disabled); }
function focusIndex(level: Level, i: number) {
  const list = enabled(level);
  if (!list.length) { level.el.focus({ preventScroll: true }); return; }
  list[(i + list.length) % list.length].btn.focus({ preventScroll: true });
}

function hoverItem(level: Level, btn: HTMLButtonElement, def: CtxItem) {
  if (busy) return;
  if (document.activeElement !== btn) {
    if (def.disabled) level.el.focus({ preventScroll: true }); else btn.focus({ preventScroll: true });
  }
  clearTimeout(subTimer);
  if (level.child && level.child.owner === btn) return;
  if (def.submenu && !def.disabled) {
    subTimer = window.setTimeout(() => openSub(level, btn, def, false), level.child ? SUB_DELAY : 60);
  } else if (level.child) {
    subTimer = window.setTimeout(() => closeChild(level), SUB_DELAY);
  }
}

function activate(level: Level, btn: HTMLButtonElement, def: CtxItem, fromKeyboard: boolean) {
  if (busy || def.disabled) return;
  if (def.submenu) { clearTimeout(subTimer); openSub(level, btn, def, fromKeyboard); return; }
  const run = def.action;
  busy = true;
  // macOS-like confirmation blink, then close and run
  btn.classList.add('blink');
  window.setTimeout(() => {
    busy = false;
    closeContextMenu();
    run?.();
  }, 90);
}

function levelOf(node: Node | null): Level | null {
  let found: Level | null = null;
  for (const l of allLevels()) if (node && l.el.contains(node)) found = l;
  return found;
}

function onKey(e: KeyboardEvent) {
  if (!root) return;
  e.stopPropagation();
  const level = levelOf(document.activeElement) ?? allLevels().pop()!;
  const list = enabled(level);
  const i = list.findIndex(x => x.btn === document.activeElement);
  const cur = i >= 0 ? list[i] : null;
  switch (e.key) {
    case 'ArrowDown': e.preventDefault(); focusIndex(level, i < 0 ? 0 : i + 1); return;
    case 'ArrowUp': e.preventDefault(); focusIndex(level, i < 0 ? -1 : i - 1); return;
    case 'Home': e.preventDefault(); focusIndex(level, 0); return;
    case 'End': e.preventDefault(); focusIndex(level, -1); return;
    case 'ArrowRight':
      e.preventDefault();
      if (cur?.def.submenu) openSub(level, cur.btn, cur.def, true);
      return;
    case 'ArrowLeft':
      e.preventDefault();
      if (level.parent) { const owner = level.owner; closeChild(level.parent); owner?.focus({ preventScroll: true }); }
      return;
    case 'Escape':
      e.preventDefault();
      if (level.parent) { const owner = level.owner; closeChild(level.parent); owner?.focus({ preventScroll: true }); }
      else closeContextMenu();
      return;
    case 'Enter': case ' ':
      e.preventDefault();
      if (cur) activate(level, cur.btn, cur.def, true);
      return;
    case 'Tab':
      e.preventDefault();
      return;
  }
  // type-select: first item starting with the typed letter
  if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
    const k = e.key.toLowerCase();
    const n = list.length;
    for (let s = 1; s <= n; s++) {
      const it = list[((i < 0 ? -1 : i) + s + n) % n];
      if ((it.btn.querySelector('.ctx-label')?.textContent ?? '').toLowerCase().startsWith(k)) { it.btn.focus({ preventScroll: true }); break; }
    }
    e.preventDefault();
  }
}

function onPointerDown(e: PointerEvent) {
  if (!root) return;
  if (levelOf(e.target as Node)) return;
  closeContextMenu(false);
}
function onWheel(e: WheelEvent) { if (root && !levelOf(e.target as Node)) closeContextMenu(false); }
function onBlur() { closeContextMenu(false); }

/**
 * Open a context menu with its top-left corner at (x, y) (client px).
 * `label`: accessible name. `onClose`: called once when it closes.
 */
export function openContextMenu(x: number, y: number, entries: CtxEntry[], opts: { label?: string; onClose?: () => void } = {}) {
  closeContextMenu(false);
  if (!clean(entries).length) return;
  hideTip();
  restoreFocus = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
  onCloseCb = opts.onClose ?? null;
  root = buildLevel(entries, null, null, opts.label);
  document.body.appendChild(root.el);
  place(root.el, x + 1, y + 1);
  root.el.classList.add('open');
  root.el.focus({ preventScroll: true });
  window.addEventListener('keydown', onKey, true);
  document.addEventListener('pointerdown', onPointerDown, true);
  window.addEventListener('wheel', onWheel, { capture: true, passive: true });
  window.addEventListener('blur', onBlur);
  window.addEventListener('resize', onBlur);
}

export function closeContextMenu(refocus = true) {
  if (!root) return;
  clearTimeout(subTimer);
  busy = false;
  closeChild(root);
  const el = root.el;
  root = null;
  el.classList.remove('open');
  el.classList.add('closing');
  window.setTimeout(() => el.remove(), 120);
  window.removeEventListener('keydown', onKey, true);
  document.removeEventListener('pointerdown', onPointerDown, true);
  window.removeEventListener('wheel', onWheel, true);
  window.removeEventListener('blur', onBlur);
  window.removeEventListener('resize', onBlur);
  if (refocus && restoreFocus?.isConnected) restoreFocus.focus({ preventScroll: true });
  else if (document.activeElement && el.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
  restoreFocus = null;
  const cb = onCloseCb; onCloseCb = null;
  cb?.();
}
