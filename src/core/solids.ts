// ─────────────────────────────────────────────────────────────
// Compound solids. Most items are one solid box (their oriented box, see
// core/obb.ts). Some objects are open structures that other objects fit
// into or under (loft bed, tables): they list their solid parts as boxes in
// local coordinates ([0,w] × [0,d] × [0,h], unrotated, FRONT at y = 0).
// Those boxes then replace the overall box for:
//   · collisions (interaction/placement.ts collisionBoxes),
//   · magnetism (each part's faces are snap targets),
//   · picking / the surface under the pointer (render/viewport.ts): the
//     empty space between the parts is see-through, so a click there
//     reaches what stands underneath,
//   · stacking: only parts flagged `top` are surfaces to put objects on,
//   · walk-mode / game colliders.
// Hook per shape (SOLID_HOOKS); add one to give another object type
// compound collisions.
// ─────────────────────────────────────────────────────────────
import type { BlockItem, BlockShape, Item, Vec3 } from './types';
import { itemOBB, toFrame, fromFrame, type OBB } from './obb';
import { frameMatrix } from './orient';
import { localSize } from './kallax';
import { loftSolids } from './objects-loft';
import { tableSolids } from './objects-params';

/** A solid part in local coordinates; `top`: other objects may be put on it. */
export interface LocalSolid {
  min: [number, number, number];
  max: [number, number, number];
  top?: boolean;
}

/** A solid part in the world: an oriented box (same frame angle as its item). */
export interface Solid extends OBB {
  top: boolean;
}

const SOLID_HOOKS: Partial<Record<BlockShape, (it: BlockItem) => LocalSolid[]>> = {
  loft: loftSolids,
  table: tableSolids,
};

/** Shapes with compound solids. */
export function hasSolids(it: Item): boolean {
  return it.kind === 'block' && !!it.shape && !!SOLID_HOOKS[it.shape];
}

/** Local solid parts of an item, or null (single box). */
export function localSolids(it: Item): LocalSolid[] | null {
  if (it.kind !== 'block' || !it.shape) return null;
  const fn = SOLID_HOOKS[it.shape];
  if (!fn) return null;
  const out = fn(it);
  return out.length ? out : null;
}

/**
 * World solids of an item (at `pos`, its AABB min corner — default: its
 * position), or null for single-box items. Rotation-aware: any angle about
 * Z, quarter-turn tilts (the parts share the item's frame).
 */
export function itemSolids(it: Item, pos: Vec3 = it.position): Solid[] | null {
  const local = localSolids(it);
  if (!local) return null;
  const o = itemOBB(it, pos);
  const ls = localSize(it);
  const m = frameMatrix(it);
  const cf = toFrame(o.c, o.a);
  const am = m.map(Math.abs);
  return local.map(b => {
    const lc = [(b.min[0] + b.max[0]) / 2 - ls.w / 2, (b.min[1] + b.max[1]) / 2 - ls.d / 2, (b.min[2] + b.max[2]) / 2 - ls.h / 2];
    const lh = [(b.max[0] - b.min[0]) / 2, (b.max[1] - b.min[1]) / 2, (b.max[2] - b.min[2]) / 2];
    const f = {
      x: cf.x + m[0] * lc[0] + m[1] * lc[1] + m[2] * lc[2],
      y: cf.y + m[3] * lc[0] + m[4] * lc[1] + m[5] * lc[2],
      z: cf.z + m[6] * lc[0] + m[7] * lc[1] + m[8] * lc[2],
    };
    const h = {
      x: am[0] * lh[0] + am[1] * lh[1] + am[2] * lh[2],
      y: am[3] * lh[0] + am[4] * lh[1] + am[5] * lh[2],
      z: am[6] * lh[0] + am[7] * lh[1] + am[8] * lh[2],
    };
    // a tilted item turns "up" away from Z: only parts whose top stays a top are surfaces
    const up = m[8] > 0.5;
    return { c: fromFrame(f, o.a), h, a: o.a, top: !!b.top && up };
  });
}

/** Solids of an item, or its single oriented box (a surface). */
export function itemParts(it: Item, pos: Vec3 = it.position): Solid[] {
  return itemSolids(it, pos) ?? [{ ...itemOBB(it, pos), top: true }];
}
