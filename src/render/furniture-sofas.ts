// ─────────────────────────────────────────────────────────────
// Sofa geometry (IKEA VIMLE, KIVIK, GLOSTAD — see core/objects-sofas.ts).
//
// Local space: the sofa occupies [0,w] × [0,d] × [0,h], seat side (front) at
// y = 0, Z up. Each model is built at its nominal IKEA size from upholstered
// "soft boxes" (rounded-rectangle rings lofted bottom → top: rounded plan
// corners, rounded top / bottom edges, optional leaning front / back faces),
// plus legs (frusta: exact view-dependent silhouettes), then fitted to the
// item size. Chaise-longue models are built with the chaise on the right and
// mirrored (x → w − x) for `item.mirror`.
//
// Edges: each soft box draws its rounded edges as single lines through the
// middle of the roundings (top / bottom outline, 4 corner meridians), like a
// box drawing with softened corners — a clean technical drawing from any view.
//
// Material groups (finish colours, game): 0 = cover, 1 = legs.
// VIMLE armrests: narrow (15 cm) or wide (22.5 cm) — `item.opts.arms`.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Size3 } from '../core/types';
import { variantOf } from '../core/objects';
import { VIMLE_ARM } from '../core/objects-sofas';
import type { SofaArms } from '../core/types';
import { lineGeo, pushCircle, pushSeg, type Frustum, type ItemGeometry } from './item-geometry';
import { loftRings, rodGeo, roundRectPts, type Ring } from './furniture-objects';

type Target = 'outer' | 'inner';
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UP = v3(0, 0, 1);
/** Segments per plan corner / per edge rounding (even: the middle point is a vertex). */
const SEG = 4, K = 4;

class SofaParts {
  faces: THREE.BufferGeometry[][] = [[], []];
  outer: number[] = [];
  inner: number[] = [];
  frusta: Frustum[] = [];
  line(t: Target, pts: THREE.Vector3[], closed = false) {
    const out = t === 'outer' ? this.outer : this.inner;
    for (let i = 0; i + 1 < pts.length; i++) pushSeg(out, pts[i].x, pts[i].y, pts[i].z, pts[i + 1].x, pts[i + 1].y, pts[i + 1].z);
    if (closed && pts.length > 2) { const a = pts[pts.length - 1], b = pts[0]; pushSeg(out, a.x, a.y, a.z, b.x, b.y, b.z); }
  }
  /** Vertical round leg (frustum), bottom circle drawn (the top one is hidden under the frame). */
  leg(cx: number, cy: number, z0: number, z1: number, r0: number, r1: number) {
    const g = new THREE.CylinderGeometry(r1, r0, z1 - z0, 24, 1, false);
    g.rotateX(Math.PI / 2);
    g.translate(cx, cy, (z0 + z1) / 2);
    this.faces[1].push(g);
    pushCircle(this.outer, v3(cx, cy, z0), UP, r0, 32);
    this.frusta.push({ a: v3(cx, cy, z0), b: v3(cx, cy, z1), ra: r0, rb: r1 });
  }
  /** Slanted round rod (metal legs), foot circle drawn. */
  rod(a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number) {
    this.faces[1].push(rodGeo(a, b, ra, rb, 20));
    pushCircle(this.outer, a, b.clone().sub(a).normalize(), ra, 24);
    this.frusta.push({ a: a.clone(), b: b.clone(), ra, rb });
  }
}

/** Upholstered block: plan x0..x1; y range y0..y1 at z0, yt0..yt1 at z1 (linear in between). */
interface Soft {
  x0: number; x1: number; z0: number; z1: number;
  y0: number; y1: number; yt0?: number; yt1?: number;
  /** Top / bottom edge rounding radius, plan corner radius (≥ both). */
  rt: number; rb?: number; rc?: number;
  group?: 0 | 1;
  lines?: Target;
  /** Extra horizontal seam lines (z) on the side band. */
  seams?: number[];
  /** Skip the bottom outline (block sitting on another one). */
  noBottom?: boolean;
}

