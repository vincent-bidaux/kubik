// ─────────────────────────────────────────────────────────────
// Copy / cut / paste (⌘C / ⌘X / ⌘V, ⇧⌘V paste in place, "Coller ici").
//
// The clipboard holds deep copies of the selected items (Kallax inserts,
// finishes, options… everything) and the names of the whole groups they form.
// It lives in memory AND in localStorage, so it survives a project switch and
// is shared by every tab of the app (the most recent copy wins).
//
// Paste always goes into the ACTIVE layer, with fresh ids; each copied group
// becomes a new group (same name, same relative layout). A member copied alone
// from inside an entered group is pasted as a plain item. Placement:
//   auto      in place when the spots are free and the paste cannot sit on its
//             originals (another layer, after a cut, or the originals are not in
//             this project); otherwise beside them, flush along +X, skipping
//             occupied slots (the ⌘D rule, commands.sideOffset)
//   inPlace   same coordinates (⇧⌘V); beside them when the spot is taken
//   at        "Coller ici": the selection footprint centred on the floor point
//             under the cursor, snapped like a library drop; beside that spot
//             when it is taken
// Pasted items never overlap anything, except items whose collisions are off.
// Locked layers: no cut from them, no paste into them (toast). One undo step each.
// ─────────────────────────────────────────────────────────────
import { store, uid } from '../core/store';
import type { DesignDoc, Item, Vec3 } from '../core/types';
import { fullGroups, groupName } from '../core/groups';
import { componentFromItems, componentProxy } from '../core/components';
import { unionBox } from '../core/kallax';
import { computePlacement, itemsFree } from './placement';
import { ui } from './context';
import { editableSelection, offsetItems, sideOffset } from './commands';
import { toast } from '../ui/dom';
import { t, tn } from '../core/i18n';

const LS_CLIP = 'kallax-designer:clipboard';

export interface ClipData {
  version: 1;
  items: Item[];
  /** Names of the whole groups among the items (source groupId → name). */
  groups: Record<string, { name: string }>;
  /** Layers the items were copied from. */
  layers: string[];
  /** Cut (the originals were deleted) rather than copied. */
  cut: boolean;
  /** Copy time (ms): the most recent clipboard wins between memory and other tabs. */
  at: number;
}

let mem: ClipData | null = null;
const listeners = new Set<() => void>();
/** Clipboard content changed (here or in another tab). */
export function onClipboardChange(fn: () => void) { listeners.add(fn); return () => listeners.delete(fn); }
const emit = () => { for (const l of listeners) l(); };
window.addEventListener('storage', (e) => { if (e.key === LS_CLIP) emit(); });

function valid(d: unknown): d is ClipData {
  const x = d as ClipData;
  return !!x && x.version === 1 && Array.isArray(x.items) && x.items.length > 0
    && x.items.every(i => i && typeof i.id === 'string' && i.position && [i.position.x, i.position.y, i.position.z].every(Number.isFinite));
}

/** Current clipboard (the newest of this tab's copy and the shared one). */
export function readClipboard(): ClipData | null {
  let shared: ClipData | null = null;
  try {
    const raw = localStorage.getItem(LS_CLIP);
    const d = raw ? JSON.parse(raw) : null;
    if (valid(d)) shared = d;
  } catch { /* private mode / corrupt */ }
  if (shared && (!mem || shared.at >= mem.at)) return shared;
  return mem;
}
export function hasClipboard(): boolean { return !!readClipboard(); }

function write(d: ClipData) {
  mem = d;
  try { localStorage.setItem(LS_CLIP, JSON.stringify(d)); } catch { /* quota: memory copy only */ }
  emit();
}

/** Selected items as they are (visible), in document order. */
function selectionInOrder(): Item[] {
  const sel = new Set(store.selection);
  return store.visibleItems().filter(i => sel.has(i.id));
}

function snapshot(items: Item[], cut: boolean): ClipData {
  const whole = new Set(fullGroups(items.map(i => i.id), store.visibleItems()));
  const groups: ClipData['groups'] = {};
  for (const g of whole) groups[g] = { name: groupName(store.doc, g) };
  const copies = items.map(i => {
    const c = structuredClone(i) as Item;
    if (c.groupId && !whole.has(c.groupId)) delete c.groupId;
    return c;
  });
  return { version: 1, items: copies, groups, layers: [...new Set(items.map(i => i.layerId))], cut, at: Date.now() };
}

/** ⌘C. Copying from a locked layer is allowed (nothing changes). */
export function copySelection(): boolean {
  const items = selectionInOrder();
  if (!items.length) { toast(t('clip.nothing')); return false; }
  write(snapshot(items, false));
  toast(tn('clip.copied', items.length), 1400);
  return true;
}

