// Geometry of the loft bed with a landing (core/objects-loft.ts).
// Local space [0,w] × [0,d] × [0,h], FRONT (ladder side) at y = 0, landing on
// the right; `mirror` flips it (x → w − x) for a landing on the left.
// Face groups for the colour rendering:
//   group 0 = structure (pillars, boards, rails, landing, ladder) → hex
//   group 1 = slats (natural pine)                                → hex2
//   group 2 = mattress + pillow                                   → hex3
// Edges: every board in `outer` (clean box outlines), bolt caps, mattress
// seam and pillow crest in `inner`.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ObjOpts, Size3 } from '../core/types';
import {
  LOFT_APRON, LOFT_MAT_W, LOFT_MATTRESS, LOFT_P, LOFT_PLATFORM, LOFT_STRINGER_T, LOFT_T, LOFT_TREAD_D, LOFT_TREAD_T,
  ladderProfile, loftBars, loftDims, loftLayout,
} from '../core/objects-loft';
import { boxGeo, lineGeo, pushBox, pushCircle, pushSeg, type ItemGeometry } from './item-geometry';
import { loftRings, pushPolyline, roundRectPts, type Ring } from './furniture-objects';

type P3 = [number, number, number];
type Part = 0 | 1 | 2;

class LParts {
  faces: [THREE.BufferGeometry[], THREE.BufferGeometry[], THREE.BufferGeometry[]] = [[], [], []];
  outer: number[] = [];
  inner: number[] = [];
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, part: Part = 0, lines: 'outer' | 'inner' | 'none' = 'outer') {
    if (x1 - x0 < 0.01 || y1 - y0 < 0.01 || z1 - z0 < 0.01) return;
    this.faces[part].push(boxGeo(x0, y0, z0, x1, y1, z1));
    if (lines !== 'none') pushBox(lines === 'outer' ? this.outer : this.inner, x0, y0, z0, x1, y1, z1);
  }
  /** Prism: polygon in the (y, z) plane (CCW seen from +x), extruded from x0 to x1. */
  prismX(pts: [number, number][], x0: number, x1: number, part: Part = 0) {
    const pos: number[] = [];
    const tri = (a: P3, b: P3, c: P3) => pos.push(...a, ...b, ...c);
    const n = pts.length;
    for (let i = 1; i < n - 1; i++) {
      tri([x1, pts[0][0], pts[0][1]], [x1, pts[i][0], pts[i][1]], [x1, pts[i + 1][0], pts[i + 1][1]]);
      tri([x0, pts[0][0], pts[0][1]], [x0, pts[i + 1][0], pts[i + 1][1]], [x0, pts[i][0], pts[i][1]]);
    }
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      tri([x0, a[0], a[1]], [x0, b[0], b[1]], [x1, b[0], b[1]]);
      tri([x0, a[0], a[1]], [x1, b[0], b[1]], [x1, a[0], a[1]]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.computeVertexNormals();
    this.faces[part].push(g);
    for (const x of [x0, x1]) pushPolyline(this.outer, pts.map(p => [x, p[0], p[1]] as P3), true);
    for (const p of pts) pushSeg(this.outer, x0, p[0], p[1], x1, p[0], p[1]);
  }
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

/** Soft slab (mattress / pillow): rounded corners, top ring set in by `crown` (puffed edge). */
function softSlab(p: LParts, x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, r: number, crown: number) {
  const zc = z0 + (z1 - z0) * 0.55;
  const ring = (o: number, z: number): Ring => ({ pts: roundRectPts(x0 + o, y0 + o, x1 - o, y1 - o, Math.max(0.5, r - o), 4), z });
  const rings = [ring(crown * 0.4, z0), ring(0, zc), ring(crown, z1)];
  p.faces[2].push(loftRings(rings));
  pushPolyline(p.outer, rings[2].pts.map(q => [q[0], q[1], z1] as P3), true);
  pushPolyline(p.inner, rings[1].pts.map(q => [q[0], q[1], zc] as P3), true);
  pushPolyline(p.outer, rings[0].pts.map(q => [q[0], q[1], z0] as P3), true);
}

export function buildLoft(key: string, _s: Size3, opts: ObjOpts | undefined, mirror: boolean): ItemGeometry {
  const d = loftDims({ opts }), L = loftLayout(d);
  const P = LOFT_P, T = LOFT_T;
  const { W, D, H, y0, xm0, xm1, bz0, bz1 } = L;
  const p = new LParts();
  const front = new THREE.Vector3(0, -1, 0), side = new THREE.Vector3(1, 0, 0);
  const cap = (x: number, y: number, z: number, n: THREE.Vector3) => pushCircle(p.inner, new THREE.Vector3(x, y, z), n, 1.1, 16);

  // ── pillars (+ bolt caps on the outer faces at each board / rail) ──
  for (const x of [0, xm0, W - P]) for (const y of [y0, D - P]) p.box(x, y, 0, x + P, y + P, H);
  const deckZ = [(bz0 + bz1) / 2, ...L.deckRails.map(([a, b]) => (a + b) / 2)];
  for (const x of [0, xm0]) for (const z of deckZ) cap(x + P / 2, y0 - 0.02, z, front);
  const landZ = [d.landH - LOFT_PLATFORM - LOFT_APRON / 2, ...L.landRails.map(([a, b]) => (a + b) / 2)];
  for (const z of landZ) { cap(W - P / 2, y0 - 0.02, z, front); cap(W + 0.02, y0 + P / 2, z, side); cap(W + 0.02, D - P / 2, z, side); }
  for (const z of deckZ) { cap(-0.02, y0 + P / 2, z, side); cap(-0.02, D - P / 2, z, side); }

  // ── bed block: side boards, end boards, guard rails, spacers ──
  p.box(P, y0, bz0, xm0, y0 + T, bz1);
  p.box(P, D - T, bz0, xm0, D, bz1);
  p.box(0, y0 + P, bz0, T, D - P, bz1);
  p.box(xm1 - T, y0 + P, bz0, xm1, D - P, bz1);
  for (const [z0, z1] of L.deckRails) {
    p.box(P, y0, z0, xm0, y0 + T, z1);
    p.box(P, D - T, z0, xm0, D, z1);
    p.box(0, y0 + P, z0, T, D - P, z1);
    p.box(xm1 - T, y0 + P, z0, xm1, D - P, z1);
  }
  // short upright in the middle of the long sides, between the board and the lowest rail
  const low = L.deckRails.length ? Math.min(...L.deckRails.map(r => r[0])) : bz1;
  if (low - bz1 > 1) {
    const mx = (P + xm0) / 2;
    p.box(mx - 3, y0, bz1, mx + 3, y0 + T, low);
    p.box(mx - 3, D - T, bz1, mx + 3, D, low);
  }
  // centre beam under the slats (white), slats (pine) across the width
  const cy = y0 + d.width / 2;
  p.box(P, cy - 3, bz0, xm0, cy + 3, d.deck - 1.5);
  const inner = xm0 - P, sw = 7, n = Math.max(3, Math.round((inner + 5.5) / (sw + 5.5)));
  const gap = (inner - n * sw) / (n + 1);
  for (let k = 0; k < n; k++) {
    const x = P + gap + k * (sw + gap);
    p.box(x, y0 + T, d.deck - 1.5, x + sw, D - T, d.deck, 1);
  }

  // ── landing: platform, aprons, guard rails at the outer end and the back ──
  const zp = d.landH - LOFT_PLATFORM, za = zp - LOFT_APRON;
  p.box(xm1, y0, zp, W - P, D, d.landH);
  p.box(xm1, y0, za, W - P, y0 + T, zp);
  p.box(xm1, D - T, za, W - P, D, zp);
  p.box(xm1, y0 + T, za, xm1 + T, D - T, zp);
  p.box(W - P - T, y0 + T, za, W - P, D - T, zp);
  for (const [z0, z1] of L.landRails) {
    p.box(W - T, y0 + P, z0, W, D - P, z1);
    p.box(xm1, D - T, z0, W - P, D, z1);
  }
  // back (wall side) bars
  for (const [x0, x1, z0, z1] of loftBars(L)) p.box(x0, D - T, z0, x1, D, z1);

  // ── ladder: 2 stringers leaning on the landing front, flat treads ──
  const lp = ladderProfile(L);
  const st = LOFT_STRINGER_T;
  p.prismX(lp.pts, L.lx0, L.lx0 + st);
  p.prismX(lp.pts, L.lx1 - st, L.lx1);
  for (const zt of L.treads) {
    const zm = zt - LOFT_TREAD_T / 2;
    const yc = (lp.yFront(zm) + lp.yBack(zm)) / 2;
    p.box(L.lx0 + st, yc - LOFT_TREAD_D / 2, zt - LOFT_TREAD_T, L.lx1 - st, yc + LOFT_TREAD_D / 2, zt);
  }

  // ── mattress + pillow (head end, x = 0 side) ──
  if (d.mattress) {
    const mw = Math.min(LOFT_MAT_W, d.width - 2 * T);
    const my0 = y0 + (d.width - mw) / 2;
    const mz1 = d.deck + LOFT_MATTRESS;
    softSlab(p, P, my0, xm0, my0 + mw, d.deck, mz1, 4, 0.8);
    const pw = Math.min(60, mw - 10), pd = 38;
    const py0 = my0 + (mw - pw) / 2;
    softSlab(p, P + 5, py0, P + 5 + pd, py0 + pw, mz1, mz1 + 11, 7, 2.5);
  }

  // ── assemble (mirror for a landing on the left) ──
  const groups = p.faces.map(l => l.map(g => {
    const q = g.index ? g.toNonIndexed() : g;
    for (const name of Object.keys(q.attributes)) if (name !== 'position' && name !== 'normal') q.deleteAttribute(name);
    if (!q.getAttribute('normal')) q.computeVertexNormals();
    q.clearGroups();
    if (mirror) mirrorGeo(q, W);
    return q;
  }));
  const all = groups.flat();
  const face = mergeGeometries(all) ?? all[0];
  face.clearGroups();
  let start = 0;
  groups.forEach((l, i) => {
    const c = l.reduce((s, g) => s + g.getAttribute('position').count, 0);
    if (c) face.addGroup(start, c, i);
    start += c;
  });
  face.computeBoundingBox();
  face.computeBoundingSphere();
  const flipX = (a: number[]) => { if (mirror) for (let i = 0; i < a.length; i += 3) a[i] = W - a[i]; return a; };
  const outer = flipX(p.outer), innerL = flipX(p.inner);
  return {
    key, size: { w: W, d: D, h: H }, face, outer: lineGeo(outer), inner: innerL.length ? lineGeo(innerL) : null, basket: null,
    all: lineGeo([...outer, ...innerL], true), refs: 0,
  };
}
