// ─────────────────────────────────────────────────────────────
// Right-click menus: on the 3D view (an item / the selection, or empty
// space) and on the rows of the layers panel. Every entry runs an existing
// command (interaction/commands.ts, clipboard.ts…) — no logic of its own.
//
// Canvas: a secondary press released within 4 px opens the menu; a secondary
// DRAG keeps panning the view (OrbitControls). On macOS a Ctrl-click is a
// secondary click: Ctrl-drag pans, Ctrl-click without moving opens the menu.
// Right-clicking an unselected item selects it (or its group) first; on a
// selected item the selection is kept.
// ─────────────────────────────────────────────────────────────
import type { ViewportAPI } from '../core/contracts';
import { store } from '../core/store';
import { soleGroup, selectionHasGroups } from '../core/groups';
import { t } from '../core/i18n';
import * as cmd from '../interaction/commands';
import * as clip from '../interaction/clipboard';
import { ui } from '../interaction/context';
import { toggleEyedropper } from '../interaction/rotate-tool';
import { addSelectionToComponents } from './components';
import { openContextMenu, type CtxEntry } from './context-menu';
import { isMac, MOD, SHIFT } from './dom';

const CLICK_PX = 4;
const k = (key: string, shift = false) => `${shift ? SHIFT : ''}${MOD}${key}`;

type Pt = { x: number; y: number };

/** Clipboard entries shared by every menu. */
function pasteEntries(at: Pt | null, layerId?: string): CtxEntry[] {
  const has = clip.hasClipboard();
  return [
    { label: t('ctx.paste'), kbd: k('V'), disabled: !has, action: () => clip.paste({ mode: 'auto' }, layerId) },
    at && { label: t('ctx.pasteHere'), disabled: !has, action: () => clip.paste({ mode: 'at', clientX: at.x, clientY: at.y }, layerId) },
  ];
}

/** Menu of the current selection (canvas item, layers-panel item / group row). */
export function selectionMenu(at: Pt | null, head: CtxEntry[] = []): CtxEntry[] {
  const sel = store.selectedItems();
  if (!sel.length) return [];
  const editable = cmd.editableSelection();
  const noEdit = !editable.length;
  const sole = soleGroup(store.selection, store.visibleItems());
  const hasGroups = selectionHasGroups(store.selection, store.items);
  const layerIds = [...new Set(sel.map(i => i.layerId))];
  const oneLayer = layerIds.length === 1 ? store.getLayer(layerIds[0]) : undefined;
  const blocks = editable.filter(i => i.kind === 'block');
  const collideOn = blocks.every(b => b.kind === 'block' && b.collide !== false);
  return [
    ...head, head.length ? '-' : null,
    { label: t('ctx.copy'), kbd: k('C'), action: () => clip.copySelection() },
    { label: t('ctx.cut'), kbd: k('X'), disabled: !clip.canCut(), action: () => clip.cutSelection() },
    ...pasteEntries(at),
    { label: t('common.duplicate'), kbd: k('D'), action: () => cmd.duplicate('x') },
    { label: t('common.delete'), kbd: '⌫', disabled: noEdit, action: () => cmd.deleteSelection() },
    '-',
    sel.length > 1 && !sole && { label: t('group.group'), kbd: k('G'), disabled: editable.length < 2, action: () => cmd.groupSelection() },
    hasGroups && { label: t('group.ungroup'), kbd: k('G', true), disabled: noEdit, action: () => cmd.ungroupSelection() },
    !!store.enteredGroup && { label: t('group.selectWholeTip'), kbd: t('key.esc'), action: () => store.exitGroup() },
    '-',
    {
      label: t('ctx.moveToLayer'),
      submenu: [
        ...store.doc.layers.map(l => ({
          label: l.name,
          checked: layerIds.length === 1 && l.id === layerIds[0],
          disabled: l.locked,
          action: () => cmd.moveSelectionToLayer(l.id),
        })),
        '-',
        { label: t('ctx.newLayerWith'), action: () => cmd.moveSelectionToNewLayer() },
      ],
    },
    {
      label: t('insp.rotation'), disabled: noEdit,
      submenu: [
        { label: t('ctx.rotPlus'), kbd: 'R', action: () => cmd.rotateSelection(cmd.ROT_STEP, 'z') },
        { label: t('ctx.rotMinus'), kbd: `${SHIFT}R`, action: () => cmd.rotateSelection(-cmd.ROT_STEP, 'z') },
        '-',
        { label: t('ctx.tiltX'), kbd: 'X', action: () => cmd.rotateSelection(90, 'x') },
        { label: t('ctx.tiltY'), kbd: 'Y', action: () => cmd.rotateSelection(90, 'y') },
        '-',
        { label: t('ctx.eyedropper'), checked: ui.eyedropper, action: () => toggleEyedropper() },
      ],
    },
    blocks.length > 0 && { label: t('insp.collisions'), checked: collideOn, action: () => cmd.setCollisions(!collideOn) },
    '-',
    { label: `${t('comp.addTitle')}…`, action: () => { void addSelectionToComponents(); } },
    { label: t('ctx.frameSel'), kbd: 'F', action: () => cmd.frameSelection() },
    oneLayer && '-',
    oneLayer && { label: t('ctx.hideLayer', { name: oneLayer.name }), action: () => { cmd.patchLayer(oneLayer.id, { visible: false }); store.select([]); } },
    oneLayer && { label: t(oneLayer.locked ? 'ctx.unlockLayer' : 'ctx.lockLayer', { name: oneLayer.name }), action: () => cmd.patchLayer(oneLayer.id, { locked: !oneLayer.locked }) },
  ];
}

