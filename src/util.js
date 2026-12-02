import * as THREE from 'three';
export function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const ring = f => { const r = []; for (let i = 0; i < f.length; i += 2) r.push([f[i] / 10, f[i + 1] / 10]); return r; };
export function pip(x, z, r) { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
export function ringArea(r) { let s = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; }
export function centroid(r) { let x = 0, z = 0; for (const p of r) { x += p[0]; z += p[1]; } return [x / r.length, z / r.length]; }
// Minimum-area oriented box. u = long axis (unit), v = perpendicular. hl/hw half sizes. fit = polygon area / box area.
export function obb(r) {
  let best = null;
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length]; let ux = b[0] - a[0], uz = b[1] - a[1]; const L = Math.hypot(ux, uz); if (L < 0.5) continue; ux /= L; uz /= L;
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (const p of r) { const u = p[0] * ux + p[1] * uz, v = -p[0] * uz + p[1] * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const A = (u1 - u0) * (v1 - v0);
    if (!best || A < best.A) best = { A, ux, uz, u0, u1, v0, v1 };
  }
  let { ux, uz, u0, u1, v0, v1, A } = best; let hl = (u1 - u0) / 2, hw = (v1 - v0) / 2; const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
  const cx = cu * ux - cv * uz, cz = cu * uz + cv * ux;
  if (hw > hl) { [hl, hw] = [hw, hl]; [ux, uz] = [-uz, ux]; }
  return { cx, cz, ux, uz, vx: -uz, vz: ux, hl, hw, fit: Math.abs(ringArea(r)) / A };
}
const WHITE = new THREE.Color(1, 1, 1);
export const col = h => new THREE.Color(h);
// Mesh builder: unshared vertices, flat faces, uv + vertex colour.
export class MB {
  constructor() { this.p = []; this.u = []; this.c = []; this.i = []; }
  v(p, u = 0, v = 0, c = WHITE) { this.p.push(p[0], p[1], p[2]); this.u.push(u, v); this.c.push(c.r, c.g, c.b); return this.p.length / 3 - 1; }
  quad(a, b, c, d, color = WHITE, uv = [0, 0, 1, 0, 1, 1, 0, 1]) {
    const i = this.v(a, uv[0], uv[1], color); this.v(b, uv[2], uv[3], color); this.v(c, uv[4], uv[5], color); this.v(d, uv[6], uv[7], color);
    this.i.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  tri(a, b, c, color = WHITE, uv = [0, 0, 1, 0, 0.5, 1]) { const i = this.v(a, uv[0], uv[1], color); this.v(b, uv[2], uv[3], color); this.v(c, uv[4], uv[5], color); this.i.push(i, i + 1, i + 2); }
  // Vertical wall from a to b ([x,z]) between y0 and y1. uvs: u0..u1 along, v0..v1 up.
  wall(a, b, y0, y1, color, u0 = 0, u1 = 1, v0 = 0, v1 = 1) { this.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], color, [u0, v0, u1, v0, u1, v1, u0, v1]); }
  // Box centred at (cx, cz), from y0 to y1, half sizes along axis (ux,uz) and its perpendicular. uv in metres / uvm.
  box(cx, cz, y0, y1, hl, hw, color, ux = 1, uz = 0, uvm = 1, top = true) {
    const P = (a, b) => [cx + ux * a - uz * b, cz + uz * a + ux * b];
    const c = [P(-hl, -hw), P(hl, -hw), P(hl, hw), P(-hl, hw)]; const H = (y1 - y0) / uvm;
    for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]) / uvm; this.wall(b, a, y0, y1, color, 0, L, 0, H); }
    if (top) this.quad([c[0][0], y1, c[0][1]], [c[3][0], y1, c[3][1]], [c[2][0], y1, c[2][1]], [c[1][0], y1, c[1][1]], color, [0, 0, 0, 2 * hw / uvm, 2 * hl / uvm, 2 * hw / uvm, 2 * hl / uvm, 0]);
    return c;
  }
  // Flat polygon at height y (ring of [x,z]); uv = world metres / uvm.
  poly(r, y, color, uvm = 1) {
    const tris = THREE.ShapeUtils.triangulateShape(r.map(p => new THREE.Vector2(p[0], p[1])), []);
    const base = this.p.length / 3; for (const p of r) this.v([p[0], y, p[1]], p[0] / uvm, p[1] / uvm, color);
    for (const t of tris) this.i.push(base + t[0], base + t[2], base + t[1]);
  }
  // Round column / cone along y.
  cyl(cx, cz, y0, y1, r0, r1, color, n = 10, cap = true) {
    for (let i = 0; i < n; i++) {
      const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2;
      const A = [cx + Math.cos(a0) * r0, y0, cz + Math.sin(a0) * r0], B = [cx + Math.cos(a1) * r0, y0, cz + Math.sin(a1) * r0];
      const C = [cx + Math.cos(a1) * r1, y1, cz + Math.sin(a1) * r1], D = [cx + Math.cos(a0) * r1, y1, cz + Math.sin(a0) * r1];
      this.quad(B, A, D, C, color, [i / n, 0, (i + 1) / n, 0, (i + 1) / n, 1, i / n, 1]);
      if (cap && r1 > 0.01) this.tri([cx, y1, cz], C, D, color);
    }
  }
  build(smooth = false) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); g.computeVertexNormals();
    return g;
  }
  get empty() { return this.i.length === 0; }
}
// Smooth builder: explicit normals, vertex colours. For organic shapes (characters, roosters).
const ICO = new THREE.IcosahedronGeometry(1, 1).getAttribute('position');
export class SB {
  constructor() { this.p = []; this.n = []; this.c = []; }
  ell(cx, cy, cz, rx, ry, rz, color) {
    for (let i = 0; i < ICO.count; i++) { const x = ICO.getX(i), y = ICO.getY(i), z = ICO.getZ(i); this.p.push(cx + x * rx, cy + y * ry, cz + z * rz); const nx = x / rx, ny = y / ry, nz = z / rz, l = Math.hypot(nx, ny, nz); this.n.push(nx / l, ny / l, nz / l); this.c.push(color.r, color.g, color.b); }
    return this;
  }
  limb(a, b, r0, r1, color, n = 7) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], dl = Math.hypot(...d) || 1; let ax = Math.abs(d[0] / dl) > 0.9 ? [0, 0, 1] : [1, 0, 0];
    const cr = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], nm = v => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
    const u = nm(cr(d, ax)), v = nm(cr(d, u));
    for (let i = 0; i < n; i++) {
      const t = [i / n * 6.2832, (i + 1) / n * 6.2832], dir = t.map(a => [u[0] * Math.cos(a) + v[0] * Math.sin(a), u[1] * Math.cos(a) + v[1] * Math.sin(a), u[2] * Math.cos(a) + v[2] * Math.sin(a)]);
      for (const [base, r, k] of [[a, r0, 0], [a, r0, 1], [b, r1, 1], [a, r0, 0], [b, r1, 1], [b, r1, 0]]) { this.p.push(base[0] + dir[k][0] * r, base[1] + dir[k][1] * r, base[2] + dir[k][2] * r); this.n.push(...dir[k]); this.c.push(color.r, color.g, color.b); }
    }
    return this;
  }
  quad(a, b, c, d, color, nrm = [0, 1, 0]) { for (const p of [a, b, c, a, c, d]) { this.p.push(...p); this.n.push(...nrm); this.c.push(color.r, color.g, color.b); } return this; }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); return g; }
}
