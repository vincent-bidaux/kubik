// ─────────────────────────────────────────────────────────────
// Loft bed with a landing ("Mezzanine avec palier"): a parametric, non-IKEA
// object modelled on a real white pine loft bed (no price, no product link).
//
// Seen from the front (the ladder side), landing on the RIGHT by default
// (`item.mirror` = landing on the left). Local axes as every object:
// x along the length, y along the depth with the FRONT at y = 0, z up.
//
//   y = 0 … ladder           the ladder leans against the landing's front
//   y = ladder … d           the structure (pillars, width `width`)
//   x = 0 … bed              bed block, pillar to pillar (head end at x = 0)
//   x = bed − P … w          landing block (shares the middle pillars)
//
// All measures are OUTSIDE of the 5.5 cm square pillars, as the user took
// them: bed 211, landing 51 (inside 40), width 98 (inside 87), pillars 201,
// landing top 129 with 9 cm aprons below it (free entry 118), lowest wood
// under the bed (side boards, centre beam) 161.5, slats 2 cm higher (deck
// 163.5), ladder foot 59 cm in front of the pillars (treads 28 cm apart
// along the stringers).
//
// Parameters live in `item.opts` (core/types.ts ObjOpts, `loft*` keys);
// `item.size` is derived (syncParam in core/objects-params.ts):
//   w = bed + landing − P, d = width + ladder, h = height.
//
// `loftSolids` lists the solid parts (pillars, deck, rails, landing,
// stretchers, ladder…) used instead of the overall box for collisions,
// magnetism, picking and stacking (core/solids.ts): other objects fit under
// the deck and under the landing.
// ─────────────────────────────────────────────────────────────
import type { ObjectColor, ObjectDef, ObjectVariant } from './objects';
import type { ObjOpts, Size3 } from './types';
import type { LocalSolid } from './solids';

/** Pillar section (square). */
export const LOFT_P = 5.5;
/** Board thickness (rails, side boards, aprons). */
export const LOFT_T = 2.5;
/** Rail height (guard rails, back stretchers). */
export const LOFT_RAIL = 8;
/** Landing aprons (under the platform). */
export const LOFT_APRON = 9;
/** Side board at deck level: from DECK − 2 (lowest wood under the bed) to DECK + 8. */
export const LOFT_BOARD_DOWN = 2, LOFT_BOARD_UP = 8;
/** Landing platform board thickness (top at landH), aprons below it. */
export const LOFT_PLATFORM = 2;
/** Mattress (90 × 200) thickness and pillow. */
export const LOFT_MATTRESS = 15;
export const LOFT_MAT_W = 90;
/** Ladder stringer: 3 cm thick (x) × 7 cm deep (across the slope); treads 9 cm deep. */
export const LOFT_STRINGER_T = 3, LOFT_STRINGER_D = 7, LOFT_TREAD_D = 9, LOFT_TREAD_T = 2.5;
/** Stringer tops rise this much above the landing. */
export const LOFT_LADDER_OVER = 3;

export interface LoftDims {
  /** Bed block length (outer, pillar to pillar), landing block length, width (depth without the ladder). */
  bed: number; land: number; width: number;
  /** Landing top, deck (top of the slats), pillar top = overall height. */
  landH: number; deck: number; height: number;
  /** Ladder foot projection in front of the pillars, number of treads. */
  ladder: number; steps: number;
  mattress: boolean;
  /** Horizontal bars on the back (wall) side, under the bed and under the landing. */
  bars: boolean;
}

export const LOFT_DEFAULT: LoftDims = { bed: 211, land: 51, width: 98, landH: 129, deck: 163.5, height: 201, ladder: 59, steps: 4, mattress: true, bars: true };
export const LOFT_LIMITS = {
  bed: [100, 400], land: [30, 150], width: [60, 220], landH: [40, 220], deck: [40, 260], height: [60, 300], ladder: [20, 200], steps: [3, 6],
} as const;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/**
 * Parameters of a loft bed item, clamped and made consistent: the landing
 * and the deck below the pillar top (the deck leaves room for its side board,
 * the landing for its rails), the landing wider than two pillars.
 */
