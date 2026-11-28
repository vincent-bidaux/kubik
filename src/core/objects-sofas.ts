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
//
// VIMLE armrests ("Accoudoirs"): IKEA sells every VIMLE sofa with narrow
// (15 cm) or wide armrests ("avec accoudoirs larges"). The wide arm width
// could not be read on an IKEA page: 22.5 cm is derived from the user's own
// VIMLE 3 places + méridienne with wide armrests, measured 267 cm wide
// (252 − 2 × 15 + 2 × 22.5). Widths with wide arms: 210 / 256 / 267 cm.
// Stored on the item as `opts.arms` ('narrow' | 'wide'); absent = narrow
// (documents saved before the option). New méridiennes default to wide.
// ─────────────────────────────────────────────────────────────
import type { ObjectColor, ObjectDef, ObjectVariant } from './objects';
import type { BlockItem, Size3, SofaArms } from './types';
import { orientDir, orientSize } from './orient';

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
    // with wide armrests: 210 cm; S69400543 = VIMLE 2-seat sofa with wide armrests, Gunnared beige (EU article)
    arms: { def: 'narrow', wideUrl: `${FR}-s69400543/`, widePrice: 749, widePriceApprox: true },
  },
  {
    // VIMLE 3 places: 241 × 98 × 83, seat width 211 (3 seat sections of ~70).
    id: 'vimle3', groupKey: VIMLE, labelKey: 'obj.sofa.vimle3', nameKey: 'obj.sofa.vimle3.name', icon: 'sofa',
    size: S(241, 98, 83), colors: VIMLE_COLORS,
    url: `${FR}vimle-canape-3-places-gunnared-beige-s19399033/`,
    price: 899, priceApprox: true, // estimate (FR price not confirmed)
    // with wide armrests: 256 cm; S69401335 = VIMLE 3-seat sofa with wide armrests, Gunnared beige (EU article)
    arms: { def: 'narrow', wideUrl: `${FR}-s69401335/`, widePrice: 899, widePriceApprox: true },
  },
  {
    // VIMLE 3 places avec méridienne: 2-seat section + chaise longue section (seat 81 × 125,
    // storage under the seat, lifting lid), 252 × 164 × 83 (sofa depth 98).
    id: 'vimle3m', groupKey: VIMLE, labelKey: 'obj.sofa.vimle3m', nameKey: 'obj.sofa.vimle3m.name', icon: 'sofaChaise',
    noteKey: 'obj.sofa.vimle3m.note', size: S(252, 164, 83), colors: VIMLE_COLORS, chaise: true,
    url: `${FR}vimle-canape-3-places-avec-meridienne-gunnared-beige-s99399109/`,
    price: 1049, // ikea.com/fr, Gunnared beige / Kelinge beige
    // with wide armrests (default for new items): 267 cm, 1 049 € on ikea.com/fr (Gunnared gris moyen page)
    arms: { def: 'wide', wideUrl: `${FR}vimle-canape-3-places-avec-meridienne-av-accoudoirs-larges-gunnared-gris-moyen-s99401292/`, widePrice: 1049 },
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

// ── VIMLE armrests ───────────────────────────────────────────────────────
/** Width of one VIMLE armrest (cm). */
export const VIMLE_ARM: Record<SofaArms, number> = { narrow: 15, wide: 22.5 };

/** Armrest option of an item / draft: only for variants that offer it (null otherwise); absent = narrow. */
export function sofaArms(v: ObjectVariant | undefined, opts: { arms?: SofaArms } | undefined): SofaArms | null {
  if (!v?.arms) return null;
  return opts?.arms === 'wide' ? 'wide' : 'narrow';
}

/** Overall size of a variant with these armrests (the variant size is the narrow-arm one). */
export function sofaSize(v: ObjectVariant, arms: SofaArms | null): Size3 {
  if (!v.arms || arms !== 'wide') return { ...v.size };
  return { ...v.size, w: v.size.w + 2 * (VIMLE_ARM.wide - VIMLE_ARM.narrow) };
}

/** Product page / price of a variant with these armrests. */
export function sofaProduct(v: ObjectVariant, arms: SofaArms | null): { url?: string; price?: number; approx: boolean } {
  if (v.arms && arms === 'wide') {
    return { url: v.arms.wideUrl ?? v.url, price: v.arms.widePrice ?? v.price, approx: v.arms.widePrice != null ? !!v.arms.widePriceApprox : !!v.priceApprox };
  }
  return { url: v.url, price: v.price, approx: !!v.priceApprox };
}

/**
 * Change the armrests of a VIMLE item in place (draft of a store.update()):
 * new width, position kept "anchored": the chaise-longue end stays put (the
 * sofa grows / shrinks on the side away from the chaise, whichever side it is
 * on), plain sofas keep their centre. Works for any orientation (the item
 * position is the min corner of its world bounding box).
 */
export function applySofaArms(x: BlockItem, v: ObjectVariant, arms: SofaArms): void {
  if (!v.arms) return;
  const s0 = { ...x.size };
  const s1 = { ...s0, w: sofaSize(v, arms).w };
  x.opts = { ...(x.opts ?? {}), arms };
  if (Math.abs(s1.w - s0.w) < 1e-9) return;
  const a0 = orientSize(s0, x), a1 = orientSize(s1, x);
  const dw = s1.w - s0.w;
  // shift of the centre along the local X axis: chaise on the right (x = w) → keep the right end
  const shift = v.chaise ? (x.mirror ? dw / 2 : -dw / 2) : 0;
  const ex = orientDir(x, { x: 1, y: 0, z: 0 });
  const p = x.position;
  const c = { x: p.x + a0.w / 2 + ex.x * shift, y: p.y + a0.d / 2 + ex.y * shift, z: p.z + a0.h / 2 + ex.z * shift };
  const r = (n: number) => Math.round(n * 1000) / 1000;
  x.size = s1;
  x.position = { x: r(c.x - a1.w / 2), y: r(c.y - a1.d / 2), z: Math.max(0, r(c.z - a1.h / 2)) };
}