function soft(P: SofaParts, s: Soft) {
  const H = s.z1 - s.z0;
  let rt = s.rt, rb = s.rb ?? 0;
  if (rt + rb > H * 0.98) { const k = (H * 0.98) / (rt + rb); rt *= k; rb *= k; }
  const minPlan = Math.min(s.x1 - s.x0, s.y1 - s.y0, (s.yt1 ?? s.y1) - (s.yt0 ?? s.y0));
  rt = Math.min(rt, minPlan * 0.45); rb = Math.min(rb, minPlan * 0.45);
  const rc = Math.min(Math.max(s.rc ?? rt, rt, rb, 0.4), minPlan / 2 - 0.05);
  const yt0 = s.yt0 ?? s.y0, yt1 = s.yt1 ?? s.y1;
  const prof: [number, number][] = [];
  if (rb > 0.01) for (let k = 0; k <= K; k++) { const a = (k / K) * Math.PI / 2; prof.push([rb * (1 - Math.sin(a)), s.z0 + rb * (1 - Math.cos(a))]); }
  else prof.push([0, s.z0]);
  const nb = prof.length;
  if (rt > 0.01) for (let k = 0; k <= K; k++) { const a = (k / K) * Math.PI / 2; prof.push([rt * (1 - Math.cos(a)), s.z1 - rt + rt * Math.sin(a)]); }
  else prof.push([0, s.z1]);
  const ring = (o: number, z: number): Ring => {
    const t = (z - s.z0) / H;
    const ya = s.y0 + (yt0 - s.y0) * t, yb = s.y1 + (yt1 - s.y1) * t;
    return { pts: roundRectPts(s.x0 + o, ya + o, s.x1 - o, yb - o, Math.max(rc - o, 0.3), SEG), z };
  };
  const rings = prof.map(([o, z]) => ring(o, z));
  const g = loftRings(rings);
  P.faces[s.group ?? 0].push(g);
  // rounded edges → one line through the middle of each rounding
  const tgt = s.lines ?? 'outer';
  const bi = rb > 0.01 ? K / 2 : 0;
  const ti = rt > 0.01 ? nb + K / 2 : rings.length - 1;
  const pts = (r: Ring) => r.pts.map(p => v3(p[0], p[1], r.z));
  P.line(tgt, pts(rings[ti]), true);
  if (!s.noBottom) P.line(tgt, pts(rings[bi]), true);
  for (let c = 0; c < 4; c++) {
    const m = c * (SEG + 1) + SEG / 2;
    const mer: THREE.Vector3[] = [];
    for (let j = bi; j <= ti; j++) mer.push(v3(rings[j].pts[m][0], rings[j].pts[m][1], rings[j].z));
    P.line(tgt, mer);
  }
  for (const z of s.seams ?? []) P.line('inner', pts(ring(0, z)), true);
}

// ── models (nominal IKEA sizes, chaise on the right) ─────────────────────

/**
 * VIMLE: boxy modular sofa. Arms 15 × 68 (narrow) or 22.5 × 68 (wide: a broad
 * flat-topped block, softer roundings, a top seam), back frame 68 high (15 deep), seat
 * cushions 18 cm thick (seat height 48, seat depth 55), thick back cushions
 * leaning back up to 83, small black feet (6 cm). Chaise: 81 cm seat section,
 * 164 deep, seat cushion 125 deep, storage under the seat (lid seam).
 */
function vimle(P: SofaParts, W: number, seats: number, chaise: boolean, A = VIMLE_ARM.narrow) {
  const L = 6, D = 98, DD = chaise ? 164 : D, oy = DD - D;
  const wide = A > VIMLE_ARM.narrow + 0.01;
  const zArm = 68, zBase = 30, zSeat = 48, zTop = 83, back = 15;
  const yBackF = oy + D - back;                    // back frame front face
  const xs1 = chaise ? W - A - 81 : W - A;         // end of the regular seats
  // arms (the chaise-side arm runs the whole chaise length)
  // wide arms: broad boxy block, slightly softer edges, a seam around the padded top
  const arm = wide ? { rt: 5, rb: 1, rc: 4.5, seams: [zArm - 7] } : { rt: 3.5, rb: 1, rc: 3.5 };
  soft(P, { x0: 0, x1: A, y0: oy, y1: DD, z0: L, z1: zArm, ...arm });
  soft(P, { x0: W - A, x1: W, y0: chaise ? 0 : oy, y1: DD, z0: L, z1: zArm, ...arm });
  // back frame
  soft(P, { x0: A, x1: W - A, y0: yBackF, y1: DD, z0: L, z1: zArm, rt: 3, rb: 1, rc: 1.5 });
  // base platform(s)
  soft(P, { x0: A, x1: xs1, y0: oy, y1: yBackF, z0: L, z1: zBase, rt: 1.5, rb: 1, rc: 1.5 });
  if (chaise) soft(P, { x0: xs1, x1: W - A, y0: 0, y1: yBackF, z0: L, z1: zBase, rt: 1.5, rb: 1, rc: 1.5, seams: [zBase - 4.5] });
  // seat cushions (one per seat section) + back cushions
  const gap = 0.35;
  const sw = (xs1 - A) / seats;
  const cushions: [number, number, number][] = [];
  for (let i = 0; i < seats; i++) cushions.push([A + i * sw, A + (i + 1) * sw, oy]);
  if (chaise) cushions.push([xs1, W - A, 0]);
  for (const [x0, x1, y0] of cushions) {
    soft(P, { x0: x0 + gap, x1: x1 - gap, y0: y0 + 0.5, y1: oy + 57, z0: zBase, z1: zSeat, rt: 5, rb: 2, rc: 6, noBottom: true });
    soft(P, { x0: x0 + gap, x1: x1 - gap, y0: oy + 55, y1: yBackF, yt0: oy + 67, yt1: yBackF + 7, z0: zSeat - 0.5, z1: zTop, rt: 6.5, rb: 3, rc: 7, noBottom: true });
  }
  // small black feet: corners of each section + middle back
  const feet: [number, number][] = [[A / 2 + 2, oy + 4], [A / 2 + 2, DD - 4], [W - A / 2 - 2, DD - 4], [W - A / 2 - 2, chaise ? 4 : oy + 4]];
  if (chaise) feet.push([xs1 + 4, 4], [xs1, oy + 4]);
  if (W > 200) feet.push([W / 2, DD - 4]);
  for (const [x, y] of feet) P.leg(x, y, 0, L, 1.9, 2.1);
}