export function loftDims(o: { opts?: ObjOpts }): LoftDims {
  const p = o.opts ?? {};
  const L = LOFT_LIMITS;
  const bed = clamp(num(p.loftBed, LOFT_DEFAULT.bed), L.bed[0], L.bed[1]);
  const land = clamp(num(p.loftLand, LOFT_DEFAULT.land), L.land[0], L.land[1]);
  const width = clamp(num(p.loftWidth, LOFT_DEFAULT.width), L.width[0], L.width[1]);
  const height = clamp(num(p.loftH, LOFT_DEFAULT.height), L.height[0], L.height[1]);
  const deck = clamp(num(p.loftDeck, LOFT_DEFAULT.deck), Math.min(L.deck[0], height - LOFT_BOARD_UP), height - LOFT_BOARD_UP);
  const landH = clamp(num(p.loftLandH, LOFT_DEFAULT.landH), Math.min(L.landH[0], height - LOFT_RAIL), height - LOFT_RAIL);
  const ladder = clamp(num(p.loftLadder, LOFT_DEFAULT.ladder), L.ladder[0], L.ladder[1]);
  const steps = Math.round(clamp(num(p.loftSteps, LOFT_DEFAULT.steps), L.steps[0], L.steps[1]));
  return { bed, land, width, landH, deck, height, ladder, steps, mattress: p.loftMattress !== false, bars: p.loftBars !== false };
}

/** Overall box: length × depth (ladder included) × height. */
export function loftSize(d: LoftDims): Size3 {
  const r = (v: number) => Math.round(v * 100) / 100;
  return { w: r(d.bed + d.land - LOFT_P), d: r(d.width + d.ladder), h: r(d.height) };
}

/** The opts written back after an edit (only non-default values are kept). */
export function loftOpts(d: LoftDims, prev?: ObjOpts): ObjOpts {
  const out: ObjOpts = { ...(prev ?? {}) };
  for (const k of ['loftBed', 'loftLand', 'loftWidth', 'loftLandH', 'loftDeck', 'loftH', 'loftLadder', 'loftSteps', 'loftMattress', 'loftBars'] as const) delete out[k];
  out.loftBed = d.bed; out.loftLand = d.land; out.loftWidth = d.width; out.loftLandH = d.landH;
  out.loftDeck = d.deck; out.loftH = d.height; out.loftLadder = d.ladder; out.loftSteps = d.steps;
  if (!d.mattress) out.loftMattress = false;
  if (!d.bars) out.loftBars = false;
  return out;
}

const C = (id: string, hex: string, hex2: string, hex3: string): ObjectColor => ({ id, labelKey: `obj.loft.c.${id}`, hex, hex2, hex3 });
/** Structure / slats (pine) / mattress + pillow. */
export const LOFT_COLORS: ObjectColor[] = [
  C('white', '#f2f1ec', '#d9b98a', '#dfe4ea'),
  C('pine', '#dcc08f', '#cfa76f', '#dfe4ea'),
  C('black', '#2b2b2c', '#d9b98a', '#dfe4ea'),
];
const LOFT_SIZE = loftSize(LOFT_DEFAULT);
export const LOFT_VARIANTS: ObjectVariant[] = [
  { id: 'landing', labelKey: 'obj.loft.landing', nameKey: 'obj.loft.name', icon: 'loft', size: LOFT_SIZE, colors: LOFT_COLORS },
];
export const LOFT_DEF: ObjectDef = {
  shape: 'loft', group: 'objects', labelKey: 'obj.loft', icon: 'loft', size: LOFT_SIZE, editable: [],
  defaultVariant: 'landing', variants: LOFT_VARIANTS,
};

