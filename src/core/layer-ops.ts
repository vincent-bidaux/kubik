// ─────────────────────────────────────────────────────────────
// Layer membership and list order of items (pure operations on a draft
// document, used inside store.update()).
//
// doc.items order = order of the rows in the layers panel (within each layer,
// first = top row). Groups are SINGLE-LAYER and CONTIGUOUS: all members of a
// group share one layer and follow each other in doc.items, at the place of
// the group's first member. normalizeGroupLayers() enforces both after every
// change (store.update → normalizeGroups) and on load.
// ─────────────────────────────────────────────────────────────
import type { DesignDoc, Item } from './types';

/**
 * A group spanning several layers is moved into the layer of its first member
 * (document order); members are made contiguous at that first member's place.
 */
export function normalizeGroupLayers(doc: DesignDoc): void {
  const members = new Map<string, Item[]>();
  for (const it of doc.items) {
    if (!it.groupId) continue;
    const list = members.get(it.groupId);
    if (list) list.push(it); else members.set(it.groupId, [it]);
  }
  if (!members.size) return;
  let split = false;
  for (const list of members.values()) {
    const layer = list[0].layerId;
    for (const m of list) if (m.layerId !== layer) m.layerId = layer;
    if (!split) {
      const first = doc.items.indexOf(list[0]);
      split = list.some((m, k) => doc.items[first + k] !== m);
    }
  }
  if (!split) return;
  const out: Item[] = [];
  const done = new Set<string>();
  for (const it of doc.items) {
    if (!it.groupId) { out.push(it); continue; }
    if (done.has(it.groupId)) continue;
    done.add(it.groupId);
    out.push(...members.get(it.groupId)!);
  }
  doc.items = out;
}

/**
 * Move the items `ids` (kept in their document order) into layer `layerId`,
 * inserted just before the item `beforeId` (a row of that layer that is not
 * moved) or, when null / not found, after the layer's last item.
 *
 * Members of a group that is only partly moved leave their group (it stays
 * behind), except members of `keepGroup` (reorder inside an entered group).
 */
export function moveItemsInDoc(doc: DesignDoc, ids: string[], layerId: string, beforeId: string | null, keepGroup: string | null = null): void {
  const set = new Set(ids);
  const moving = doc.items.filter(i => set.has(i.id));
  if (!moving.length) return;
  const rest = doc.items.filter(i => !set.has(i.id));
  const partial = new Set<string>();
  for (const it of rest) if (it.groupId) partial.add(it.groupId);
  for (const m of moving) {
    m.layerId = layerId;
    if (m.groupId && partial.has(m.groupId) && m.groupId !== keepGroup) delete m.groupId;
  }
  let at = beforeId ? rest.findIndex(i => i.id === beforeId) : -1;
  if (at < 0) {
    let last = -1;
    for (let k = rest.length - 1; k >= 0; k--) if (rest[k].layerId === layerId) { last = k; break; }
    at = last >= 0 ? last + 1 : rest.length;
  }
  rest.splice(at, 0, ...moving);
  doc.items = rest;
}

/** Move layer `id` just before layer `beforeLayerId` in doc.layers (null = last). */
export function moveLayerInDoc(doc: DesignDoc, id: string, beforeLayerId: string | null): void {
  const from = doc.layers.findIndex(l => l.id === id);
  if (from < 0) return;
  const [layer] = doc.layers.splice(from, 1);
  let at = beforeLayerId ? doc.layers.findIndex(l => l.id === beforeLayerId) : -1;
  if (at < 0) at = doc.layers.length;
  doc.layers.splice(at, 0, layer);
}
