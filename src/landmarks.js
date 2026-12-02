// Hand-built landmarks: Thomas Cooper Library, the Reflection Pool fountain, the Horseshoe, Williams-Brice Stadium, Salty Nut Cafe.
import * as THREE from 'three';
import { MB, obb, col, centroid, rng } from './util.js';
import * as T from './textures.js';

const std = (map, o = {}) => new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, ...o });
function put(W, mb, mat, name) { if (mb.empty) return null; const m = new THREE.Mesh(mb.build(), mat); m.castShadow = m.receiveShadow = true; m.name = name; W.scene.add(m); return m; }
function signPlane(W, tex, cx, y, cz, w, h, nx, nz) {   // vertical sign facing (nx, nz)
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, side: THREE.DoubleSide }));
  m.position.set(cx, y, cz); m.rotation.y = Math.atan2(nx, nz); W.scene.add(m); return m;
}

export function buildLandmarks(W) {
  const base = W.h; W.pads = [];
  W.h = (x, z) => { for (const p of W.pads) { const dx = x - p.cx, dz = z - p.cz; if (Math.abs(dx * p.ux + dz * p.uz) < p.hl && Math.abs(-dx * p.uz + dz * p.ux) < p.hw) return p.y; } return base(x, z); };
  W.marks = {};
  library(W); fountain(W); horseshoe(W); stadium(W); saltyNut(W);
}

function library(W) {
  const b = W.special.library, o = obb(b.r), yb = b.y + 0.12, H = 12.4, marble = col('#f1efe8');
  const stone = new MB(), glass = new MB(), screen = new MB();
  const P = (u, v) => [o.cx + o.ux * u + o.vx * v, o.cz + o.uz * u + o.vz * v];
  stone.box(o.cx, o.cz, b.ylo - 2, yb, o.hl + 7, o.hw + 7, col('#d9d5ca'), o.ux, o.uz, 3);         // plaza
  W.pads.push({ cx: o.cx, cz: o.cz, ux: o.ux, uz: o.uz, hl: o.hl + 7, hw: o.hw + 7, y: yb });
  const il = o.hl - 4.5, iw = o.hw - 4.5, core = [P(-il, -iw), P(il, -iw), P(il, iw), P(-il, iw)];
  for (let i = 0; i < 4; i++) { const a = core[i], c = core[(i + 1) % 4], n = Math.round(Math.hypot(c[0] - a[0], c[1] - a[1]) / 3.2); glass.wall(a, c, yb, yb + 5.6, undefined, 0, n, 0, 1); screen.wall(a, c, yb + 5.6, yb + H, undefined, 0, n, 0, 1); }
  const cols = (len, fixed, along) => { const n = Math.round(len * 2 / 6.2); for (let i = 0; i <= n; i++) { const t = -len + i * len * 2 / n, p = along ? P(t, fixed) : P(fixed, t); stone.box(p[0], p[1], yb, yb + H, 0.32, 0.32, marble, o.ux, o.uz, 3, false); } };
  cols(o.hl, -o.hw, true); cols(o.hl, o.hw, true); cols(o.hw, -o.hl, false); cols(o.hw, o.hl, false);
  stone.box(o.cx, o.cz, yb + H, yb + H + 1.15, o.hl + 2.4, o.hw + 2.4, marble, o.ux, o.uz, 3);        // roof slab
  { const c = stone.box(o.cx, o.cz, yb + H - 0.02, yb + H, o.hl + 2.4, o.hw + 2.4, col('#e4e1d8'), o.ux, o.uz, 3, false); stone.quad([c[0][0], yb + H, c[0][1]], [c[1][0], yb + H, c[1][1]], [c[2][0], yb + H, c[2][1]], [c[3][0], yb + H, c[3][1]], col('#e4e1d8')); }
  put(W, stone, std(T.flat('#f1efe8', 'concrete', 41)), 'library-stone'); { const gt = T.glassWall(); put(W, glass, std(gt, { roughness: 1, metalness: 1, roughnessMap: gt.userData.rm, metalnessMap: gt.userData.rm, envMapIntensity: 1.7 }), 'library-glass'); } put(W, screen, std(T.marbleScreen()), 'library-screen');
  W.addSolid(core);
  const pc = centroid(W.poi.pool), du = (pc[0] - o.cx) * o.ux + (pc[1] - o.cz) * o.uz, dv = (pc[0] - o.cx) * o.vx + (pc[1] - o.cz) * o.vz;
  const front = Math.abs(du) / o.hl > Math.abs(dv) / o.hw ? [Math.sign(du) * (il + 0.15), 0, o.ux * Math.sign(du), o.uz * Math.sign(du)] : [0, Math.sign(dv) * (iw + 0.15), o.vx * Math.sign(dv), o.vz * Math.sign(dv)];
  const sp = P(front[0], front[1]); signPlane(W, T.sign('THOMAS COOPER LIBRARY', { bg: '#f1efe8', fg: '#3a3a3a', w: 1024, h: 96, size: 58, weight: '600' }), sp[0], yb + 6.6, sp[1], 20, 1.9, front[2], front[3]);
  W.marks.library = { x: o.cx + front[2] * (Math.max(o.hl, o.hw) + 30), z: o.cz + front[3] * (Math.max(o.hl, o.hw) + 30), look: [o.cx, o.cz] };
  W.libInfo = { hl: o.hl, hw: o.hw, fit: o.fit };
}