// ── layout (shared by the geometry and the solids) ───────────
export interface LoftLayout {
  d: LoftDims;
  W: number; D: number; H: number;
  /** Structure front face (y), back face (y = D). */
  y0: number;
  /** Middle (shared) pillar x range, landing block outer end. */
  xm0: number; xm1: number;
  /** Ladder x range (= landing inner width) in UNMIRRORED coordinates. */
  lx0: number; lx1: number;
  /** Deck side board bottom / top. */
  bz0: number; bz1: number;
  /** Guard rails above the deck: z ranges (bottom to top). */
  deckRails: [number, number][];
  /** Guard rails above the landing: z ranges. */
  landRails: [number, number][];
  /** Tread top heights. */
  treads: number[];
}

export function loftLayout(d: LoftDims): LoftLayout {
  const P = LOFT_P, R = LOFT_RAIL;
  const s = loftSize(d);
  const y0 = d.ladder;
  const xm0 = d.bed - P, xm1 = d.bed;
  const bz0 = d.deck - LOFT_BOARD_DOWN, bz1 = Math.min(d.deck + LOFT_BOARD_UP, d.height);
  // deck rails: top rail flush with the pillar tops, a middle rail half way
  const deckRails: [number, number][] = [];
  const free = d.height - bz1;
  if (free >= R + 4) {
    deckRails.push([d.height - R, d.height]);
    if (free >= 2 * R + 12) {
      const mid = (bz1 + d.height - R) / 2;
      deckRails.push([mid - R / 2, mid + R / 2]);
    }
  }
  // landing rails: evenly spaced up to the pillar top, gaps ≈ 10 cm
  const landRails: [number, number][] = [];
  const span = d.height - d.landH;
  const n = Math.max(0, Math.min(6, Math.round(span / (R + 10))));
  if (n > 0) {
    const g = span / n - R;
    for (let k = 0; k < n; k++) { const top = d.height - k * (R + g); landRails.push([top - R, top]); }
  }
  const treads: number[] = [];
  for (let k = 1; k <= d.steps; k++) treads.push((k * d.landH) / (d.steps + 1));
  return { d, W: s.w, D: s.d, H: s.h, y0, xm0, xm1, lx0: xm1, lx1: s.w - P, bz0, bz1, deckRails, landRails, treads };
}

/**
 * Back (wall side) bars, as in the photos: one under the bed (≈ 60 cm, the
 * power strip rests on it), two under the landing (≈ 35 and 80 cm). Each
 * [x0, x1, z0, z1] (unmirrored); none when `bars` is off or no room.
 */
export function loftBars(L: LoftLayout): [number, number, number, number][] {
  if (!L.d.bars) return [];
  const R = LOFT_RAIL, out: [number, number, number, number][] = [];
  const under = (top: number, z: number) => z + R < top - 4;
  if (under(L.bz0, 56)) out.push([LOFT_P, L.xm0, 56, 56 + R]);
  const lz = L.d.landH - LOFT_PLATFORM - LOFT_APRON;
  for (const z of [31, 76]) if (under(lz, z)) out.push([L.xm1, L.W - LOFT_P, z, z + R]);
  return out;
}

/**
 * Ladder stringer profile in the (y, z) plane: front edge from the floor at
 * y = 0 up to (y0, landH + over), back edge 7 cm behind it (perpendicular to
 * the slope), cut flat on the floor and vertical against the landing.
 * Returns the 4 corners (CCW seen from +x) and the slope helpers.
 */
export function ladderProfile(L: LoftLayout) {
  const y0 = L.y0, zt = Math.min(L.d.landH + LOFT_LADDER_OVER, L.H);
  const len = Math.hypot(y0, zt);
  // unit normal pointing back / down (y > 0, z < 0)
  const ny = zt / len, nz = -y0 / len;
  const k = LOFT_STRINGER_D;
  // front line: y = z · y0 / zt ; back line: points p + k·n
  const yFront = (z: number) => (z * y0) / zt;
  const yBack = (z: number) => ((z - k * nz) * y0) / zt + k * ny;
  // the back line meets the landing plane y = y0 at z = zb (solve yBack(z) = y0)
  const zb = (y0 - k * ny) * zt / y0 + k * nz;
  const pts: [number, number][] = [[0, 0], [yBack(0), 0], [y0, zb], [y0, zt]];
  return { pts, yFront, yBack, zt, zb };
}

