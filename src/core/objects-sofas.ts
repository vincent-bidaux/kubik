// ─────────────────────────────────────────────────────────────
// Sofas: real IKEA models — VIMLE (modular, boxy), KIVIK (deep, wide low
// arms) and GLOSTAD (small, on slanted metal legs).
//
// Size = the sofa's overall W × D × H as listed by IKEA (item AABB). Local
// axes: w along X, d along Y with the FRONT (seat side) at y = 0, h up.
// Sofas with a chaise longue ("méridienne"): the chaise sits on the RIGHT
// seen from the front by default; `item.mirror` puts it on the left (the
// VIMLE chaise can be assembled on either side).
//
// Colours: `hex` = cover (upholstery), `hex2` = legs — geometry material
// group 1 (see render/furniture-sofas.ts). Hex values approximate the IKEA
// cover photos.
//
// Prices: IKEA France, regular price (Nov. 2026). Only the VIMLE 3 places
// avec méridienne price (1 049 €) was read on its ikea.com/fr page; the other
// ones could not be confirmed on ikea.com/fr and are estimates from the
// EU prices / the IKEA France range (flagged `priceApprox`: the shopping list
// says "prix estimé"). Product pages: ikea.com/fr links found for each model
// (default cover); `/fr/fr/p/-<article>/` links redirect to the product page.
// ─────────────────────────────────────────────────────────────
import type { ObjectColor, ObjectDef, ObjectVariant } from './objects';
import type { Size3 } from './types';

const S = (w: number, d: number, h: number): Size3 => ({ w, d, h });
const C = (id: string, hex: string, hex2: string): ObjectColor => ({ id, labelKey: `obj.sofa.c.${id}`, hex, hex2 });
const VIMLE = 'obj.sofa.gVimle', KIVIK = 'obj.sofa.gKivik', GLOSTAD = 'obj.sofa.gGlostad';
const FR = 'https://www.ikea.com/fr/fr/p/';

// legs
const VIMLE_LEG = '#1e1e20';     // small black plastic feet
const KIVIK_LEG = '#2a2623';     // small dark (black-brown) feet
const GLOSTAD_LEG = '#1c1c1e';   // black steel legs

/** VIMLE covers (washable, removable). */
const VIMLE_COLORS: ObjectColor[] = [
  C('gunnaredBeige', '#cbc0aa', VIMLE_LEG),
  C('gunnaredMediumGrey', '#8e8e8b', VIMLE_LEG),
  C('hillaredBeige', '#cdb99a', VIMLE_LEG),
  C('hillaredDarkBlue', '#323e55', VIMLE_LEG),
  C('djuparpDarkGrey', '#4b4c4f', VIMLE_LEG),
  C('djuparpDarkGreen', '#35473d', VIMLE_LEG),
  C('kelingeBeige', '#d4c9b5', VIMLE_LEG),
  C('hallarpGrey', '#9c9b97', VIMLE_LEG),
];
/** KIVIK covers. */
const KIVIK_COLORS: ObjectColor[] = [
  C('tresundAnthracite', '#4a4a4d', KIVIK_LEG),
  C('tresundLightBeige', '#d9d0c0', KIVIK_LEG),
  C('tibblebyBeigeGrey', '#b3ab9c', KIVIK_LEG),
  C('kelingeGreyTurquoise', '#6e8a8a', KIVIK_LEG),
  C('gunnaredBeige', '#cbc0aa', KIVIK_LEG),
];
/** GLOSTAD: fixed Knisa cover. */
const GLOSTAD_COLORS: ObjectColor[] = [
  C('knisaDarkGrey', '#55575a', GLOSTAD_LEG),
  C('knisaMediumBlue', '#4f6a8a', GLOSTAD_LEG),
];