/**
 * KIVIK: deep sofa with wide low rounded arms (24 cm, ~64 high), thick
 * pocket-spring seat cushions (seat height 45, depth 60), large soft back
 * cushions leaning on a 66 cm back frame, small dark feet (5 cm).
 */
function kivik(P: SofaParts, W: number, seats: number) {
  const A = 24, L = 5, D = 95, zArm = 64, zBase = 27, zSeat = 45, zTop = 83, back = 14;
  const yBackF = D - back;
  soft(P, { x0: 0, x1: A, y0: 0, y1: D, z0: L, z1: zArm, rt: 10, rb: 1.5, rc: 9 });
  soft(P, { x0: W - A, x1: W, y0: 0, y1: D, z0: L, z1: zArm, rt: 10, rb: 1.5, rc: 9 });
  soft(P, { x0: A, x1: W - A, y0: yBackF, y1: D, z0: L, z1: 66, rt: 5, rb: 1, rc: 2 });
  soft(P, { x0: A, x1: W - A, y0: 0, y1: yBackF, z0: L, z1: zBase, rt: 2, rb: 1, rc: 2 });
  const gap = 0.4, sw = (W - 2 * A) / seats;
  for (let i = 0; i < seats; i++) {
    const x0 = A + i * sw + gap, x1 = A + (i + 1) * sw - gap;
    soft(P, { x0, x1, y0: 0.5, y1: 63, z0: zBase, z1: zSeat, rt: 6, rb: 2.5, rc: 7, noBottom: true });
    soft(P, { x0, x1, y0: 60, y1: yBackF, yt0: 71, yt1: yBackF + 8, z0: zSeat - 0.5, z1: zTop, rt: 9, rb: 4, rc: 9, noBottom: true });
  }
  const feet: [number, number][] = [[A / 2, 5], [W - A / 2, 5], [A / 2, D - 5], [W - A / 2, D - 5]];
  if (W > 200) feet.push([W / 2, D - 5]);
  for (const [x, y] of feet) P.leg(x, y, 0, L, 2.3, 2.6);
}

/**
 * GLOSTAD: compact sofa — one thick seat (41 high, 54 deep), padded back up to
 * 68, thin 3.5 cm padded arms, on 4 slanted black steel legs (23 cm clear).
 */
function glostad(P: SofaParts, W: number) {
  const A = 3.5, D = 78, Z0 = 23, zSeat = 41, zArm = 57, zTop = 68;
  soft(P, { x0: 0, x1: A, y0: 0.5, y1: D, z0: Z0 - 1, z1: zArm, rt: 1.7, rb: 0.8, rc: 1.7 });
  soft(P, { x0: W - A, x1: W, y0: 0.5, y1: D, z0: Z0 - 1, z1: zArm, rt: 1.7, rb: 0.8, rc: 1.7 });
  soft(P, { x0: A, x1: W - A, y0: 56, y1: D, yt0: 62, z0: Z0, z1: zTop, rt: 5, rb: 1.5, rc: 2 });
  soft(P, { x0: A + 0.2, x1: W - A - 0.2, y0: 0, y1: 60, z0: Z0, z1: zSeat, rt: 4.5, rb: 1.5, rc: 3, noBottom: false });
  // slanted legs: from under the frame (inset) out to the corners
  const zt = Z0 - 0.5;
  const tops: [number, number][] = [[10, 9], [W - 10, 9], [10, D - 9], [W - 10, D - 9]];
  const foot: [number, number][] = [[4, 3], [W - 4, 3], [4, D - 3], [W - 4, D - 3]];
  for (let i = 0; i < 4; i++) P.rod(v3(foot[i][0], foot[i][1], 0), v3(tops[i][0], tops[i][1], zt), 0.9, 1.15);
  // frame rails between the leg tops (under the seat, front and back)
  P.rod(v3(10, 9, zt), v3(W - 10, 9, zt), 0.8, 0.8);
  P.rod(v3(10, D - 9, zt), v3(W - 10, D - 9, zt), 0.8, 0.8);
}