function fountain(W) {
  const y = W.poolY ?? 0, jets = W.poi.poolJets.length ? W.poi.poolJets : [centroid(W.poi.pool)], N = 260, G = 9.8;
  const [c, g] = T.cv(64, 64), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(235,245,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const mat = new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), size: 0.6, transparent: true, opacity: 0.8, depthWrite: false, color: 0xffffff, sizeAttenuation: true });
  const stone = new MB(), sys = [];
  jets.forEach((j, k) => {
    stone.cyl(j[0], j[1], y - 0.5, y + 0.25, 0.5, 0.35, col('#b9b5aa'), 10);
    const pos = new Float32Array(N * 3), par = []; const rnd = rng(k + 3);
    for (let i = 0; i < N; i++) { const ring = i % 3 === 0; par.push({ t0: rnd() * 3, a: rnd() * 6.28, s: ring ? 1.5 + rnd() * 0.3 : rnd() * 0.35, v: ring ? 5.5 + rnd() * 0.6 : 8.6 + rnd() * 1.2 }); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; W.scene.add(pts); sys.push({ j, pos, par, geo, pts });
  });
  put(W, stone, std(T.flat('#cfcabd', 'concrete', 42)), 'fountain-stone');
  const pc = centroid(W.poi.pool);
  W.tick.push((dt, time, pp) => {
    const near = Math.hypot(pp.x - pc[0], pp.z - pc[1]) < 320; for (const s of sys) s.pts.visible = near; if (!near) return;
    for (const s of sys) { for (let i = 0; i < N; i++) { const p = s.par[i], T2 = 2 * p.v / G, t = (time + p.t0) % T2; s.pos[i * 3] = s.j[0] + Math.cos(p.a) * p.s * t; s.pos[i * 3 + 1] = y + 0.25 + p.v * t - 0.5 * G * t * t; s.pos[i * 3 + 2] = s.j[1] + Math.sin(p.a) * p.s * t; } s.geo.attributes.position.needsUpdate = true; }
  });
  const o = obb(W.poi.pool); W.marks.fountain = { x: pc[0] + o.ux * (o.hl + 14), z: pc[1] + o.uz * (o.hl + 14), look: pc };
}

function portico(W, mb, b, toward, n, H) {
  const r = b.r; let best = null;
  for (let i = 0; i < r.length; i++) {
    const a = r[i], c = r[(i + 1) % r.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 7) continue;
    const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2; let nx = (c[1] - a[1]) / L, nz = -(c[0] - a[0]) / L; const tx = toward[0] - mx, tz = toward[1] - mz, tl = Math.hypot(tx, tz);
    if (nx * tx + nz * tz < 0) { nx = -nx; nz = -nz; } const facing = (nx * tx + nz * tz) / tl; if (facing < 0.6) continue;
    const score = tl - L * 0.6; if (!best || score < best.score) best = { score, mx, mz, nx, nz, L, ax: (c[0] - a[0]) / L, az: (c[1] - a[1]) / L };
  }
  if (!best) return;
  const { mx, mz, nx, nz, ax, az } = best, w = Math.min(best.L * 0.8, n * 3.3), d = 3.4, y = b.y, white = col('#f4f1e8');
  const cx = mx + nx * d / 2, cz = mz + nz * d / 2;
  mb.box(cx, cz, b.ylo - 1, y + 0.5, w / 2 + 0.6, d / 2 + 0.6, col('#d6d1c4'), ax, az, 3);
  for (let i = 0; i < n; i++) { const t = -w / 2 + 0.5 + i * (w - 1) / (n - 1), px = mx + ax * t + nx * (d - 0.5), pz = mz + az * t + nz * (d - 0.5); mb.cyl(px, pz, y + 0.5, y + H, 0.42, 0.36, white, 12); mb.box(px, pz, y + H, y + H + 0.25, 0.5, 0.5, white, ax, az, 3); W.addCircle(px, pz, 0.45, 6); }
  mb.box(cx, cz, y + H + 0.25, y + H + 1.25, w / 2 + 0.3, d / 2 + 0.2, white, ax, az, 3);
  const e = w / 2 + 0.5, y0 = y + H + 1.25, rise = e * 0.32, F = (t, k) => [mx + ax * t + nx * k, 0, mz + az * t + nz * k];
  const A = F(-e, d + 0.2), Bp = F(e, d + 0.2), C = F(0, d + 0.2), A2 = F(-e, 0), B2 = F(e, 0), C2 = F(0, 0); for (const p of [A, Bp, A2, B2]) p[1] = y0; C[1] = C2[1] = y0 + rise;
  mb.tri(A, Bp, C, white); mb.quad(A, C, C2, A2, col('#8a8c90')); mb.quad(C, Bp, B2, C2, col('#8a8c90'));
}

