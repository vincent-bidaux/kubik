// "Calque" popup of the inspector (one item, a group or a multi-selection):
// moves every selected item / group to the chosen layer (commands.moveSelectionToLayer,
// one undo step). Mixed selection → "Plusieurs calques"; locked layers can't be chosen.
import type { Item } from '../core/types';
import { store } from '../core/store';
import { t } from '../core/i18n';
import { h } from './dom';
import { icon } from './icons';
import { moveSelectionToLayer } from '../interaction/commands';

const MIXED = '__mixed__';

export function layerPicker(): { el: HTMLElement; update(items: Item[]): void } {
  const sel = h('select', { class: 'popup layer-picker', 'aria-label': t('common.layer') });
  const el = h('div', { class: 'popup-wrap' }, sel, icon('chevronDown', 12, 'popup-chev'));
  let current = '';
  sel.addEventListener('change', () => {
    const v = sel.value;
    if (v && v !== MIXED && !moveSelectionToLayer(v)) sel.value = current; // refused: show the real state again
  });
  return {
    el,
    update(items) {
      const ids = [...new Set(items.map(i => i.layerId))];
      const mixed = ids.length > 1;
      const key = `${mixed ? 'm' : ids[0]}|${store.doc.layers.map(l => `${l.id}:${l.name}:${l.locked ? 1 : 0}`).join(';')}`;
      if (sel.dataset.key !== key) {
        sel.replaceChildren(
          ...(mixed ? [h('option', { value: MIXED, disabled: true }, t('insp.mixedLayers'))] : []),
          ...store.doc.layers.map(l => h('option', { value: l.id, disabled: l.locked && !ids.includes(l.id) ? true : undefined }, l.locked ? `${l.name} — ${t('layers.lockedAria')}` : l.name)));
        sel.dataset.key = key;
      }
      current = mixed ? MIXED : ids[0] ?? '';
      sel.value = current;
      sel.classList.toggle('mixed', mixed);
    },
  };
}