/** ⌘X: copy + delete, one undo step. Refused when part of the selection is on a locked layer. */
export function cutSelection(): boolean {
  const items = selectionInOrder();
  if (!items.length) { toast(t('clip.nothing')); return false; }
  if (items.some(i => store.isLocked(i))) { toast(t('cmd.locked')); return false; }
  write(snapshot(items, true));
  const ids = new Set(items.map(i => i.id));
  store.update(d => { d.items = d.items.filter(i => !ids.has(i.id)); });
  store.enteredGroup = null;
  store.select([]);
  toast(tn('clip.cut', items.length), 1400);
  return true;
}

export type PasteMode =
  | { mode: 'auto' }
  | { mode: 'inPlace' }
  | { mode: 'at'; clientX: number; clientY: number };

/**
 * Paste into the active layer (or `layerId`, which then becomes the active
 * layer in the same undo step). Returns the pasted ids ([] when nothing).
 */
export function paste(how: PasteMode = { mode: 'auto' }, layerId = store.doc.activeLayerId): string[] {
  const clip = readClipboard();
  if (!clip) { toast(t('clip.empty')); return []; }
  const layer = store.getLayer(layerId) ?? store.getLayer(store.doc.activeLayerId)!;
  if (layer.locked) { toast(t('clip.targetLocked', { name: layer.name })); return []; }

  // fresh ids, one new group per copied group (same name)
  const gmap = new Map<string, string>();
  const names: Record<string, { name: string }> = {};
  const copies = clip.items.map(ci => {
    const c = structuredClone(ci) as Item;
    c.id = uid();
    c.layerId = layer.id;
    if (c.groupId) {
      let g = gmap.get(c.groupId);
      if (!g) {
        g = uid('grp');
        gmap.set(c.groupId, g);
        names[g] = { name: clip.groups[c.groupId]?.name ?? t('group.defaultName', { n: 1 }) };
      }
      c.groupId = g;
    } else delete c.groupId;
    return c;
  });

  const free = () => itemsFree(copies.map(item => ({ item })), []);
  let beside = false;
  if (how.mode === 'at') {
    placeAt(copies, how.clientX, how.clientY, layer.id);
    if (!free()) { offsetItems(copies, sideOffset(copies, 'x')); beside = true; }
  } else {
    const originalsHere = clip.items.some(ci => store.getItem(ci.id)?.layerId === layer.id);
    const inPlaceOk = how.mode === 'inPlace' || clip.cut || !originalsHere;
    if (!inPlaceOk || !free()) {
      offsetItems(copies, sideOffset(copies, 'x'));
      beside = how.mode === 'inPlace';
    }
  }
  if (!free()) { toast(t('cmd.spotTaken')); return []; }

  const shown = !layer.visible;
  store.update((d: DesignDoc) => {
    d.items.push(...copies);
    if (Object.keys(names).length) d.groups = { ...(d.groups ?? {}), ...names };
    d.activeLayerId = layer.id;
    if (shown) { const l = d.layers.find(x => x.id === layer.id); if (l) l.visible = true; }
  });
  store.enteredGroup = null;
  store.select(copies.map(c => c.id), true);
  const msg = tn('clip.pasted', copies.length, { layer: layer.name });
  toast(beside ? `${msg} · ${t('clip.besideNote')}` : msg, 1800);
  return copies.map(c => c.id);
}

/** "Coller ici": the copies' union footprint centred on the floor point under the cursor, snapped like a drop. */
function placeAt(copies: Item[], clientX: number, clientY: number, layerId: string) {
  const u = unionBox(copies);
  if (!u) return;
  const proxy = componentProxy(componentFromItems(copies), layerId);
  const res = computePlacement({ item: proxy, clientX, clientY, ignoreIds: [] });
  let to: Vec3 | null = res?.position ?? null;
  if (!to) {
    const p = ui.viewport.rayToPlane(clientX, clientY, { x: 0, y: 0, z: 1 }, 0);
    if (!p) return;
    to = { x: p.x - (u.max.x - u.min.x) / 2, y: p.y - (u.max.y - u.min.y) / 2, z: 0 };
  }
  offsetItems(copies, { x: to.x - u.min.x, y: to.y - u.min.y, z: to.z - u.min.z });
}

/** Can the selection be cut (something selected, nothing on a locked layer)? */
export function canCut(): boolean {
  const sel = store.selectedItems();
  return sel.length > 0 && editableSelection().length === sel.length;
}