function horseshoe(W) {
  const hs = W.poi.horseshoe, o = obb(hs), c = [o.cx, o.cz], mb = new MB(), brick = new MB(), y = W.h(c[0], c[1]), gran = col('#d2ccbe');
  if (o.ux < 0) { o.ux = -o.ux; o.uz = -o.uz; o.vx = -o.vx; o.vz = -o.vz; }      // +u = east (McKissick), -u = Sumter Street
  const UV = p => [(p[0] - o.cx) * o.ux + (p[1] - o.cz) * o.uz, (p[0] - o.cx) * o.vx + (p[1] - o.cz) * o.vz], XY = (u, v) => [o.cx + o.ux * u + o.vx * v, o.cz + o.uz * u + o.vz * v];
  // Maxcy Monument
  brick.poly(Array.from({ length: 20 }, (_, i) => [c[0] + Math.cos(i / 20 * 6.2832) * 6, c[1] + Math.sin(i / 20 * 6.2832) * 6]), y + 0.15, col('#fff'), 3.2);
  mb.box(c[0], c[1], y - 1, y + 0.45, 2.3, 2.3, gran, 1, 0, 3); mb.box(c[0], c[1], y + 0.45, y + 0.9, 1.8, 1.8, gran, 1, 0, 3); mb.box(c[0], c[1], y + 0.9, y + 3.1, 1.15, 1.15, col('#e3ded2'), 1, 0, 3); mb.box(c[0], c[1], y + 3.1, y + 3.45, 1.35, 1.35, gran, 1, 0, 3);
  mb.cyl(c[0], c[1], y + 3.45, y + 9.6, 0.95, 0.62, col('#e6e1d6'), 4); mb.box(c[0], c[1], y + 9.6, y + 9.95, 0.6, 0.6, gran, 1, 0, 3);
  mb.cyl(c[0], c[1], y + 9.95, y + 10.6, 0.16, 0.34, col('#6b5a2e'), 8); mb.cyl(c[0], c[1], y + 10.6, y + 11.2, 0.42, 0.05, col('#8a7436'), 10);
  W.addCircle(c[0], c[1], 2.5, 8);
  // brick wall and gate on the Sumter Street (west) side
  for (let i = 0; i < hs.length; i++) {
    const a = hs[i], b = hs[(i + 1) % hs.length]; if (UV(a)[0] > -o.hl + 14 || UV(b)[0] > -o.hl + 14) continue;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L / 4);
    for (let k = 0; k < n; k++) {
      const p = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n], q = [a[0] + (b[0] - a[0]) * (k + 1) / n, a[1] + (b[1] - a[1]) * (k + 1) / n], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      if (Math.abs(UV(m)[1]) < 7) continue;   // the gate
      const g = W.h(m[0], m[1]), sl = Math.hypot(q[0] - p[0], q[1] - p[1]) / 2;
      brick.box(m[0], m[1], g - 0.8, g + 1.25, sl, 0.2, col('#fff'), (q[0] - p[0]) / (sl * 2), (q[1] - p[1]) / (sl * 2), 3.2); mb.box(m[0], m[1], g + 1.25, g + 1.37, sl, 0.28, gran, (q[0] - p[0]) / (sl * 2), (q[1] - p[1]) / (sl * 2), 3);
      W.addWall(p[0], p[1], q[0], q[1]);
    }
  }
  for (const s of [-1, 1]) { const [px, pz] = XY(-o.hl + 0.3, s * 7.4), g = W.h(px, pz); brick.box(px, pz, g - 0.8, g + 2.7, 0.5, 0.5, col('#fff'), o.ux, o.uz, 3.2); mb.box(px, pz, g + 2.7, g + 2.9, 0.62, 0.62, gran, o.ux, o.uz, 3); mb.cyl(px, pz, g + 2.9, g + 3.5, 0.3, 0.02, gran, 8); W.addCircle(px, pz, 0.6, 6); }
  // porticos facing the lawn
  const find = n => W.data.buildings.find(b => b.n === n);
  for (const [n, k, H] of [['McKissick Museum', 6, 9.5], ['South Caroliniana Library', 4, 8.5]]) { const b = find(n); if (b) portico(W, mb, b, c, k, H); }
  put(W, mb, std(T.flat('#e6e1d6', 'concrete', 43)), 'horseshoe-stone'); put(W, brick, std(T.flat('#8a4636', 'brick', 44)), 'horseshoe-brick');
  // lamp posts along the Horseshoe walk
  const lamp = new MB(), blk = col('#1c1d1f'); lamp.cyl(0, 0, 0, 0.5, 0.11, 0.07, blk, 8); lamp.cyl(0, 0, 0.5, 3.1, 0.05, 0.045, blk, 6); lamp.cyl(0, 0, 3.1, 3.2, 0.2, 0.2, blk, 8); lamp.cyl(0, 0, 3.2, 3.65, 0.16, 0.2, col('#fff3d0'), 8); lamp.cyl(0, 0, 3.65, 3.85, 0.24, 0.02, blk, 8);
  const spots = [];
  for (const r of W.data.roads) { if (r.n !== 'The Horseshoe') continue; let acc = 6; for (let i = 0; i < r.r.length - 1; i++) { const a = r.r[i], b = r.r[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); while (acc < L) { const nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L; spots.push([a[0] + (b[0] - a[0]) * acc / L + nx * (r.w / 2 + 0.7), a[1] + (b[1] - a[1]) * acc / L + nz * (r.w / 2 + 0.7)]); acc += 24; } acc -= L; } }
  if (spots.length) { const im = new THREE.InstancedMesh(lamp.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide }), spots.length), m = new THREE.Matrix4(); spots.forEach((p, i) => { m.makeTranslation(p[0], W.h(p[0], p[1]), p[1]); im.setMatrixAt(i, m); }); im.castShadow = true; im.computeBoundingSphere(); W.scene.add(im); }
  let su = -o.hl + 18; while (W.inside(...XY(su, 0)) && su < 0) su += 4;
  const sp = XY(su, 0); W.marks.horseshoe = { x: sp[0], z: sp[1], look: c }; W.hsInfo = { o };
}