// ── assembly ─────────────────────────────────────────────────────────────
const NOMINAL: Record<string, Size3> = {
  vimle2: { w: 195, d: 98, h: 83 },
  vimle3: { w: 241, d: 98, h: 83 },
  vimle3m: { w: 252, d: 164, h: 83 },
  kivik2: { w: 190, d: 95, h: 83 },
  kivik3: { w: 228, d: 95, h: 83 },
  glostad2: { w: 121, d: 78, h: 68 },
};

function strip(p: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = p.index ? p.toNonIndexed() : p;
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  g.clearGroups();
  return g;
}

/** Mirror a non-indexed geometry about x = W/2 (winding and normals kept outward). */
function mirrorGeo(g: THREE.BufferGeometry, W: number) {
  const p = g.getAttribute('position') as THREE.BufferAttribute, n = g.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i += 3) {
    for (const a of [p, n]) {
      const x1 = a.getX(i + 1), y1 = a.getY(i + 1), z1 = a.getZ(i + 1);
      a.setXYZ(i + 1, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2));
      a.setXYZ(i + 2, x1, y1, z1);
    }
    for (let k = 0; k < 3; k++) { p.setX(i + k, W - p.getX(i + k)); n.setX(i + k, -n.getX(i + k)); }
  }
  p.needsUpdate = true; n.needsUpdate = true;
}

/** `arms`: VIMLE armrests (wide: each arm 7.5 cm wider, same seat). */
export function buildSofa(key: string, s: Size3, variant?: string, mirror = false, arms: SofaArms | null = null): ItemGeometry {
  const id = variantOf('sofa', variant)?.id ?? 'vimle3';
  const N0 = NOMINAL[id] ?? NOMINAL.vimle3;
  const A = arms === 'wide' && id.startsWith('vimle') ? VIMLE_ARM.wide : VIMLE_ARM.narrow;
  const N = { ...N0, w: N0.w + 2 * (A - VIMLE_ARM.narrow) };
  const P = new SofaParts();
  switch (id) {
    case 'vimle2': vimle(P, N.w, 2, false, A); break;
    case 'vimle3m': vimle(P, N.w, 2, true, A); break;
    case 'kivik2': kivik(P, N.w, 2); break;
    case 'kivik3': kivik(P, N.w, 3); break;
    case 'glostad2': glostad(P, N.w); break;
    default: vimle(P, N.w, 3, false, A);
  }
  const flip = mirror && !!variantOf('sofa', id)?.chaise;
  const w = Math.max(s.w, 1), d = Math.max(s.d, 1), h = Math.max(s.h, 1);
  const sx = w / N.w, sy = d / N.d, sz = h / N.h;
  const scaled = Math.abs(sx - 1) > 1e-6 || Math.abs(sy - 1) > 1e-6 || Math.abs(sz - 1) > 1e-6;

  const groups = P.faces.map(l => l.map(strip));
  for (const l of groups) for (const g of l) {
    if (flip) mirrorGeo(g, N.w);
    if (scaled) {
      g.scale(sx, sy, sz);
      g.computeVertexNormals();
    }
  }
  const all = [...groups[0], ...groups[1]];
  const face = mergeGeometries(all) ?? all[0];
  const n0 = groups[0].reduce((n, g) => n + g.getAttribute('position').count, 0);
  const nAll = face.getAttribute('position').count;
  face.clearGroups();
  face.addGroup(0, n0, 0);
  if (nAll > n0) face.addGroup(n0, nAll - n0, 1);
  face.computeBoundingBox();
  face.computeBoundingSphere();

  const tp = (arr: number[]) => {
    const out = new Array<number>(arr.length);
    for (let i = 0; i < arr.length; i += 3) {
      out[i] = (flip ? N.w - arr[i] : arr[i]) * sx; out[i + 1] = arr[i + 1] * sy; out[i + 2] = arr[i + 2] * sz;
    }
    return out;
  };
  const tv = (p: THREE.Vector3) => v3((flip ? N.w - p.x : p.x) * sx, p.y * sy, p.z * sz);
  const rs = (sx + sy + sz) / 3;
  const outer = tp(P.outer), inner = tp(P.inner);
  return {
    key,
    size: { w, d, h },
    face,
    outer: lineGeo(outer),
    inner: inner.length ? lineGeo(inner) : null,
    basket: null,
    all: lineGeo([...outer, ...inner], true),
    frusta: P.frusta.map(f => ({ a: tv(f.a), b: tv(f.b), ra: f.ra * rs, rb: f.rb * rs })),
    refs: 0,
  };
}
