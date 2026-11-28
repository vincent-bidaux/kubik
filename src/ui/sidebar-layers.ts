// ─────────────────────────────────────────────────────────────
// Layers panel + outliner: each layer is an expandable row listing its
// objects (doc.items order, first = top); groups are collapsible rows holding
// their members (groups are single-layer and contiguous, core/layer-ops.ts).
//
// Selection (synced with the 3D view): click, ⇧-click range (rows on screen),
// ⌘ / Ctrl-click toggle. A member row picks that member alone (enters its group).
//
// Drag & drop (pointer events, one undo step per drop):
//   • objects — the selection, a group, or the dragged row — onto a layer
//     header (end of that layer), between rows (blue insertion line: reorder
//     within a layer or move to another layer at that precise place), onto an
//     empty layer. A member of a group drags the whole group, unless the group
//     is entered (then the member moves alone: inside its group it is
//     reordered, elsewhere it leaves the group).
//   • layers — drag a layer header to reorder the layers.
//   Collapsed layers open after a short hover; the list auto-scrolls near its
//   edges; locked layers refuse drops (shake + forbidden cursor); Esc cancels.
// Right-click: context menus (ui/context-menus.ts).
// ─────────────────────────────────────────────────────────────
import './sidebar-layers.css';
import { store } from '../core/store';
import type { Item } from '../core/types';
import { fmtCm, frameSize } from '../core/kallax';
import { h, clear, toast, isMac } from './dom';
import { icon } from './icons';
import { itemIcon } from './inspector';
import { button, tip } from './controls';
import { t, tn } from '../core/i18n';
import { fullGroups, groupName } from '../core/groups';
import { moveItemsInDoc, moveLayerInDoc } from '../core/layer-ops';
import { renameGroup, addLayer, deleteLayer, patchLayer, setActiveLayer } from '../interaction/commands';
import { openContextMenu } from './context-menu';
import { layerMenu, selectionMenu } from './context-menus';

const expanded = new Set<string>();
/** Expanded group rows, keyed by groupId (groups start collapsed; single-layer, so the state follows a moved group). */
const expandedGroups = new Set<string>();
let initialised = false;

const DRAG_PX = 4;
const OPEN_DELAY = 550;
const EDGE_SCROLL = 34;

type RowKind = 'layer' | 'item' | 'group' | 'member' | 'empty';

function itemDims(it: Item) {
  const s = frameSize(it);
  return `${fmtCm(s.w)}×${fmtCm(s.d)}×${fmtCm(s.h)}`;
}

/** Inline rename: replaces `label` with an input until Enter / Escape / blur. */
function inlineRename(label: HTMLElement, current: string, commit: (v: string) => void, onEnd: () => void) {
  const input = h('input', { type: 'text', class: 'rename-input', value: current, 'aria-label': t('common.rename'), spellcheck: 'false' });
  label.replaceWith(input);
  input.focus(); input.select();
  let done = false;
  const finish = (ok: boolean) => {
    if (done) return; done = true;
    const v = input.value.trim();
    input.replaceWith(label);
    if (ok && v && v !== current) commit(v);
    onEnd();
  };
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); finish(true); }
    if (e.key === 'Escape') { e.preventDefault(); finish(false); }
  });
  input.addEventListener('blur', () => finish(true));
  input.addEventListener('pointerdown', e => e.stopPropagation());
}

/** Where a drag would drop. */
interface ItemTarget {
  kind: 'items';
  layerId: string;
  /** Insert before this item (null = end of the layer). */
  beforeId: string | null;
  /** Reorder inside this (entered) group. */
  inGroup: string | null;
  /** Insertion line: y (list px) and indent (px); null = whole layer highlighted. */
  line: { y: number; x: number } | null;
}
interface LayerTarget { kind: 'layers'; beforeLayerId: string | null; line: { y: number; x: number } }
type Target = ItemTarget | LayerTarget;