/** Menu of empty canvas space. */
export function canvasMenu(at: Pt): CtxEntry[] {
  const s = store.settings;
  const any = store.visibleItems().length > 0;
  return [
    ...pasteEntries(at),
    '-',
    { label: t('sc.selectAll'), kbd: k('A'), disabled: !any, action: () => cmd.selectAll() },
    { label: t('sc.deselect'), kbd: t('key.esc'), disabled: !store.selection.length, action: () => { store.enteredGroup = null; store.select([]); } },
    '-',
    { label: t('sc.fit'), kbd: store.selection.length ? undefined : 'F', action: () => cmd.zoomToFit() },
    { label: t('ctx.grid'), kbd: 'G', checked: s.showGrid, action: () => cmd.toggleSetting('showGrid') },
    { label: t('ctx.dims'), kbd: 'M', checked: s.measureItems, action: () => cmd.toggleSetting('measureItems') },
  ];
}

/** Menu of a layer header row in the layers panel. */
export function layerMenu(layerId: string, hooks: { rename(): void }): CtxEntry[] {
  const l = store.getLayer(layerId);
  if (!l) return [];
  const sel = store.selectedItems();
  const allHere = sel.length > 0 && sel.every(i => i.layerId === layerId);
  const n = store.items.filter(i => i.layerId === layerId).length;
  return [
    { label: `${t('common.rename')}…`, kbd: 'F2', action: hooks.rename },
    { label: t('ctx.makeActive'), checked: store.doc.activeLayerId === layerId, action: () => cmd.setActiveLayer(layerId) },
    '-',
    { label: l.visible ? t('layers.hideAria') : t('layers.showAria'), action: () => cmd.patchLayer(layerId, { visible: !l.visible }) },
    { label: l.locked ? t('layers.unlockAria') : t('layers.lockAria'), action: () => cmd.patchLayer(layerId, { locked: !l.locked }) },
    '-',
    { label: t('ctx.selectLayer'), disabled: !n || !l.visible, action: () => { store.enteredGroup = null; store.select(store.items.filter(i => i.layerId === layerId).map(i => i.id)); } },
    { label: t('ctx.moveSelHere'), disabled: !sel.length || l.locked || allHere, action: () => cmd.moveSelectionToLayer(layerId) },
    { label: t('ctx.pasteInLayer'), kbd: undefined, disabled: !clip.hasClipboard() || l.locked, action: () => clip.paste({ mode: 'auto' }, layerId) },
    '-',
    { label: t('layers.new'), action: () => cmd.addLayer() },
    { label: t('ctx.deleteLayer'), destructive: true, disabled: store.doc.layers.length <= 1, action: () => cmd.deleteLayer(layerId) },
  ];
}

/** Open the menu for the canvas point (client px): the item under it, else empty space. */
export function openCanvasMenu(vp: ViewportAPI, x: number, y: number) {
  const id = vp.pickItem(x, y);
  store.setHover(null);
  if (id) {
    if (!store.selection.includes(id)) store.select([id]);
    openContextMenu(x, y, selectionMenu({ x, y }), { label: t('ctx.aria') });
  } else {
    openContextMenu(x, y, canvasMenu({ x, y }), { label: t('ctx.aria') });
  }
}

export function installCanvasContextMenu(vp: ViewportAPI) {
  const el = vp.container;
  const canvas = () => vp.getRenderer().domElement;
  let down: { pid: number; x0: number; y0: number; maxD: number } | null = null;
  el.addEventListener('pointerdown', (e) => {
    down = null;
    if (e.target !== canvas() || e.pointerType === 'touch' || vp.isWalking()) return;
    const secondary = e.button === 2 || (isMac && e.ctrlKey && e.button === 0);
    if (!secondary || ui.gesture !== 'none') return;
    down = { pid: e.pointerId, x0: e.clientX, y0: e.clientY, maxD: 0 };
  }, true);
  window.addEventListener('pointermove', (e) => {
    if (down && e.pointerId === down.pid) down.maxD = Math.max(down.maxD, Math.hypot(e.clientX - down.x0, e.clientY - down.y0));
  }, true);
  window.addEventListener('pointerup', (e) => {
    if (!down || e.pointerId !== down.pid) return;
    const d = down; down = null;
    if (d.maxD >= CLICK_PX || vp.isWalking()) return; // a right-drag: it panned
    openCanvasMenu(vp, e.clientX, e.clientY);
  }, true);
  window.addEventListener('pointercancel', () => { down = null; }, true);
}