function stadium(W) {
  const o = obb(W.poi.pitch); if (o.uz < 0) { o.ux = -o.ux; o.uz = -o.uz; o.vx = -o.vx; o.vz = -o.vz; }   // +u = south end, -u = campus end
  const y0 = W.h(o.cx, o.cz) + 0.02, P = (u, v) => [o.cx + o.ux * u + o.vx * v, o.cz + o.uz * u + o.vz * v], P3 = (u, v, y) => { const p = P(u, v); return [p[0], y0 + y, p[1]]; };
  const con = new MB(), seat = new MB(), turf = new MB(), A = 63, B = 33, RC = 18, DEEP = 30, TOP = 15.5, conc = col('#c9c5ba'), dark = col('#8d8a82'), garnet = col('#73000a');
  // rounded-rectangle loop around the field: points with outward normals (in u,v)
  const loop = []; const seg = 8;
  const corner = (cu, cv, a0) => { for (let i = 0; i <= seg; i++) { const a = a0 + i / seg * Math.PI / 2; loop.push({ u: cu + Math.cos(a) * RC, v: cv + Math.sin(a) * RC, nu: Math.cos(a), nv: Math.sin(a), gap: i === seg / 2 || i === seg / 2 - 1 }); } };
  const straight = (u0, v0, u1, v1, nu, nv, n) => { for (let i = 1; i < n; i++) loop.push({ u: u0 + (u1 - u0) * i / n, v: v0 + (v1 - v0) * i / n, nu, nv }); };
  corner(A - RC, B - RC, 0); straight(A - RC, B, -(A - RC), B, 0, 1, 9); corner(-(A - RC), B - RC, Math.PI / 2); straight(-A, B - RC, -A, -(B - RC), -1, 0, 4);
  corner(-(A - RC), -(B - RC), Math.PI); straight(-(A - RC), -B, A - RC, -B, 0, -1, 9); corner(A - RC, -(B - RC), Math.PI * 1.5); straight(A, -(B - RC), A, B - RC, 1, 0, 4);
  let cum = 0;
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i], b = loop[(i + 1) % loop.length], L = Math.hypot(b.u - a.u, b.v - a.v), u0 = cum / 6, u1 = (cum + L) / 6; cum += L;
    const ai = P(a.u, a.v), bi = P(b.u, b.v), ao = P(a.u + a.nu * DEEP, a.v + a.nv * DEEP), bo = P(b.u + b.nu * DEEP, b.v + b.nv * DEEP);
    const wedge = (pi, po) => { con.tri([pi[0], y0, pi[1]], [pi[0], y0 + 1.7, pi[1]], [po[0], y0 + TOP, po[1]], dark); con.tri([pi[0], y0, pi[1]], [po[0], y0 + TOP, po[1]], [po[0], y0, po[1]], dark); W.addWall(pi[0], pi[1], po[0], po[1]); };
    if (a.gap) { if (!loop[(i + loop.length - 1) % loop.length].gap) wedge(ai, ao); if (!b.gap) wedge(bi, bo); continue; }
    con.wall(ai, bi, y0, y0 + 1.7, garnet); W.addWall(ai[0], ai[1], bi[0], bi[1]);
    seat.quad([ai[0], y0 + 1.7, ai[1]], [bi[0], y0 + 1.7, bi[1]], [bo[0], y0 + TOP, bo[1]], [ao[0], y0 + TOP, ao[1]], undefined, [u0, 0, u1, 0, u1, 2.4, u0, 2.4]);
    con.wall(ao, bo, y0, y0 + TOP + 1.1, conc, 0, L / 4, 0, 4); con.wall(ao, bo, y0 + TOP - 2.2, y0 + TOP - 0.6, garnet); W.addWall(ao[0], ao[1], bo[0], bo[1]);
  }
  // upper decks: east, west (sidelines) and south end
  const deck = (c0, c1, front, depth, yf, yr, alongU) => {
    const n = Math.round(Math.abs(c1 - c0) / 14.5), sgn = Math.sign(front), Q = (t, d, y) => alongU ? P3(t, front + sgn * d, y) : P3(front + sgn * d, t, y);
    for (let i = 0; i < n; i++) {
      const t0 = c0 + (c1 - c0) * i / n, t1 = c0 + (c1 - c0) * (i + 1) / n;
      seat.quad(Q(t0, 0, yf), Q(t1, 0, yf), Q(t1, depth, yr), Q(t0, depth, yr), undefined, [i * 2.4, 0, i * 2.4 + 2.4, 0, i * 2.4 + 2.4, 2, i * 2.4, 2]);
      con.quad(Q(t0, 0, yf - 1.2), Q(t1, 0, yf - 1.2), Q(t1, depth, yr - 1.4), Q(t0, depth, yr - 1.4), dark);         // underside
      con.quad(Q(t0, 0, yf - 1.2), Q(t1, 0, yf - 1.2), Q(t1, 0, yf + 1), Q(t0, 0, yf + 1), garnet);                     // front fascia
      con.quad(Q(t0, depth, yr - 7), Q(t1, depth, yr - 7), Q(t1, depth, yr + 1.2), Q(t0, depth, yr + 1.2), conc);       // back wall
    }
    for (let i = 0; i <= n; i++) {          // raker frames
      const t = c0 + (c1 - c0) * i / n, col2 = (d, top) => { const p = Q(t, d, 0); con.box(p[0], p[2], y0, y0 + top, 0.7, 0.7, conc, o.ux, o.uz, 4, false); W.addCircle(p[0], p[2], 0.9, 6); };
      col2(depth - 0.8, yr - 1.4); col2(depth * 0.52, yf + (yr - yf) * 0.52 - 1.3);
      const a = Q(t, 0, yf - 1.2), b2 = Q(t, depth, yr - 1.4), w = alongU ? [o.ux * 0.45, o.uz * 0.45] : [o.vx * 0.45, o.vz * 0.45];
      con.quad([a[0] - w[0], a[1] - 1.6, a[2] - w[1]], [a[0] + w[0], a[1] - 1.6, a[2] + w[1]], [b2[0] + w[0], b2[1] - 1.6, b2[2] + w[1]], [b2[0] - w[0], b2[1] - 1.6, b2[2] - w[1]], conc);
      con.quad([a[0] - w[0], a[1], a[2] - w[1]], [a[0] - w[0], a[1] - 1.6, a[2] - w[1]], [b2[0] - w[0], b2[1] - 1.6, b2[2] - w[1]], [b2[0] - w[0], b2[1], b2[2] - w[1]], conc);
      con.quad([a[0] + w[0], a[1], a[2] + w[1]], [a[0] + w[0], a[1] - 1.6, a[2] + w[1]], [b2[0] + w[0], b2[1] - 1.6, b2[2] + w[1]], [b2[0] + w[0], b2[1], b2[2] + w[1]], conc);
    }
    for (const t of [c0, c1]) con.tri(Q(t, 0, yf - 1.2), Q(t, depth, yr - 1.4), Q(t, depth, yr + 1.2), conc), con.tri(Q(t, 0, yf - 1.2), Q(t, depth, yr + 1.2), Q(t, 0, yf + 1), conc);
  };
  deck(-58, 58, B + 17, 27, 18, 38, true); deck(-58, 58, -(B + 17), 27, 18, 38, true); deck(-36, 36, A + 17, 24, 17, 33, false);
  // light racks over the sideline decks
  for (const s of [-1, 1]) { const v = s * (B + 44.5); for (let t = -50; t <= 50; t += 25) { const p = P(t, v); con.box(p[0], p[1], y0 + 38, y0 + 44, 0.25, 0.25, dark, o.ux, o.uz, 4, false); } const p = P(0, v); con.box(p[0], p[1], y0 + 44, y0 + 46.4, 54, 0.5, col('#e8e8e4'), o.ux, o.uz, 4); }
  // spiral ramp towers at the four corners
  for (const [su, sv] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const p = P(su * (A + 6), sv * (B + 58)); for (let k = 0; k < 7; k++) { con.cyl(p[0], p[1], y0 + k * 4.6, y0 + k * 4.6 + 1.5, 11.5, 11.5, conc, 20, false); con.cyl(p[0], p[1], y0 + k * 4.6 + 1.5, y0 + k * 4.6 + 4.6, 10.2, 10.2, col('#3a3c40'), 20, k === 6); } W.addCircle(p[0], p[1], 11.6, 14); }
  // field
  const fh = 54.86, fw = 24.38; turf.poly(loop.map(q => P(q.u, q.v)), y0 + 0.02, col('#356f33'), 4);
  const fm = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ map: T.field(), roughness: 1 }));
  { const c = [P3(-fh, fw, 0.05), P3(fh, fw, 0.05), P3(fh, -fw, 0.05), P3(-fh, -fw, 0.05)]; fm.geometry.setAttribute('position', new THREE.Float32BufferAttribute(c.flat(), 3)); fm.geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); fm.geometry.setIndex([0, 1, 2, 0, 2, 3]); fm.geometry.computeVertexNormals(); fm.material.side = THREE.DoubleSide; fm.material.map.anisotropy = 16; fm.receiveShadow = true; W.scene.add(fm); }
  for (const s of [-1, 1]) { const yel = col('#e8c21c'), b = P(s * (fh + 1.5), 0), e = P(s * fh, 0); con.cyl(b[0], b[1], y0, y0 + 3.05, 0.12, 0.1, yel, 6); const c1 = P(s * fh, -2.82), c2 = P(s * fh, 2.82); con.box(e[0], e[1], y0 + 2.95, y0 + 3.15, 0.09, 2.82, yel, o.ux, o.uz, 3); con.box((b[0] + e[0]) / 2, (b[1] + e[1]) / 2, y0 + 2.95, y0 + 3.15, 0.75, 0.09, yel, o.ux, o.uz, 3); con.cyl(c1[0], c1[1], y0 + 3.05, y0 + 12, 0.07, 0.05, yel, 5); con.cyl(c2[0], c2[1], y0 + 3.05, y0 + 12, 0.07, 0.05, yel, 5); }
  // video board at the campus (north) end, name on its back
  const vb = P(-(A + 36), 0); for (const s of [-1, 1]) { const p = P(-(A + 36.8), s * 16); con.box(p[0], p[1], y0, y0 + 19, 1.1, 1.1, dark, o.ux, o.uz, 4, false); W.addCircle(p[0], p[1], 1.5, 6); }
  con.box(vb[0] - o.ux * 0.9, vb[1] - o.uz * 0.9, y0 + 18, y0 + 36, 0.8, 24, col('#1a1b1d'), o.ux, o.uz, 4);
  signPlane(W, T.videoBoard(), vb[0] + o.ux * 0.05, y0 + 27, vb[1] + o.uz * 0.05, 47, 17.4, o.ux, o.uz);
  signPlane(W, T.sign('WILLIAMS-BRICE STADIUM', { w: 2048, h: 384, size: 150, sub: 'HOME OF THE FIGHTING GAMECOCKS', border: '#ffffff' }), vb[0] - o.ux * 1.8, y0 + 27, vb[1] - o.uz * 1.8, 47, 8.8, -o.ux, -o.uz);
  put(W, con, std(T.flat('#d6d2c7', 'concrete', 45)), 'stadium-concrete'); put(W, seat, std(T.seats(), { roughness: 0.7 }), 'stadium-seats'); const tm = put(W, turf, std(T.flat('#4a8a45', 'stucco', 46), { roughness: 1 }), 'stadium-turf'); tm.castShadow = false;
  const gate = P(-(A + 100), 0); W.marks.stadium = { x: gate[0], z: gate[1], look: [o.cx, o.cz] }; W.marks.field = { x: o.cx, z: o.cz, look: P(-A, 0) };
  W.stadium = { o, y0, A, B };
}