export function buildLayers(host: HTMLElement) {
  let renaming = false;
  let dirty = false;
  /** Row key of the ⇧-click anchor. */
  let anchorKey: string | null = null;

  const addBtn = button({ icon: 'plus', label: t('layers.new'), iconOnly: true, cls: 'mini-btn', iconSize: 15, onClick: () => { const id = addLayer(); expanded.add(id); } });
  const list = h('div', { class: 'layers-list', role: 'tree', 'aria-label': t('layers.treeAria'), 'aria-multiselectable': 'true' });
  const indicator = h('div', { class: 'drop-line', 'aria-hidden': 'true', hidden: true });
  const listWrap = h('div', { class: 'layers-wrap' }, list, indicator);
  host.append(
    h('section', { class: 'panel-section' },
      h('div', { class: 'section-head' }, h('h3', { class: 'section-title' }, t('layers.title')), addBtn),
      listWrap,
      h('p', { class: 'hint' }, t('layers.hint')), h('p', { class: 'hint layers-dnd-hint' }, t('layers.dndHint'))),
  );

  const rowByKey = (key: string) => list.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`);
  const rows = () => [...list.querySelectorAll<HTMLElement>('[data-kind]')];

  /** Ids of one row's unit (an item, or all members of a group). */
  const rowIds = (r: HTMLElement): string[] => {
    if (r.dataset.kind === 'group') return store.visibleItems().filter(i => i.groupId === r.dataset.gid).map(i => i.id);
    return r.dataset.id ? [r.dataset.id] : [];
  };

  function startRename(key: string) {
    const r = rowByKey(key);
    r?.dispatchEvent(new MouseEvent('dblclick', { bubbles: false }));
  }

  // ── selection from the list ──
  function rangeTo(r: HTMLElement): string[] {
    const all = rows().filter(x => x.dataset.kind === 'item' || x.dataset.kind === 'group' || x.dataset.kind === 'member');
    const a = anchorKey ? all.findIndex(x => x.dataset.key === anchorKey) : -1;
    const b = all.indexOf(r);
    if (a < 0 || b < 0) return rowIds(r);
    return all.slice(Math.min(a, b), Math.max(a, b) + 1).flatMap(rowIds);
  }

  function selectItem(e: MouseEvent, it: Item, r: HTMLElement) {
    // a row inside a group picks that member alone (like double-clicking it in the view)
    if (it.groupId && !e.shiftKey && !(e.metaKey || e.ctrlKey)) {
      store.enterGroup(it.groupId, it.id);
      anchorKey = r.dataset.key ?? null;
      return;
    }
    if (e.shiftKey && anchorKey) {
      store.select([...new Set([...store.selection, ...rangeTo(r)])]);
    } else if (e.metaKey || e.ctrlKey) {
      store.toggleSelect(it.id);
      anchorKey = r.dataset.key ?? null;
    } else {
      store.select([it.id]);
      anchorKey = r.dataset.key ?? null;
    }
  }

  function selectGroupRow(e: MouseEvent, gid: string, r: HTMLElement) {
    const ids = store.visibleItems().filter(i => i.groupId === gid).map(i => i.id);
    if (e.shiftKey && anchorKey) {
      store.select([...new Set([...store.selection, ...rangeTo(r)])], true);
    } else if (e.metaKey || e.ctrlKey) {
      const allOn = ids.every(id => store.selection.includes(id));
      store.select(allOn ? store.selection.filter(x => !ids.includes(x)) : [...store.selection, ...ids], true);
      anchorKey = r.dataset.key ?? null;
    } else {
      store.enteredGroup = null;
      store.select(ids, true);
      anchorKey = r.dataset.key ?? null;
    }
  }

  function render() {
    if (renaming) { dirty = true; return; }
    if (drag?.started) { dirty = true; return; }
    dirty = false;
    const focusedKey = (document.activeElement as HTMLElement)?.dataset?.key;
    clear(list);
    const doc = store.doc;
    if (!initialised) { doc.layers.forEach(l => expanded.add(l.id)); initialised = true; }
    const sel = new Set(store.selection);
    for (const layer of doc.layers) {
      const items = doc.items.filter(i => i.layerId === layer.id);
      const isActive = doc.activeLayerId === layer.id;
      const open = expanded.has(layer.id);
      const disclosure = h('button', { type: 'button', class: `disclosure ${open ? 'open' : ''}`, 'aria-label': open ? t('layers.collapse') : t('layers.expand'), tabindex: '-1' }, icon('chevronRight', 12));
      disclosure.addEventListener('click', (e) => { e.stopPropagation(); open ? expanded.delete(layer.id) : expanded.add(layer.id); render(); });
      const name = h('span', { class: 'layer-name' }, layer.name);
      const count = h('span', { class: 'layer-count' }, String(items.length));
      const eye = h('button', { type: 'button', class: `row-toggle ${layer.visible ? '' : 'off'}`, 'aria-pressed': String(!layer.visible), 'aria-label': layer.visible ? t('layers.hideAria') : t('layers.showAria') }, icon(layer.visible ? 'eye' : 'eyeSlash', 15));
      tip(eye, layer.visible ? t('layers.hide') : t('layers.show'));
      eye.addEventListener('click', (e) => { e.stopPropagation(); patchLayer(layer.id, { visible: !layer.visible }); });
      const lock = h('button', { type: 'button', class: `row-toggle ${layer.locked ? 'on' : ''}`, 'aria-pressed': String(layer.locked), 'aria-label': layer.locked ? t('layers.unlockAria') : t('layers.lockAria') }, icon(layer.locked ? 'lock' : 'lockOpen', 14));
      tip(lock, layer.locked ? t('layers.unlock') : t('layers.lock'));
      lock.addEventListener('click', (e) => { e.stopPropagation(); patchLayer(layer.id, { locked: !layer.locked }); });
      const del = doc.layers.length > 1 ? h('button', { type: 'button', class: 'row-toggle del', 'aria-label': t('layers.deleteAria', { name: layer.name }) }, icon('trash', 14)) : null;
      if (del) { tip(del, t('layers.deleteTip')); del.addEventListener('click', (e) => { e.stopPropagation(); deleteLayer(layer.id); }); }

      const row = h('div', {
        class: `layer-row ${isActive ? 'active' : ''} ${layer.visible ? '' : 'hidden-layer'} ${layer.locked ? 'locked-layer' : ''}`,
        role: 'treeitem', tabindex: '0', 'aria-expanded': String(open), 'aria-selected': String(isActive),
        'aria-level': '1', dataset: { key: `l:${layer.id}`, kind: 'layer', layer: layer.id },
      }, disclosure, icon('layers', 15, 'layer-icon'), name,
        isActive ? h('span', { class: 'active-dot', role: 'img', 'aria-label': t('layers.activeAria') }) : null, count,
        h('span', { class: 'row-actions' }, del, lock, eye));
      tip(row, isActive ? t('layers.activeTip') : t('layers.makeActiveTip'));
      row.addEventListener('click', () => setActiveLayer(layer.id));
      row.addEventListener('dblclick', (e) => {
        e.preventDefault();
        renaming = true;
        inlineRename(name, layer.name, v => { renaming = false; patchLayer(layer.id, { name: v }); }, () => { renaming = false; if (dirty) render(); });
      });
      row.addEventListener('keydown', (e) => {
        if (e.target !== row) return;
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); row.click(); }
        if (e.key === 'ArrowRight' && !open) { e.preventDefault(); expanded.add(layer.id); render(); }
        if (e.key === 'ArrowLeft' && open) { e.preventDefault(); expanded.delete(layer.id); render(); }
        if (e.key === 'F2') { e.preventDefault(); row.dispatchEvent(new MouseEvent('dblclick')); }
      });
      list.appendChild(row);

      if (!open) continue;
      if (!items.length) {
        list.appendChild(h('div', { class: 'item-row empty', 'aria-hidden': 'true', dataset: { kind: 'empty', layer: layer.id, key: `e:${layer.id}` } }, t('layers.noObjects')));
        continue;
      }
      const fullSel = new Set(fullGroups(store.selection, store.visibleItems()));
      const doneGroups = new Set<string>();
      const itemRow = (it: Item, level: number) => {
        const nm = h('span', { class: 'item-name' }, it.name);
        const kind: RowKind = level > 2 ? 'member' : 'item';
        const r = h('div', {
          class: `item-row ${level > 2 ? 'in-group' : ''} ${sel.has(it.id) ? 'selected' : ''} ${store.hover === it.id ? 'hovered' : ''}`,
          role: 'treeitem', tabindex: '0', 'aria-level': String(level), 'aria-selected': String(sel.has(it.id)),
          dataset: { id: it.id, key: `i:${it.id}`, kind, layer: layer.id, ...(it.groupId ? { gid: it.groupId } : {}) },
        },
          h('span', { class: 'item-glyph' }, icon(itemIcon(it), 13)),
          nm,
          h('span', { class: 'item-dims' }, itemDims(it)),
          layer.locked ? h('span', { class: 'item-lock', 'aria-label': t('layers.lockedAria') }, icon('lock', 11)) : null,
        );
        r.addEventListener('click', (e) => selectItem(e, it, r));
        r.addEventListener('pointerenter', () => { if (!drag?.started) store.setHover(it.id); });
        r.addEventListener('pointerleave', () => { if (store.hover === it.id) store.setHover(null); });
        r.addEventListener('dblclick', (e) => {
          e.preventDefault();
          renaming = true;
          inlineRename(nm, it.name, v => { renaming = false; store.patchItem(it.id, { name: v }); }, () => { renaming = false; if (dirty) render(); });
        });
        r.addEventListener('keydown', (e) => {
          if (e.target !== r) return;
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectItem(e as unknown as MouseEvent, it, r); }
          if (e.key === 'F2') { e.preventDefault(); r.dispatchEvent(new MouseEvent('dblclick')); }
        });
        list.appendChild(r);
      };
      for (const it of items) {
        if (!it.groupId) { itemRow(it, 2); continue; }
        const gid = it.groupId;
        if (doneGroups.has(gid)) continue;
        doneGroups.add(gid);
        const members = items.filter(i => i.groupId === gid);
        const gkey = gid;
        const gopen = expandedGroups.has(gkey);
        const gname = groupName(doc, gid);
        const gsel = fullSel.has(gid);
        const gdisc = h('button', { type: 'button', class: `disclosure ${gopen ? 'open' : ''}`, 'aria-label': gopen ? t('layers.collapse') : t('layers.expand'), tabindex: '-1' }, icon('chevronRight', 11));
        gdisc.addEventListener('click', (e) => { e.stopPropagation(); gopen ? expandedGroups.delete(gkey) : expandedGroups.add(gkey); render(); });
        const gnm = h('span', { class: 'item-name' }, gname);
        const gr = h('div', {
          class: `item-row group-row-l ${gsel ? 'selected' : ''} ${store.enteredGroup === gid ? 'entered' : ''}`,
          role: 'treeitem', tabindex: '0', 'aria-level': '2', 'aria-expanded': String(gopen), 'aria-selected': String(gsel),
          dataset: { gid, key: `g:${gkey}`, kind: 'group', layer: layer.id, first: members[0].id },
        }, gdisc, h('span', { class: 'item-glyph' }, icon('group', 13)), gnm,
          h('span', { class: 'item-dims' }, tn('comp.items', members.length)));
        tip(gr, t('layers.groupTip'));
        gr.addEventListener('click', (e) => selectGroupRow(e, gid, gr));
        gr.addEventListener('pointerenter', () => { if (!drag?.started) store.setHover(members[0].id); });
        gr.addEventListener('pointerleave', () => { if (store.hover === members[0].id) store.setHover(null); });
        gr.addEventListener('dblclick', (e) => {
          e.preventDefault();
          renaming = true;
          inlineRename(gnm, gname, v => { renaming = false; renameGroup(gid, v); }, () => { renaming = false; if (dirty) render(); });
        });
        gr.addEventListener('keydown', (e) => {
          if (e.target !== gr) return;
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); gr.click(); }
          if (e.key === 'ArrowRight' && !gopen) { e.preventDefault(); expandedGroups.add(gkey); render(); }
          if (e.key === 'ArrowLeft' && gopen) { e.preventDefault(); expandedGroups.delete(gkey); render(); }
          if (e.key === 'F2') { e.preventDefault(); gr.dispatchEvent(new MouseEvent('dblclick')); }
        });
        list.appendChild(gr);
        if (gopen) for (const m of members) itemRow(m, 3);
      }
    }
    // roving-ish arrow navigation
    if (focusedKey) rowByKey(focusedKey)?.focus({ preventScroll: true });
  }

  list.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const rs = [...list.querySelectorAll<HTMLElement>('[role=treeitem]')];
    const i = rs.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    e.preventDefault();
    rs[Math.max(0, Math.min(rs.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))].focus();
  });

  // ── context menus ──
  list.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const r = (e.target as HTMLElement).closest<HTMLElement>('[data-kind]');
    const kind = r?.dataset.kind as RowKind | undefined;
    if (!r || !kind) return;
    store.setHover(null);
    if (kind === 'layer' || kind === 'empty') {
      const lid = r.dataset.layer!;
      openContextMenu(e.clientX, e.clientY, layerMenu(lid, { rename: () => startRename(`l:${lid}`) }), { label: t('ctx.aria') });
      return;
    }
    // make the row part of the selection first (as a click would)
    const ids = rowIds(r);
    if (!ids.every(id => store.selection.includes(id))) {
      if (kind === 'group') { store.enteredGroup = null; store.select(ids, true); }
      else store.select(ids);
      anchorKey = r.dataset.key ?? null;
    }
    const key = r.dataset.key!;
    const rename = { label: kind === 'group' ? t('ctx.renameGroup') : `${t('common.rename')}…`, kbd: 'F2', action: () => startRename(key) };
    openContextMenu(e.clientX, e.clientY, selectionMenu(null, [rename]), { label: t('ctx.aria') });
  });

  // ── drag & drop ──
  interface Drag {
    pid: number; x0: number; y0: number; started: boolean;
    row: HTMLElement;
    kind: 'items' | 'layers';
    ids: string[];
    layerId: string;
    ghost: HTMLElement | null;
    target: Target | null;
    refused: string | null;
    openTimer: number; openFor: string | null;
    scrollRaf: number; lastX: number; lastY: number;
  }
  let drag: Drag | null = null;
  let suppressClick = false;
  const scroller = () => list.closest<HTMLElement>('.sidebar-scroll') ?? list.parentElement!;

  list.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || renaming || (isMac && e.ctrlKey)) return;
    const el = e.target as HTMLElement;
    if (el.closest('button, input')) return;
    const r = el.closest<HTMLElement>('[data-kind]');
    const kind = r?.dataset.kind as RowKind | undefined;
    if (!r || !kind || kind === 'empty') return;
    drag = {
      pid: e.pointerId, x0: e.clientX, y0: e.clientY, started: false, row: r,
      kind: kind === 'layer' ? 'layers' : 'items', ids: [], layerId: r.dataset.layer!,
      ghost: null, target: null, refused: null, openTimer: 0, openFor: null, scrollRaf: 0, lastX: e.clientX, lastY: e.clientY,
    };
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', onCancel, true);
  });

  /** What a press on `r` drags: the selection when the row is in it, else the row's unit (selected first). */
  function dragUnit(r: HTMLElement): string[] | null {
    const kind = r.dataset.kind as RowKind;
    let ids = rowIds(r);
    if (kind === 'member') {
      const gid = r.dataset.gid!;
      if (store.enteredGroup !== gid) {
        // a member of a closed group drags the whole group
        ids = store.visibleItems().filter(i => i.groupId === gid).map(i => i.id);
        if (!ids.every(id => store.selection.includes(id))) { store.enteredGroup = null; store.select(ids, true); }
      } else if (!store.selection.includes(ids[0])) store.enterGroup(gid, ids[0]);
    } else if (!ids.every(id => store.selection.includes(id))) {
      if (kind === 'group') { store.enteredGroup = null; store.select(ids, true); } else store.select(ids);
    }
    anchorKey = r.dataset.key ?? anchorKey;
    // dragging out of a locked layer is allowed (layer management); dropping into one is not
    return store.selectedItems().map(i => i.id);
  }

  function begin(d: Drag) {
    if (d.kind === 'items') {
      const ids = dragUnit(d.row);
      if (!ids?.length) { end(false); return false; }
      d.ids = ids;
    }
    d.started = true;
    store.setHover(null);
    document.body.classList.add('layers-dragging');
    list.classList.add('dnd-active');
    // ghost: a floating copy of the row, with a count badge
    const src = d.kind === 'items' ? (d.row.dataset.kind === 'member' && store.enteredGroup !== d.row.dataset.gid
      ? list.querySelector<HTMLElement>(`.group-row-l[data-gid="${CSS.escape(d.row.dataset.gid!)}"]`) ?? d.row : d.row) : d.row;
    const ghost = h('div', { class: 'layers-ghost', 'aria-hidden': 'true' });
    const clone = src.cloneNode(true) as HTMLElement;
    clone.removeAttribute('data-key'); clone.removeAttribute('data-kind'); clone.removeAttribute('tabindex'); clone.removeAttribute('role');
    clone.querySelector('.row-actions')?.remove();
    clone.classList.remove('hovered');
    ghost.appendChild(clone);
    const units = d.kind === 'items' ? countUnits(d.ids) : 1;
    if (units > 1) ghost.appendChild(h('span', { class: 'ghost-badge' }, String(units)));
    ghost.style.width = `${Math.min(240, src.getBoundingClientRect().width)}px`;
    document.body.appendChild(ghost);
    d.ghost = ghost;
    markSources(d);
    return true;
  }

  /** Number of rows (items + whole groups) being dragged. */
  function countUnits(ids: string[]): number {
    const set = new Set(ids);
    const groups = new Set<string>();
    let n = 0;
    for (const it of store.items) {
      if (!set.has(it.id)) continue;
      if (it.groupId && store.enteredGroup !== it.groupId) { if (!groups.has(it.groupId)) { groups.add(it.groupId); n++; } }
      else n++;
    }
    return n;
  }

  function markSources(d: Drag) {
    for (const r of list.querySelectorAll<HTMLElement>('.drag-src')) r.classList.remove('drag-src');
    if (d.kind === 'layers') {
      let on = false;
      for (const r of rows()) {
        if (r.dataset.kind === 'layer') on = r.dataset.layer === d.layerId;
        if (on) r.classList.add('drag-src');
      }
      return;
    }
    const set = new Set(d.ids);
    const full = new Set(fullGroups(d.ids, store.visibleItems()));
    for (const r of rows()) {
      if (r.dataset.id && set.has(r.dataset.id)) r.classList.add('drag-src');
      if (r.dataset.kind === 'group' && full.has(r.dataset.gid!) && store.enteredGroup !== r.dataset.gid) r.classList.add('drag-src');
    }
  }

  function onMove(e: PointerEvent) {
    const d = drag;
    if (!d || e.pointerId !== d.pid) return;
    d.lastX = e.clientX; d.lastY = e.clientY;
    if (!d.started) {
      if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) <= DRAG_PX) return;
      if (!begin(d)) return;
    }
    e.preventDefault();
    if (d.ghost) d.ghost.style.transform = `translate(${Math.round(e.clientX + 10)}px, ${Math.round(e.clientY - 12)}px)`;
    updateTarget();
    if (!d.scrollRaf) d.scrollRaf = requestAnimationFrame(autoScroll);
  }

  function autoScroll() {
    const d = drag;
    if (!d?.started) return;
    d.scrollRaf = 0;
    const sc = scroller();
    const r = sc.getBoundingClientRect();
    let v = 0;
    if (d.lastY < r.top + EDGE_SCROLL) v = -Math.ceil((r.top + EDGE_SCROLL - d.lastY) / 3);
    else if (d.lastY > r.bottom - EDGE_SCROLL) v = Math.ceil((d.lastY - (r.bottom - EDGE_SCROLL)) / 3);
    if (v) {
      const before = sc.scrollTop;
      sc.scrollTop += Math.max(-18, Math.min(18, v));
      if (sc.scrollTop !== before) updateTarget();
      d.scrollRaf = requestAnimationFrame(autoScroll);
    }
  }

  /** Rows of a layer block (header + its rows). */
  function layerBlocks() {
    const out: { id: string; header: HTMLElement; rows: HTMLElement[] }[] = [];
    for (const r of rows()) {
      if (r.dataset.kind === 'layer') out.push({ id: r.dataset.layer!, header: r, rows: [] });
      else out[out.length - 1]?.rows.push(r);
    }
    return out;
  }

  function updateTarget() {
    const d = drag;
    if (!d?.started) return;
    const y = d.lastY;
    const wrapTop = listWrap.getBoundingClientRect().top;
    const blocks = layerBlocks();
    if (!blocks.length) return;
    let tgt: Target | null = null;
    let headerHot: string | null = null;

    if (d.kind === 'layers') {
      let before: string | null = null;
      let lineY = 0;
      for (let k = 0; k < blocks.length; k++) {
        const b = blocks[k];
        const top = b.header.getBoundingClientRect().top;
        const bottom = (b.rows[b.rows.length - 1] ?? b.header).getBoundingClientRect().bottom;
        if (y < (top + bottom) / 2) { before = b.id; lineY = top - wrapTop; break; }
        lineY = bottom - wrapTop;
      }
      // dropping a layer just before itself or its successor changes nothing
      const order = store.doc.layers.map(l => l.id);
      const i = order.indexOf(d.layerId);
      const noop = before === d.layerId || (before === null ? i === order.length - 1 : order.indexOf(before) === i + 1);
      tgt = noop ? null : { kind: 'layers', beforeLayerId: before, line: { y: lineY, x: 0 } };
      showTarget(tgt, null, false);
      d.target = tgt;
      return;
    }

    // ── items ──
    // which layer block is the pointer in?
    let block = blocks[blocks.length - 1];
    for (const b of blocks) {
      const bottom = (b.rows[b.rows.length - 1] ?? b.header).getBoundingClientRect().bottom;
      if (y < bottom + 1) { block = b; break; }
    }
    const hr = block.header.getBoundingClientRect();
    const layer = store.getLayer(block.id);
    const open = expanded.has(block.id);
    if (y < hr.bottom || !open || !block.rows.length || block.rows[0].dataset.kind === 'empty') {
      // on the header (or a collapsed / empty layer): into that layer, at its end
      headerHot = block.id;
      tgt = { kind: 'items', layerId: block.id, beforeId: null, inGroup: null, line: null };
      if (!open && d.openFor !== block.id) {
        clearTimeout(d.openTimer);
        d.openFor = block.id;
        const id = block.id;
        d.openTimer = window.setTimeout(() => {
          if (!drag?.started || drag.openFor !== id) return;
          expanded.add(id);
          renderDuringDrag();
        }, OPEN_DELAY);
      }
    } else {
      if (d.openFor) { clearTimeout(d.openTimer); d.openFor = null; }
      const draggedSet = new Set(d.ids);
      const entered = store.enteredGroup;
      const movingMembersOf = entered && d.ids.every(id => store.getItem(id)?.groupId === entered) ? entered : null;
      // units: top-level item rows or group blocks (group row + member rows)
      type Unit = { first: string; top: number; bottom: number; rows: HTMLElement[]; gid?: string };
      const units: Unit[] = [];
      for (const r of block.rows) {
        const rr = r.getBoundingClientRect();
        if (r.dataset.kind === 'member' && units.length && units[units.length - 1].gid === r.dataset.gid) {
          const u = units[units.length - 1]; u.bottom = rr.bottom; u.rows.push(r); continue;
        }
        units.push({ first: r.dataset.kind === 'group' ? r.dataset.first! : r.dataset.id!, top: rr.top, bottom: rr.bottom, rows: [r], gid: r.dataset.kind === 'group' ? r.dataset.gid : undefined });
      }
      const indent = 22;
      let found = false;
      for (let k = 0; k < units.length; k++) {
        const u = units[k];
        if (y > u.bottom && k < units.length - 1) continue;
        // inside the entered group's member rows: reorder among members
        if (u.gid && u.gid === movingMembersOf && u.rows.length > 1 && y > u.rows[0].getBoundingClientRect().bottom - 2 && y < u.bottom - 4) {
          const mem = u.rows.slice(1);
          let before: string | null = null; let lineY = u.bottom;
          for (const m of mem) {
            const mr = m.getBoundingClientRect();
            if (y < (mr.top + mr.bottom) / 2) { before = m.dataset.id!; lineY = mr.top; break; }
          }
          if (before === null) {
            // after the last member: before the unit that follows the group
            before = units[k + 1]?.first ?? null;
          }
          tgt = { kind: 'items', layerId: block.id, beforeId: before, inGroup: u.gid, line: { y: lineY - wrapTop, x: 40 } };
          found = true; break;
        }
        const mid = (u.top + u.bottom) / 2;
        if (y < mid) tgt = { kind: 'items', layerId: block.id, beforeId: u.first, inGroup: null, line: { y: u.top - wrapTop, x: indent } };
        else tgt = { kind: 'items', layerId: block.id, beforeId: units[k + 1]?.first ?? null, inGroup: null, line: { y: u.bottom - wrapTop, x: indent } };
        found = true; break;
      }
      if (!found) tgt = { kind: 'items', layerId: block.id, beforeId: null, inGroup: null, line: null };
      // a target "before" one of the dragged items: use the next item that is not dragged
      const it = tgt as ItemTarget | null;
      if (it?.beforeId && draggedSet.has(it.beforeId)) {
        const order = store.items.filter(i => i.layerId === block.id).map(i => i.id);
        let k = order.indexOf(it.beforeId);
        while (k >= 0 && k < order.length && draggedSet.has(order[k])) k++;
        it.beforeId = k >= 0 && k < order.length ? order[k] : null;
      }
    }
    const refused = !!layer?.locked;
    if (refused && d.refused !== block.id) {
      d.refused = block.id;
      block.header.classList.remove('shake'); void block.header.offsetWidth; block.header.classList.add('shake');
    }
    if (!refused) d.refused = null;
    document.body.classList.toggle('drop-forbidden', refused);
    d.target = refused ? null : tgt;
    showTarget(refused ? null : tgt, headerHot ?? (tgt && tgt.kind === 'items' && tgt.layerId !== d.layerId ? tgt.layerId : null), refused ? block.id : null);
  }

  /** Re-render while dragging (auto-expanded layer), keeping the drag state. */
  function renderDuringDrag() {
    const d = drag;
    if (!d) return;
    const was = d.started; d.started = false;
    render();
    d.started = was;
    markSources(d);
    updateTarget();
  }

  function showTarget(tgt: Target | null, hotLayer: string | null, refusedLayer: string | false | null) {
    for (const r of list.querySelectorAll<HTMLElement>('.drop-hot, .drop-refused')) r.classList.remove('drop-hot', 'drop-refused');
    if (hotLayer) rowByKey(`l:${hotLayer}`)?.classList.add('drop-hot');
    if (refusedLayer) rowByKey(`l:${refusedLayer}`)?.classList.add('drop-refused');
    if (tgt?.line) {
      indicator.hidden = false;
      indicator.style.transform = `translateY(${Math.round(tgt.line.y - 1)}px)`;
      indicator.style.left = `${tgt.line.x}px`;
    } else indicator.hidden = true;
  }

  function end(commit: boolean) {
    const d = drag;
    if (!d) return;
    drag = null;
    window.removeEventListener('pointermove', onMove, true);
    window.removeEventListener('pointerup', onUp, true);
    window.removeEventListener('pointercancel', onCancel, true);
    if (!d.started) return;
    clearTimeout(d.openTimer);
    cancelAnimationFrame(d.scrollRaf);
    d.ghost?.remove();
    document.body.classList.remove('layers-dragging', 'drop-forbidden');
    list.classList.remove('dnd-active');
    showTarget(null, null, null);
    for (const r of list.querySelectorAll<HTMLElement>('.drag-src, .shake')) r.classList.remove('drag-src', 'shake');
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 0);
    const tgt = d.target;
    if (commit && !tgt && d.refused) { const l = store.getLayer(d.refused); if (l) toast(t('clip.targetLocked', { name: l.name })); }
    if (commit && tgt) drop(d, tgt);
    else if (dirty) render();
  }

  function drop(d: Drag, tgt: Target) {
    if (tgt.kind === 'layers') {
      store.update(doc => moveLayerInDoc(doc, d.layerId, tgt.beforeLayerId));
      return;
    }
    const before = JSON.stringify(store.items.map(i => [i.id, i.layerId, i.groupId ?? '']));
    const sel = [...store.selection];
    const entered = store.enteredGroup;
    const target = store.getLayer(tgt.layerId);
    const moved = d.ids.filter(id => store.getItem(id)?.layerId !== tgt.layerId).length;
    const next = structuredClone(store.doc);
    moveItemsInDoc(next, d.ids, tgt.layerId, tgt.beforeId, tgt.inGroup);
    if (JSON.stringify(next.items.map(i => [i.id, i.layerId, i.groupId ?? ''])) === before) { if (dirty) render(); return; }
    store.update(doc => {
      moveItemsInDoc(doc, d.ids, tgt.layerId, tgt.beforeId, tgt.inGroup);
      if (target && !target.visible) { const l = doc.layers.find(x => x.id === target.id); if (l) l.visible = true; }
    });
    // the dropped items stay selected (inside the entered group when reordered there)
    if (tgt.inGroup && entered === tgt.inGroup) store.enteredGroup = entered;
    else if (entered && d.ids.some(id => store.getItem(id)?.groupId !== entered)) store.enteredGroup = null;
    store.select(sel, true);
    if (moved && target) { expanded.add(target.id); toast(tn('layers.moved', moved, { name: target.name })); }
    requestAnimationFrame(() => requestAnimationFrame(() => {
      for (const id of d.ids) rowByKey(`i:${id}`)?.classList.add('just-dropped');
      const g = store.getItem(d.ids[0])?.groupId;
      if (g) list.querySelector<HTMLElement>(`.group-row-l[data-gid="${CSS.escape(g)}"]`)?.classList.add('just-dropped');
    }));
  }

  function onUp(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.pid) return;
    if (drag.started) { e.preventDefault(); drag.lastY = e.clientY; updateTarget(); }
    end(true);
  }
  function onCancel(e: PointerEvent) { if (drag && e.pointerId === drag.pid) end(false); }
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drag?.started) { e.preventDefault(); e.stopPropagation(); end(false); }
  }, true);
  list.addEventListener('click', (e) => { if (suppressClick) { e.stopPropagation(); e.preventDefault(); } }, true);

  const patchHover = () => {
    const hg = store.hover ? store.getItem(store.hover)?.groupId : undefined;
    for (const r of list.querySelectorAll<HTMLElement>('.item-row[data-id]')) r.classList.toggle('hovered', r.dataset.id === store.hover);
    for (const r of list.querySelectorAll<HTMLElement>('.group-row-l[data-gid]')) r.classList.toggle('hovered', !!hg && r.dataset.gid === hg);
  };
  const patchSelection = () => {
    if (drag?.started) return;
    const sel = new Set(store.selection);
    for (const r of list.querySelectorAll<HTMLElement>('.item-row[data-id]')) {
      const on = sel.has(r.dataset.id!);
      r.classList.toggle('selected', on);
      r.setAttribute('aria-selected', String(on));
    }
    const full = new Set(fullGroups(store.selection, store.visibleItems()));
    for (const r of list.querySelectorAll<HTMLElement>('.group-row-l[data-gid]')) {
      const on = full.has(r.dataset.gid!);
      r.classList.toggle('selected', on);
      r.classList.toggle('entered', store.enteredGroup === r.dataset.gid);
      r.setAttribute('aria-selected', String(on));
    }
    // reveal selected rows in collapsed layers (and members picked inside a group)
    let changed = false;
    for (const it of store.selectedItems()) {
      if (!expanded.has(it.layerId)) { expanded.add(it.layerId); changed = true; }
      if (it.groupId && store.enteredGroup === it.groupId && !expandedGroups.has(it.groupId)) { expandedGroups.add(it.groupId); changed = true; }
    }
    if (changed) render();
    list.querySelector<HTMLElement>('.item-row.selected')?.scrollIntoView({ block: 'nearest' });
  };

  let raf = 0;
  store.on(ev => {
    if (ev === 'doc') { if (!raf) raf = requestAnimationFrame(() => { raf = 0; render(); }); }
    else if (ev === 'selection') patchSelection();
    else if (ev === 'hover') patchHover();
  });
  render();
}