export const SOFA_VARIANTS: ObjectVariant[] = [
  {
    // VIMLE 2 places: 195 × 98 × 83, seat 165 × 55, seat height 48, arms 15 wide × 68 high,
    // back frame 68 (83 with the back cushions), 6 cm under the frame.
    id: 'vimle2', groupKey: VIMLE, labelKey: 'obj.sofa.vimle2', nameKey: 'obj.sofa.vimle2.name', icon: 'sofaSmall',
    size: S(195, 98, 83), colors: VIMLE_COLORS,
    url: `${FR}vimle-canape-2-places-gunnared-beige-s89399893/`,
    price: 749, priceApprox: true, // estimate (FR price not confirmed)
  },
  {
    // VIMLE 3 places: 241 × 98 × 83, seat width 211 (3 seat sections of ~70).
    id: 'vimle3', groupKey: VIMLE, labelKey: 'obj.sofa.vimle3', nameKey: 'obj.sofa.vimle3.name', icon: 'sofa',
    size: S(241, 98, 83), colors: VIMLE_COLORS,
    url: `${FR}vimle-canape-3-places-gunnared-beige-s19399033/`,
    price: 899, priceApprox: true, // estimate (FR price not confirmed)
  },
  {
    // VIMLE 3 places avec méridienne: 2-seat section + chaise longue section (seat 81 × 125,
    // storage under the seat, lifting lid), 252 × 164 × 83 (sofa depth 98).
    id: 'vimle3m', groupKey: VIMLE, labelKey: 'obj.sofa.vimle3m', nameKey: 'obj.sofa.vimle3m.name', icon: 'sofaChaise',
    noteKey: 'obj.sofa.vimle3m.note', size: S(252, 164, 83), colors: VIMLE_COLORS, chaise: true,
    url: `${FR}vimle-canape-3-places-avec-meridienne-gunnared-beige-s99399109/`,
    price: 1049, // ikea.com/fr, Gunnared beige / Kelinge beige
  },
  {
    // KIVIK 2 places: 190 × 95 × 83, seat 140 × 60, seat height 45, wide low arms (~24 cm).
    id: 'kivik2', groupKey: KIVIK, labelKey: 'obj.sofa.kivik2', nameKey: 'obj.sofa.kivik2.name', icon: 'sofaSmall',
    size: S(190, 95, 83), colors: KIVIK_COLORS,
    url: `${FR}-s99482820/`, // KIVIK 2 places, Tresund anthracite
    price: 549, priceApprox: true, // estimate (FR price not confirmed)
  },
  {
    // KIVIK 3 places: 228 × 95 × 83, seat 180 × 60, seat height 45, pocket-spring seat cushions.
    id: 'kivik3', groupKey: KIVIK, labelKey: 'obj.sofa.kivik3', nameKey: 'obj.sofa.kivik3.name', icon: 'sofa',
    size: S(228, 95, 83), colors: KIVIK_COLORS,
    url: `${FR}kivik-canape-3-places-tresund-anthracite-s09482829/`,
    price: 649, priceApprox: true, // estimate: structure 460 € (BE) + cover; FR price not confirmed
  },
  {
    // GLOSTAD 2 places: 121 × 78 × 68, seat 114 × 54, seat height 41, 3.5 cm padded arms,
    // slanted black metal legs (23 cm under the seat), fixed Knisa cover.
    id: 'glostad2', groupKey: GLOSTAD, labelKey: 'obj.sofa.glostad2', nameKey: 'obj.sofa.glostad2.name', icon: 'sofaSmall',
    size: S(121, 78, 68), colors: GLOSTAD_COLORS,
    url: `${FR}-50489012/`, // GLOSTAD canapé 2 places, Knisa gris foncé
    price: 129, priceApprox: true, // estimate: EU price 119–129 €, FR price not confirmed
  },
];

export const SOFA_DEF: ObjectDef = {
  shape: 'sofa', group: 'objects', labelKey: 'obj.sofa', icon: 'sofa',
  size: SOFA_VARIANTS[1].size, editable: [],
  defaultVariant: 'vimle3',
  variants: SOFA_VARIANTS,
};