function saltyNut(W) {
  const b = W.special.saltyNut, o = obb(b.r), yb = b.y, H = 4.6, mb = new MB(), wd = new MB(), brick = new MB(), rnd = rng(77);
  // front = the side facing the nearest street
  let best = null; for (const r of W.data.roads) { if (!/tertiary|secondary|residential|primary/.test(r.c)) continue; for (const p of r.r) { const d = Math.hypot(p[0] - o.cx, p[1] - o.cz); if (!best || d < best.d) best = { d, p }; } }
  const fu = (best.p[0] - o.cx) * o.ux + (best.p[1] - o.cz) * o.uz, fv = (best.p[0] - o.cx) * o.vx + (best.p[1] - o.cz) * o.vz, frontU = Math.abs(fu) - o.hl > Math.abs(fv) - o.hw;
  const P = (u, v) => [o.cx + o.ux * u + o.vx * v, o.cz + o.uz * u + o.vz * v];
  const r = b.r, wallC = col('#fff');
  for (let i = 0; i < r.length; i++) { const a = r[i], c = r[(i + 1) % r.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]); brick.wall(a, c, b.ylo - 1, yb + H, wallC, 0, L / 3.2, 0, (H + 1) / 3.2); }
  mb.poly(r, yb + H - 0.4, col('#8f8d86'), 4); W.addSolid(r);
  // the deck: wraps the back and one side ("the biggest deck in Five Points")
  const dy = yb + 0.45, dk = col('#fff'), su = frontU ? -Math.sign(fu) : 1, sv = frontU ? 1 : -Math.sign(fv);
  const decks = [{ c: P(su * (o.hl + 5), sv * 2.5), hl: 5, hw: o.hw + 2.5 }, { c: P(0, sv * (o.hw + 2.5)), hl: o.hl, hw: 2.5 }];
  for (const d of decks) {
    wd.box(d.c[0], d.c[1], b.ylo - 1, dy, d.hl, d.hw, dk, o.ux, o.uz, 2.2); W.pads.push({ cx: d.c[0], cz: d.c[1], ux: o.ux, uz: o.uz, hl: d.hl, hw: d.hw, y: dy });
  }
  // railing round the big deck, picnic tables, umbrellas
  const D = decks[0], rail = (u0, v0, u1, v1) => { const a = [D.c[0] + o.ux * u0 + o.vx * v0, D.c[1] + o.uz * u0 + o.vz * v0], c = [D.c[0] + o.ux * u1 + o.vx * v1, D.c[1] + o.uz * u1 + o.vz * v1], L = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.ceil(L / 1.8); wd.box((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, dy + 0.95, dy + 1.05, L / 2, 0.05, dk, (c[0] - a[0]) / L, (c[1] - a[1]) / L, 2.2); wd.box((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, dy + 0.45, dy + 0.52, L / 2, 0.03, dk, (c[0] - a[0]) / L, (c[1] - a[1]) / L, 2.2); for (let i = 0; i <= n; i++) wd.box(a[0] + (c[0] - a[0]) * i / n, a[1] + (c[1] - a[1]) * i / n, dy, dy + 1.05, 0.05, 0.05, dk, o.ux, o.uz, 2.2, false); };
  rail(su * D.hl, -D.hw, su * D.hl, D.hw); rail(-D.hl, -sv * D.hw, D.hl, -sv * D.hw); rail(-su * D.hl + su * 3, sv * D.hw, su * D.hl, sv * D.hw);
  for (let i = 0; i < 4; i++) {
    const p = [D.c[0] + o.ux * ((i % 2) * 4.6 - 2.3) + o.vx * ((i >> 1) * (D.hw) - D.hw / 2), D.c[1] + o.uz * ((i % 2) * 4.6 - 2.3) + o.vz * ((i >> 1) * (D.hw) - D.hw / 2)];
    wd.box(p[0], p[1], dy + 0.7, dy + 0.76, 0.9, 0.4, dk, o.ux, o.uz, 2.2); for (const s of [-1, 1]) { wd.box(p[0] + o.vx * s * 0.62, p[1] + o.vz * s * 0.62, dy + 0.42, dy + 0.47, 0.9, 0.14, dk, o.ux, o.uz, 2.2); wd.box(p[0] + o.ux * s * 0.7, p[1] + o.uz * s * 0.7, dy, dy + 0.7, 0.05, 0.6, dk, o.ux, o.uz, 2.2, false); }
    mb.cyl(p[0], p[1], dy + 0.76, dy + 2.5, 0.025, 0.025, col('#444'), 5); mb.cyl(p[0], p[1], dy + 2.15, dy + 2.6, 1.5, 0.05, i % 2 ? col('#73000a') : col('#1c1c1e'), 8, false);
  }
  // peanut shells on the deck
  for (let i = 0; i < 160; i++) { const u = (rnd() - 0.5) * 2 * D.hl, v = (rnd() - 0.5) * 2 * D.hw, p = [D.c[0] + o.ux * u + o.vx * v, D.c[1] + o.uz * u + o.vz * v]; mb.box(p[0], p[1], dy, dy + 0.02, 0.035, 0.018, col('#c9a56a'), Math.cos(i), Math.sin(i), 1); }
  // sign over the street front + awning
  const fs = frontU ? { p: P(Math.sign(fu) * (o.hl + 0.12), 0), n: [o.ux * Math.sign(fu), o.uz * Math.sign(fu)], w: o.hw * 1.5 } : { p: P(0, Math.sign(fv) * (o.hw + 0.12)), n: [o.vx * Math.sign(fv), o.vz * Math.sign(fv)], w: Math.min(o.hl * 1.5, 12) };
  signPlane(W, T.sign('SALTY NUT CAFE', { bg: '#1d3b2a', fg: '#f3e6c0', w: 1024, h: 256, size: 120, sub: 'saltiest nuts · biggest deck in Five Points', border: '#f3e6c0' }), fs.p[0], yb + H - 1.0, fs.p[1], fs.w, fs.w / 4, fs.n[0], fs.n[1]);
  { const ax = -fs.n[1], az = fs.n[0], hw2 = fs.w / 2 + 0.5, y1 = yb + 2.9, a = [fs.p[0] - ax * hw2, y1, fs.p[1] - az * hw2], c = [fs.p[0] + ax * hw2, y1, fs.p[1] + az * hw2]; mb.quad(a, c, [c[0] + fs.n[0] * 1.5, y1 - 0.6, c[2] + fs.n[1] * 1.5], [a[0] + fs.n[0] * 1.5, y1 - 0.6, a[2] + fs.n[1] * 1.5], col('#73000a')); }
  { const ax = -fs.n[1], az = fs.n[0], F = (t, y, k = 0.06) => [fs.p[0] + ax * t + fs.n[0] * k, yb + y, fs.p[1] + az * t + fs.n[1] * k], rect = (t0, t1, y0, y1, c, k) => mb.quad(F(t0, y0, k), F(t1, y0, k), F(t1, y1, k), F(t0, y1, k), c);
    rect(-0.75, 0.75, 0, 2.35, col('#f3e6c0'), 0.05); rect(-0.62, 0.62, 0.05, 2.22, col('#1d3b2a'), 0.08); rect(-0.4, 0.4, 1.1, 2.0, col('#2a3640'), 0.1);
    for (const s of [-1, 1]) { const t = s * Math.min(fs.w * 0.36, 4.2); rect(t - 1.25, t + 1.25, 0.9, 2.3, col('#f3e6c0'), 0.05); rect(t - 1.12, t + 1.12, 1.02, 2.18, col('#2a3640'), 0.08); rect(t - 0.04, t + 0.04, 1.02, 2.18, col('#f3e6c0'), 0.1); } }
  put(W, brick, std(T.flat('#9a5a42', 'brick', 47)), 'salty-brick'); put(W, wd, std(T.wood()), 'salty-wood'); put(W, mb, std(T.flat('#ffffff', 'plain', 48)), 'salty-misc');
  W.marks.saltyNut = { x: fs.p[0] + fs.n[0] * 16, z: fs.p[1] + fs.n[1] * 16, look: [o.cx, o.cz] };
}