/**
 * Solid parts in local coordinates (landing on the right; mirrored for
 * `mirror`). `top`: a surface other objects can be put on (mattress / deck,
 * landing). Coarse on purpose: pillars, deck slab + board lips, each guard
 * rail, the landing slab, stretchers, and the ladder as stacked slices.
 */
export function loftSolids(o: { opts?: ObjOpts; mirror?: boolean }): LocalSolid[] {
  const d = loftDims(o), L = loftLayout(d);
  const P = LOFT_P, T = LOFT_T, R = LOFT_RAIL;
  const { W, D, H, y0, xm0, xm1, bz0, bz1 } = L;
  const out: LocalSolid[] = [];
  const box = (x0: number, yy0: number, z0: number, x1: number, yy1: number, z1: number, top = false) => {
    if (x1 - x0 < 0.01 || yy1 - yy0 < 0.01 || z1 - z0 < 0.01) return;
    out.push({ min: [x0, yy0, z0], max: [x1, yy1, z1], ...(top ? { top: true } : {}) });
  };
  // pillars
  for (const x of [0, xm0, W - P]) for (const y of [y0, D - P]) box(x, y, 0, x + P, y + P, H);
  // bed deck: slab (side boards + slats + centre beam) and board lips above the slats
  box(0, y0, bz0, d.bed, D, d.deck, !d.mattress);
  box(P, y0, d.deck, xm0, y0 + T, bz1);
  box(P, D - T, d.deck, xm0, D, bz1);
  box(0, y0 + P, d.deck, T, D - P, bz1);
  box(xm1 - T, y0 + P, d.deck, xm1, D - P, bz1);
  if (d.mattress) {
    const mw = Math.min(LOFT_MAT_W, d.width - 2 * T);
    const my = y0 + (d.width - mw) / 2;
    box(P, my, d.deck, xm0, my + mw, d.deck + LOFT_MATTRESS, true);
  }
  // guard rails above the deck: both long sides, both ends
  for (const [z0, z1] of L.deckRails) {
    box(P, y0, z0, xm0, y0 + T, z1);
    box(P, D - T, z0, xm0, D, z1);
    box(0, y0 + P, z0, T, D - P, z1);
    box(xm1 - T, y0 + P, z0, xm1, D - P, z1);
  }
  // landing: platform + aprons (one slab, its top is a surface), rails at the outer end and the back
  box(xm1, y0, d.landH - LOFT_PLATFORM - LOFT_APRON, W - P, D, d.landH, true);
  for (const [z0, z1] of L.landRails) {
    box(W - T, y0 + P, z0, W, D - P, z1);
    box(xm1, D - T, z0, W - P, D, z1);
  }
  // stretchers on the back (wall) side: under the bed, under the landing
  for (const [x0, x1, z0, z1] of loftBars(L)) box(x0, D - T, z0, x1, D, z1);
  // ladder: slices along its slope (the landing is the last step)
  const lp = ladderProfile(L);
  const n = d.steps + 1;
  for (let k = 0; k < n; k++) {
    const z0 = (k * d.landH) / n, z1 = k === n - 1 ? lp.zt : ((k + 1) * d.landH) / n;
    box(L.lx0, Math.max(0, lp.yFront(z0)), z0, L.lx1, Math.min(y0, lp.yBack(z1)), z1);
  }
  if (o.mirror) for (const b of out) { const x0 = b.min[0]; b.min[0] = W - b.max[0]; b.max[0] = W - x0; }
  return out;
}
