// Terrain, painted ground, road ribbons, batched buildings, instanced trees, water, collision.
import * as THREE from 'three';
import { MB, ring, pip, obb, rng, centroid, col } from './util.js';
import * as T from './textures.js';

const DRIVE = new Set(['primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'service', 'living_street', 'track']);
const HOUSE = new Set(['detached', 'house', 'bungalow', 'semidetached_house', 'residential', 'terrace']);
const HS_BUFF = new Set(['Rutledge College', 'DeSaussure College', 'Harper College', 'Elliott College', 'Legare College', 'Pinckney College', 'Lieber College', 'McCutchen House', "President's House", 'Flinn Hall']);
const HS_BRICK = new Set(['McKissick Museum', 'South Caroliniana Library', 'Currell College', 'Currell Annex', 'Osborne Administration Building', 'Thornwell College', 'Maxcy College', 'Longstreet Theatre', 'Longstreet Annex', 'Woodrow College', 'Preston College', 'Barnwell College', 'Sloan College', 'Hamilton College', 'Davis College', 'Petigru College', 'Wardlaw College']);

export function buildWorld(data, scene, q) {
  const W = { data, scene, q, special: {}, mats: {}, tick: [] };
  const G = data.grid, HH = Float32Array.from(G.h, v => v / 100);
  W.h = (x, z) => {
    let fx = (x - G.x0) / G.step, fz = (z - G.z0) / G.step;
    fx = Math.min(G.nx - 1.001, Math.max(0, fx)); fz = Math.min(G.nz - 1.001, Math.max(0, fz));
    const i = fx | 0, j = fz | 0; fx -= i; fz -= j; const k = j * G.nx + i;
    return (HH[k] * (1 - fx) + HH[k + 1] * fx) * (1 - fz) + (HH[k + G.nx] * (1 - fx) + HH[k + G.nx + 1] * fx) * fz;
  };
  // ---- collision: wall segments + circles in a uniform grid, solid polygons for the camera ----
  const CS = 16, cells = new Map(), key = (i, j) => i * 4096 + j, solids = new Map();
  const cell = (m, i, j) => { const k = key(i, j); let c = m.get(k); if (!c) m.set(k, c = []); return c; };
  W.addWall = (ax, az, bx, bz) => {
    const s = [ax, az, bx, bz];
    for (let i = Math.floor((Math.min(ax, bx) - 1) / CS); i <= Math.floor((Math.max(ax, bx) + 1) / CS); i++)
      for (let j = Math.floor((Math.min(az, bz) - 1) / CS); j <= Math.floor((Math.max(az, bz) + 1) / CS); j++) cell(cells, i, j).push(s);
  };
  W.addRingWalls = r => { for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; W.addWall(a[0], a[1], b[0], b[1]); } };
  W.addCircle = (x, z, r, n = 8) => { const pts = []; for (let i = 0; i < n; i++) pts.push([x + Math.cos(i / n * 6.2832) * r, z + Math.sin(i / n * 6.2832) * r]); W.addRingWalls(pts); };
  W.addSolid = r => {
    W.addRingWalls(r); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of r) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
    for (let i = Math.floor(x0 / CS); i <= Math.floor(x1 / CS); i++) for (let j = Math.floor(z0 / CS); j <= Math.floor(z1 / CS); j++) cell(solids, i, j).push(r);
  };
  const wets = []; W.addWet = r => wets.push(r); W.wet = (x, z) => { for (const r of wets) if (pip(x, z, r)) return true; return false; };
  W.inside = (x, z) => { const c = solids.get(key(Math.floor(x / CS), Math.floor(z / CS))); if (c) for (const r of c) if (pip(x, z, r)) return true; return false; };
  W.collide = (p, rad) => {
    for (let pass = 0; pass < 2; pass++) {
      const c = cells.get(key(Math.floor(p.x / CS), Math.floor(p.z / CS))); if (!c) return;
      for (const s of c) {
        const dx = s[2] - s[0], dz = s[3] - s[1], t = Math.max(0, Math.min(1, ((p.x - s[0]) * dx + (p.z - s[1]) * dz) / (dx * dx + dz * dz || 1e-9)));
        const ex = p.x - s[0] - dx * t, ez = p.z - s[1] - dz * t, d = Math.hypot(ex, ez);
        if (d < rad && d > 1e-5) { p.x += ex / d * (rad - d); p.z += ez / d * (rad - d); }
      }
    }
  };
  const B = data.bounds;
  W.clampToWorld = p => { p.x = Math.min(B[2] - 5, Math.max(B[0] + 5, p.x)); p.z = Math.min(B[3] - 5, Math.max(B[1] + 5, p.z)); };

  // The stadium promenade (invented link from Blossom Street to the moved stadium).
  const sc = data.stadiumCentre;
  data.roads.push({ c: 'pedestrian', w: 12, n: 'Gamecock Walk', s: 'bricks', p: [sc[0] * 10, 6200, sc[0] * 10, 7350] });
  for (const r of data.roads) r.r = ring(r.p);
  for (const a of data.areas) a.r = ring(a.p);
  for (const b of data.buildings) b.r = ring(b.p);
  W.poi = {}; for (const k of ['horseshoe', 'pool', 'poolJets', 'pitch', 'stadium', 'saltyNode']) W.poi[k] = ring(data.pois[k]);
  W.special[data.pois.library] = 'library'; W.special[data.pois.saltyNut] = 'saltyNut';

  buildGround(W, G, HH); buildRoads(W); buildBuildings(W); buildWater(W); buildTrees(W);
  return W;
}

function roadKind(W, r) {
  if (r.n === 'The Horseshoe') { r.w = Math.max(r.w, 5.2); return 'oldBrick'; }
  if (r.s === 'crossing') { r.w = 3; return 'cross'; }
  if (DRIVE.has(r.c)) return (r.c === 'primary' || r.c === 'secondary' || r.c === 'tertiary') ? 'asphaltLined' : 'asphalt';
  const p = r.r[r.r.length >> 1]; const nearHS = Math.abs(p[0] + 9) < 175 && Math.abs(p[1] - 2) < 110;
  if (/brick|paving/.test(r.s) || r.c === 'pedestrian' || nearHS) return 'brick';
  return r.s === 'wood' ? 'wood' : 'concrete';
}

function buildGround(W, G, HH) {
  const { data, q } = W, x0 = G.x0, z0 = G.z0, wx = (G.nx - 1) * G.step, wz = (G.nz - 1) * G.step;
  const CW = q.groundPx, CH = Math.round(CW * wz / wx), [c, g] = T.cv(CW, CH), s = CW / wx, rnd = rng(7);
  const path = r => { g.beginPath(); r.forEach((p, i) => i ? g.lineTo((p[0] - x0) * s, (p[1] - z0) * s) : g.moveTo((p[0] - x0) * s, (p[1] - z0) * s)); };
  g.fillStyle = '#62803f'; g.fillRect(0, 0, CW, CH);
  for (let i = 0; i < 1400; i++) {   // large patches so lawns are not one flat green
    const x = rnd() * CW, y = rnd() * CH, r = (15 + rnd() * 70) * s, gr = g.createRadialGradient(x, y, 0, x, y, r), t = rnd();
    gr.addColorStop(0, t < 0.4 ? 'rgba(40,70,20,0.16)' : t < 0.75 ? 'rgba(150,160,70,0.13)' : 'rgba(110,95,60,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const AC = { park: '#58863a', grass: '#5d8a3c', wood: '#4a6e33', parking: '#56575a', sand: '#cbb98f', pitch: '#4c9440', water: '#2f4a50' };
  const fillAreas = ks => { for (const k of ks) for (const a of data.areas) if (a.k === k) { path(a.r); g.closePath(); g.fillStyle = AC[k]; g.fill(); if (k === 'parking') { g.strokeStyle = '#8f8c84'; g.lineWidth = 0.6 * s; g.stroke(); } } };
  fillAreas(['wood', 'grass', 'park']);
  const P = data.pois.precinct; g.fillStyle = '#5b873b'; g.fillRect((P[0] - x0) * s, (P[1] - z0) * s, (P[2] - P[0]) * s, (P[3] - P[1]) * s);
  // real lawns are uneven: dry and lush patches, clover, bare spots, thin grass and litter under trees, worn path edges
  const stamp = rgb => { const [sc, sg] = T.cv(64, 64); for (let i = 0; i < 7; i++) { const x = 32 + (rnd() - 0.5) * 26, y = 32 + (rnd() - 0.5) * 26, r = 9 + rnd() * 10, gr = sg.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${rgb},0.55)`); gr.addColorStop(1, `rgba(${rgb},0)`); sg.fillStyle = gr; sg.fillRect(0, 0, 64, 64); } return sc; };
  const mk = rgb => [stamp(rgb), stamp(rgb), stamp(rgb)], DRY = mk('172,160,86'), LUSH = mk('40,80,26'), CLOVER = mk('66,118,52'), DIRT = mk('114,94,66'), STRAW = mk('150,104,62');
  const blot = (sp, x, z, rm, a) => { const r = rm * s; g.globalAlpha = a; g.drawImage(sp[rnd() * 3 | 0], (x - x0) * s - r, (z - z0) * s - r, r * 2, r * 2); };
  for (let i = 0; i < 52000; i++) { const x = x0 + rnd() * wx, z = z0 + rnd() * wz, t = rnd(); if (t < 0.36) blot(DRY, x, z, 2 + rnd() * 7, 0.3 + rnd() * 0.5); else if (t < 0.66) blot(LUSH, x, z, 2 + rnd() * 7, 0.3 + rnd() * 0.5); else if (t < 0.8) blot(CLOVER, x, z, 1 + rnd() * 3, 0.5 + rnd() * 0.4); else blot(DIRT, x, z, 0.5 + rnd() * 1.8, 0.6 + rnd() * 0.4); }
  for (let i = 0; i < data.trees.length; i += 4) { const x = data.trees[i] / 10, z = data.trees[i + 1] / 10, k = data.trees[i + 2], sc = data.trees[i + 3] / 100; if (k === 0) { blot(DIRT, x, z, 7.5 * sc, 0.45); blot(DIRT, x, z, 3.2 * sc, 0.9); } else if (k === 2) blot(STRAW, x, z, 3.2, 0.9); else blot(DIRT, x, z, k === 4 ? 1.2 : 2.2, 0.8); }
  g.globalAlpha = 1; g.lineCap = 'round'; g.lineJoin = 'round';
  for (const r of data.roads) if (!DRIVE.has(r.c)) { path(r.r); g.strokeStyle = 'rgba(120,102,72,0.3)'; g.lineWidth = (r.w + 1.8) * s; g.stroke(); }
  fillAreas(['parking', 'sand', 'pitch', 'water']);
  path(W.poi.stadium); g.closePath(); g.strokeStyle = '#8f8c84'; g.lineWidth = 78 * s; g.stroke(); g.strokeStyle = '#58595c'; g.lineWidth = 72 * s; g.stroke(); g.fillStyle = '#58595c'; g.fill();
  // roads: sidewalk band, then surface (the ribbon meshes sit on top for crisp edges up close)
  g.lineCap = 'round'; g.lineJoin = 'round';
  const RC = { asphalt: '#4d4e50', asphaltLined: '#4a4b4d', brick: '#8f5642', oldBrick: '#7f4c3c', concrete: '#b3afa4', wood: '#8a6a48' };
  for (const r of data.roads) { r.kind = roadKind(W, r); if (r.kind.startsWith('asphalt') && r.c !== 'service') { path(r.r); g.strokeStyle = '#b5b1a6'; g.lineWidth = (r.w + 0.7) * s; g.stroke(); } }
  for (const k of ['concrete', 'wood', 'brick', 'oldBrick', 'asphalt', 'asphaltLined']) for (const r of data.roads) if (r.kind === k) { path(r.r); g.strokeStyle = RC[k]; g.lineWidth = Math.max(1.2, r.w * s); g.stroke(); }
  for (const b of data.buildings) { path(b.r); g.closePath(); g.strokeStyle = '#9b978b'; g.lineWidth = 2.4 * s; g.stroke(); g.fillStyle = '#7d7a72'; g.fill(); }
  W.groundCanvas = c; W.groundMap = { x0, z0, s };
  { // a coarse copy of the painted ground: where grass is, and what colour it is there
    const MW = CW >= 4096 ? 2048 : 1024, MH = Math.round(MW * CH / CW), [mc, mg] = T.cv(MW, MH); mg.drawImage(c, 0, 0, MW, MH); const id = mg.getImageData(0, 0, MW, MH).data; W.grassRGB = id;
    W.grassAt = (x, z) => { const px = (x - x0) / wx * MW | 0, pz = (z - z0) / wz * MH | 0; if (px < 0 || pz < 0 || px >= MW || pz >= MH) return -1; const i = (pz * MW + px) * 4; return id[i + 1] > id[i] * 1.08 && id[i + 1] > id[i + 2] * 1.25 ? i : -1; }; }

  const n = G.nx * G.nz, pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = new Uint32Array((G.nx - 1) * (G.nz - 1) * 6);
  for (let j = 0, k = 0; j < G.nz; j++) for (let i = 0; i < G.nx; i++, k++) { pos[k * 3] = x0 + i * G.step; pos[k * 3 + 1] = HH[k]; pos[k * 3 + 2] = z0 + j * G.step; uv[k * 2] = i / (G.nx - 1); uv[k * 2 + 1] = 1 - j / (G.nz - 1); }
  for (let j = 0, t = 0; j < G.nz - 1; j++) for (let i = 0; i < G.nx - 1; i++) { const a = j * G.nx + i, b = a + 1, d = a + G.nx, e = d + 1; idx[t++] = a; idx[t++] = d; idx[t++] = b; idx[t++] = b; idx[t++] = d; idx[t++] = e; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeVertexNormals();
  const map = T.tex(c, false); map.anisotropy = 16;
  const mat = new THREE.MeshStandardMaterial({ map, roughness: 1, metalness: 0 });
  const det = T.detail(); const rep = new THREE.Vector2(wx / 3.5, wz / 3.5);
  mat.onBeforeCompile = sh => {
    sh.uniforms.uDet = { value: det }; sh.uniforms.uRep = { value: rep };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uDet; uniform vec2 uRep;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n float dn = texture2D(uDet, vMapUv * uRep).r; float dn2 = texture2D(uDet, vMapUv * uRep * 0.13).g; diffuseColor.rgb *= (0.5 + 1.0 * dn) * (0.8 + 0.4 * dn2); float grs = smoothstep(0.02, 0.1, diffuseColor.g - max(diffuseColor.r, diffuseColor.b)); float dn3 = texture2D(uDet, vMapUv * uRep * 0.037 + 0.31).r; diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(1.16, 1.06, 0.78), vec3(0.84, 1.0, 0.9), smoothstep(0.42, 0.58, dn3)), grs * 0.55);');
  };
  const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true; mesh.name = 'ground'; W.scene.add(mesh);
  // a big skirt so the horizon is land, not void
  const skirt = new THREE.Mesh(new THREE.RingGeometry(900, 9000, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#55713a', roughness: 1 }));
  skirt.position.set(x0 + wx / 2, -52, z0 + wz / 2); W.scene.add(skirt);
}

function buildRoads(W) {
  const order = ['asphalt', 'asphaltLined', 'cross', 'concrete', 'wood', 'brick', 'oldBrick'], mb = { curb: new MB() }; for (const k of order) mb[k] = new MB();
  const lift = { asphalt: 0.06, asphaltLined: 0.075, cross: 0.09, concrete: 0.10, wood: 0.11, brick: 0.125, oldBrick: 0.135 }, tile = { asphalt: 16, asphaltLined: 16, cross: 1.2, concrete: 3, wood: 3, brick: 3.2, oldBrick: 5.2 };
  const B = W.data.bounds, roads = W.data.roads, curbed = r => r.kind.startsWith('asphalt') && r.c !== 'service' && r.c !== 'track';
  // samples of every street surface, so a curb stops where another street crosses it
  const CG = new Map(), ck = (x, z) => Math.floor(x / 30) * 4096 + Math.floor(z / 30);
  roads.forEach((r, id) => { if (!r.kind.startsWith('asphalt')) return; for (let i = 0; i < r.r.length - 1; i++) { const a = r.r[i], c = r.r[i + 1], n = Math.max(1, Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1]) / 2)); for (let j = 0; j <= n; j++) { const x = a[0] + (c[0] - a[0]) * j / n, z = a[1] + (c[1] - a[1]) * j / n, k = ck(x, z); let l = CG.get(k); if (!l) CG.set(k, l = []); l.push(x, z, id, r.w / 2); } } });
  const inOther = (x, z, id) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = CG.get(ck(x + i * 30, z + j * 30)); if (l) for (let q = 0; q < l.length; q += 4) if (l[q + 2] !== id && Math.hypot(l[q] - x, l[q + 1] - z) < l[q + 3] - 0.4) return true; } return false; };
  const stone = col('#c9c5ba'), stoneTop = col('#d8d4c9');
  roads.forEach((r, id) => {
    const k = r.kind, m = mb[k], P = [];
    for (let i = 0; i < r.r.length - 1; i++) { const a = r.r[i], b = r.r[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5)); for (let j = 0; j < n; j++) P.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]); }
    P.push(r.r[r.r.length - 1]);
    const y = lift[k] + (id % 7) * 0.003, hw = r.w / 2, full = k.startsWith('asphalt') || k === 'oldBrick' || k === 'cross', uw = full ? 1 : r.w / tile[k], cb = curbed(r);
    let prev = null, cum = 0;
    for (let i = 0; i < P.length; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)]; let dx = b[0] - a[0], dz = b[1] - a[1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      const p = P[i]; if (i) cum += Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]);
      const hc = W.h(p[0], p[1]) - 0.02, side = sg => { const x = p[0] - dz * hw * sg, z = p[1] + dx * hw * sg, yy = Math.max(W.h(x, z), hc) + y, ox = p[0] - dz * (hw + 0.2) * sg, oz = p[1] + dx * (hw + 0.2) * sg; return { p: [x, yy, z], o: [ox, yy + 0.13, oz], ok: cb && !inOther(p[0] - dz * (hw - 0.5) * sg, p[1] + dx * (hw - 0.5) * sg, id) && !inOther(ox, oz, id) }; };
      const cur = { l: side(1), r: side(-1), v: cum / tile[k] };
      if (prev && p[0] > B[0] - 160 && p[0] < B[2] + 160 && p[1] > B[1] - 160 && p[1] < B[3] + 160) {
        m.quad(prev.l.p, cur.l.p, cur.r.p, prev.r.p, undefined, [0, prev.v, 0, cur.v, uw, cur.v, uw, prev.v]);
        for (const sd of ['l', 'r']) { const A = prev[sd], C = cur[sd]; if (!A.ok || !C.ok) continue; const at = [A.p[0], A.o[1], A.p[2]], ct = [C.p[0], C.o[1], C.p[2]], v0 = prev.v * 5, v1 = cur.v * 5;
          mb.curb.quad(A.p, C.p, ct, at, stone, [v0, 0, v1, 0, v1, 0.05, v0, 0.05]); mb.curb.quad(at, ct, C.o, A.o, stoneTop, [v0, 0, v1, 0, v1, 0.08, v0, 0.08]); mb.curb.quad(A.o, C.o, [C.o[0], C.o[1] - 0.3, C.o[2]], [A.o[0], A.o[1] - 0.3, A.o[2]], stone, [v0, 0, v1, 0, v1, 0.1, v0, 0.1]); }
      }
      prev = cur;
    }
  });
  const tx = { asphalt: T.asphalt(false), asphaltLined: T.asphalt(true), cross: T.crosswalk(), brick: T.brickWalk(), oldBrick: T.oldBrick(), concrete: T.concreteWalk(), wood: T.wood() };
  let o = 0;
  for (const k of order) {
    if (mb[k].empty) continue; o++;
    const mat = new THREE.MeshStandardMaterial({ map: tx[k], roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1 - o, polygonOffsetUnits: -2 - o * 2, side: THREE.DoubleSide, alphaTest: k === 'cross' ? 0.5 : 0 });
    W.mats[k] = mat; const mesh = new THREE.Mesh(mb[k].build(), mat); mesh.receiveShadow = true; mesh.name = 'road-' + k; W.scene.add(mesh);
  }
  if (!mb.curb.empty) { const cm = new THREE.Mesh(mb.curb.build(), new THREE.MeshStandardMaterial({ map: T.flat('#d2cec3', 'concrete', 51), vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })); cm.receiveShadow = cm.castShadow = true; cm.name = 'curbs'; W.scene.add(cm); }
}
const m_door = (m, Q, al, hw2, y0, y1, c) => m.quad(Q(al - hw2, 0.09, y0), Q(al + hw2, 0.09, y0), Q(al + hw2, 0.09, y1), Q(al - hw2, 0.09, y1), c);
function buildBuildings(W) {
  const F = T.facade;
  const tx = {
    buff: F({ wall: 'stucco', base: '#d8c59a', trim: '#f3eee0', win: [0.26, 0.5], shutters: '#2c4536', panes: [2, 4] }, 1),
    brick: F({ wall: 'brick', base: '#8e4a38', trim: '#e9e2d0', win: [0.3, 0.5], panes: [2, 3], band: '#e2dccb' }, 2),
    brickOld: F({ wall: 'brick', base: '#8a4636', trim: '#f4f0e6', win: [0.26, 0.52], panes: [3, 4], lintel: 14 }, 3),
    tan: F({ wall: 'brick', base: '#b89a78', trim: '#e6e0d2', win: [0.44, 0.46], panes: [2, 1] }, 4),
    concrete: F({ wall: 'concrete', base: '#cfcabd', trim: '#aaa69b', win: [0.62, 0.42], panes: [3, 1], glass: '#2c3a45', sillY: 0.28 }, 5),
    siding: F({ wall: 'siding', base: '#f2efe6', trim: '#ffffff', win: [0.24, 0.46], panes: [2, 2], shutters: '#3a3f44', sillY: 0.26 }, 6),
    stucco: F({ wall: 'stucco', base: '#e3ddd0', trim: '#f4f1ea', win: [0.3, 0.42], panes: [2, 2], sillY: 0.26 }, 7),
    curtain: T.curtain(), store: T.storefront(), deck: T.deck(), door: T.door(), gdoor: T.glassDoor(), plain: T.flat('#dedad0', 'stucco'), shingle: T.roofShingle(), gravel: T.gravelRoof(),
  };
  const mb = {}; for (const k in tx) mb[k] = new MB();
  const baseCol = { buff: '#d8c59a', brick: '#8e4a38', brickOld: '#8a4636', tan: '#b89a78', concrete: '#cfcabd', siding: '#f2efe6', stucco: '#e3ddd0', curtain: '#c9c5bb', store: '#d9d2c4', deck: '#bdb8ac', plain: '#dedad0' };
  const HOUSE_TINT = ['#ffffff', '#f4ecd8', '#e6e2d6', '#d5dde0', '#dfe6d2', '#f0dcc2', '#cfd6dc', '#e9d9d0', '#c9d3c0', '#e2c9a8'];
  const SHOP_TINT = ['#ffffff', '#f1e3c8', '#d9c4a8', '#c9d4d8', '#e8cdb8', '#b8c4b0', '#e6dccb', '#c7a58c'];
  const plainTint = k => { const c = col(baseCol[k]); return c.multiply(col('#ffffff')); };
  const style = (b, rnd) => {
    const A = Math.abs(b.A), s = { wall: 'brick', bay: 3.6, roof: 'flat', pitch: 0.42, tint: col('#fff').multiplyScalar(0.94 + rnd() * 0.1), roofTint: col('#fff') };
    if (HS_BUFF.has(b.n)) Object.assign(s, { wall: 'buff', bay: 3.1, roof: 'hip', pitch: 0.36 });
    else if (HS_BRICK.has(b.n)) Object.assign(s, { wall: 'brickOld', bay: 3.3, roof: b.n === 'McKissick Museum' || b.n === 'South Caroliniana Library' ? 'flat' : 'hip', pitch: 0.36 });
    else if (HOUSE.has(b.t)) Object.assign(s, { wall: rnd() < 0.3 ? 'brick' : 'siding', bay: 3.2, roof: 'hip', pitch: 0.55, house: true, tint: col(HOUSE_TINT[rnd() * HOUSE_TINT.length | 0]), roofTint: col(['#c9cacc', '#b3a79c', '#9fa2a6', '#bfb0a2'][rnd() * 4 | 0]) });
    else if (b.t === 'shed' || b.t === 'garage' || b.t === 'garages' || b.t === 'service' || b.t === 'roof') Object.assign(s, { wall: 'plain', bay: 4, roof: A < 120 ? 'hip' : 'flat', pitch: 0.4, tint: col(HOUSE_TINT[rnd() * HOUSE_TINT.length | 0]) });
    else if (b.t === 'parking') Object.assign(s, { wall: 'deck', bay: 7 });
    else if (b.t === 'retail' || b.t === 'commercial' || b.t === 'restaurant' || b.t === 'supermarket') Object.assign(s, { wall: rnd() < 0.45 ? 'brick' : 'stucco', bay: 3.6, shop: true, tint: col(SHOP_TINT[rnd() * SHOP_TINT.length | 0]) });
    else if (b.lv >= 8) Object.assign(s, { wall: rnd() < 0.5 ? 'concrete' : 'curtain', bay: 4 });
    else if (b.t === 'apartments' || b.t === 'hotel' || b.t === 'office') Object.assign(s, { wall: ['tan', 'brick', 'concrete', 'stucco'][rnd() * 4 | 0], bay: 3.8 });
    else if (b.t === 'church' || b.t === 'chapel' || b.t === 'cathedral') Object.assign(s, { wall: 'brickOld', bay: 4.2, roof: 'hip', pitch: 0.8 });
    else if (b.t === 'university' || b.t === 'dormitory' || b.t === 'college' || b.t === 'school') { const m = rnd(); Object.assign(s, { wall: m < 0.62 ? 'brick' : m < 0.82 ? 'tan' : 'concrete', bay: 3.7, roof: (b.rs === 'hipped' || b.rs === 'gabled') ? 'hip' : 'flat', pitch: 0.4 }); }
    else Object.assign(s, { wall: A < 160 ? 'siding' : ['brick', 'tan', 'stucco'][rnd() * 3 | 0], roof: A < 160 ? 'hip' : 'flat', pitch: 0.5, house: A < 160 });
    return s;
  };
  // where the streets and walks are, so each building can face one
  const RG = new Map(), rk = (x, z) => Math.floor(x / 40) * 4096 + Math.floor(z / 40);
  for (const r of W.data.roads) { const drv = DRIVE.has(r.c) && r.c !== 'service'; for (let i = 0; i < r.r.length - 1; i++) { const a = r.r[i], c = r.r[i + 1], n = Math.max(1, Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1]) / 6)); for (let j = 0; j <= n; j++) { const x = a[0] + (c[0] - a[0]) * j / n, z = a[1] + (c[1] - a[1]) * j / n, k = rk(x, z); let l = RG.get(k); if (!l) RG.set(k, l = []); l.push(x, z, drv ? 1 : 0); } } }
  const nearRoad = (x, z, drvOnly) => { let best = 1e9; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = RG.get(rk(x + i * 40, z + j * 40)); if (l) for (let q = 0; q < l.length; q += 3) { if (drvOnly && !l[q + 2]) continue; const d = Math.hypot(l[q] - x, l[q + 1] - z); if (d < best) best = d; } } return best; };
  const TRIM = { buff: '#f3eee0', brickOld: '#f1ece0', brick: '#e2dccb', tan: '#e6e0d2', concrete: '#bdb8ac', stucco: '#f1ede4', curtain: '#b9b6ad', siding: '#ffffff' }, DOORC = ['#7a1f1f', '#1f2a24', '#22364f', '#f2f0ea', '#3a2a1e', '#2f4a3a', '#c9a227'];
  const OLD = new Set(['buff', 'brickOld']), MODERN = new Set(['concrete', 'curtain', 'tan']);
  for (const b of W.data.buildings) {
    const r = b.r; let A = 0; for (let i = 0; i < r.length; i++) { const p = r[i], n = r[(i + 1) % r.length]; A += p[0] * n[1] - n[0] * p[1]; } b.A = A / 2;
    if (W.special[b.id]) { W.special[W.special[b.id]] = b; continue; }
    const rnd = rng(b.id % 2147483647), s = style(b, rnd), box = obb(r);
    const hip = s.roof === 'hip' && (box.fit > 0.7 || s.house) && box.hw < 16;
    const yb = b.y, wallH = s.house ? b.lv * 3.1 + 0.5 : hip ? Math.max(3, b.h - box.hw * s.pitch * 0.6) : b.h, top = yb + wallH;
    const lv = Math.max(1, s.house ? b.lv : Math.round((wallH - (hip ? 0.3 : 0.9)) / 3.7)), vTop = wallH / ((wallH - (hip ? 0.2 : 0.8)) / lv);
    const pt = col(baseCol[s.wall]).multiply(s.tint);
    for (let i = 0; i < r.length; i++) {
      const a = r[i], c = r[(i + 1) % r.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 0.05) continue;
      mb.plain.wall(c, a, b.ylo - 1.5, yb, col('#8f8b82'), 0, L / 4, 0, 1);
      if (L < 2.3 || s.wall === 'plain') { mb.plain.wall(c, a, yb, top, pt, 0, L / 4, 0, wallH / 4); continue; }
      if (s.shop) {
        const gh = lv === 1 ? Math.min(wallH, 4.4) : 4.2, nb = Math.max(1, Math.round(L / 5.5));
        mb.store.wall(c, a, yb, yb + gh, s.tint, 0, nb, 0, 1);
        if (wallH > gh + 0.1) { if (lv > 1) mb[s.wall].wall(c, a, yb + gh, top, s.tint, 0, Math.max(1, Math.round(L / s.bay)), 0, (lv - 1) * (wallH - gh) / (wallH - gh - 0.7)); else mb.plain.wall(c, a, yb + gh, top, pt, 0, L / 4, 0, 0.3); }
      } else mb[s.wall].wall(c, a, yb, top, s.tint, 0, Math.max(1, Math.round(L / s.bay)), 0, vTop);
    }
    if (hip) {
      const e = 0.55, hl = box.hl + e, hw = box.hw + e, rise = hw * s.pitch * (s.house ? 1 : 1.1); let rl = Math.max(0, hl - hw); const yr = top + rise, ye = top - 0.05;
      const P = (u, v, y) => [box.cx + box.ux * u + box.vx * v, y, box.cz + box.uz * u + box.vz * v];
      const gable = s.house && rl > 0.6 && rnd() < 0.5, rl0 = rl; if (gable) rl = hl;
      const c0 = P(-hl, -hw, ye), c1 = P(hl, -hw, ye), c2 = P(hl, hw, ye), c3 = P(-hl, hw, ye), r0 = P(-rl, 0, yr), r1 = P(rl, 0, yr), sl = Math.hypot(hw, rise) / 3;
      mb.shingle.quad(c0, c1, r1, r0, s.roofTint, [0, 0, 2 * hl / 3, 0, (hl + rl) / 3, sl, (hl - rl) / 3, sl]); mb.shingle.quad(c2, c3, r0, r1, s.roofTint, [0, 0, 2 * hl / 3, 0, (hl + rl) / 3, sl, (hl - rl) / 3, sl]);
      if (gable) { const g1 = P(box.hl, -box.hw, ye), g2 = P(box.hl, box.hw, ye), g3 = P(-box.hl, box.hw, ye), g4 = P(-box.hl, -box.hw, ye), a1 = P(box.hl, 0, yr - 0.15), a2 = P(-box.hl, 0, yr - 0.15); mb.plain.tri(g1, g2, a1, pt); mb.plain.tri(g3, g4, a2, pt); }
      else { mb.shingle.tri(c1, c2, r1, s.roofTint, [0, 0, 2 * hw / 3, 0, hw / 3, sl]); mb.shingle.tri(c3, c0, r0, s.roofTint, [0, 0, 2 * hw / 3, 0, hw / 3, sl]); }
      mb.plain.quad(c0, c3, c2, c1, col('#cfcabd'));   // soffit
      if (s.house && rnd() < 0.7) mb.brick.box(box.cx + box.ux * (rnd() - .5) * rl0, box.cz + box.uz * (rnd() - .5) * rl0, top, yr + 0.7, 0.4, 0.3, col('#fff'), box.ux, box.uz, 3.5);
    } else {
      mb.gravel.poly(r, top - 0.45, col('#fff'), 6);
      if (Math.abs(b.A) > 500) { const rr = rng(b.id + 5); mb.plain.box(box.cx + box.ux * (rr() - .5) * box.hl, box.cz + box.uz * (rr() - .5) * box.hl, top - 0.45, top + 2.4, Math.min(5, box.hl * 0.3), Math.min(3.5, box.hw * 0.4), col('#aaa69c'), box.ux, box.uz, 4); }
    }
    // ---- depth and entrances: base course, cornice, a door that faces the street, porches on houses ----
    if (s.wall !== 'plain' && s.wall !== 'deck') {
      const E = []; let sign = 0;
      for (let i = 0; i < r.length; i++) { const a = r[i], c = r[(i + 1) % r.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 0.05) continue; const tx_ = (c[0] - a[0]) / L, tz_ = (c[1] - a[1]) / L; if (!sign && L > 2) sign = pip((a[0] + c[0]) / 2 + tz_ * 0.3, (a[1] + c[1]) / 2 - tx_ * 0.3, r) ? -1 : 1; E.push({ a, c, L, tx: tx_, tz: tz_ }); }
      const trim = col(TRIM[s.wall] || '#d9d4c6'), O = (p, e, k, t = 0) => [p[0] + e.nx * k + e.tx * t, p[1] + e.nz * k + e.tz * t]; let front = null;
      for (const e of E) {
        e.nx = e.tz * sign; e.nz = -e.tx * sign;
        if (!s.house && e.L >= 2.3) {
          mb.plain.wall(O(e.a, e, 0.07), O(e.c, e, 0.07), yb - 0.3, yb + 0.7, col(s.wall === 'buff' ? '#c9bda0' : '#b9b3a6'), 0, e.L / 4, 0, 0.2);
          if (!hip) { const A1 = O(e.a, e, 0.3, -0.3), C1 = O(e.c, e, 0.3, 0.3), y0 = top - 0.5, y1 = top + 0.06; mb.plain.wall(A1, C1, y0, y1, trim, 0, e.L / 4, 0, 0.14); mb.plain.quad([e.a[0], y0, e.a[1]], [e.c[0], y0, e.c[1]], [C1[0], y0, C1[1]], [A1[0], y0, A1[1]], trim); mb.plain.quad([e.a[0], y1, e.a[1]], [e.c[0], y1, e.c[1]], [C1[0], y1, C1[1]], [A1[0], y1, A1[1]], trim); }
          else { const A1 = O(e.a, e, 0.12), C1 = O(e.c, e, 0.12); mb.plain.wall(A1, C1, top - 0.38, top - 0.05, trim, 0, e.L / 4, 0, 0.1); }
        }
        if (e.L >= (s.house ? 4.5 : 4) && !s.shop) { const mx = (e.a[0] + e.c[0]) / 2 + e.nx * 5, mz = (e.a[1] + e.c[1]) / 2 + e.nz * 5, d = nearRoad(mx, mz, s.house); if (d < 45) { const sc2 = d - 0.2 * Math.min(e.L, 15); if (!front || sc2 < front.sc) front = { e, sc: sc2 }; } }
      }
      if (front) {
        const e = front.e, nb = Math.max(1, Math.round(e.L / s.bay)), t = (Math.floor(nb / 2) + 0.5) / nb, D = [e.a[0] + (e.c[0] - e.a[0]) * t, e.a[1] + (e.c[1] - e.a[1]) * t];
        const Q = (al, out, y) => [D[0] + e.tx * al + e.nx * out, y, D[1] + e.tz * al + e.nz * out], panel = (m, hw2, y0, y1, out, c, uv) => m.quad(Q(-hw2, out, y0), Q(hw2, out, y0), Q(hw2, out, y1), Q(-hw2, out, y1), c, uv);
        if (s.house) {
          panel(mb.plain, 0.68, yb, yb + 2.32, 0.04, col('#ffffff')); panel(mb.door, 0.48, yb + 0.02, yb + 2.16, 0.07, col(DOORC[rnd() * DOORC.length | 0]));
          if (rnd() < 0.8) {
            const M = [(e.a[0] + e.c[0]) / 2, (e.a[1] + e.c[1]) / 2], pw = Math.min(e.L * 0.85, 7.5) / 2, pd = 2.1, R2 = (al, out, y) => [M[0] + e.tx * al + e.nx * out, y, M[1] + e.tz * al + e.nz * out], white = col('#f4f2ec');
            mb.plain.box(M[0] + e.nx * pd / 2, M[1] + e.nz * pd / 2, b.ylo - 1, yb + 0.04, pw, pd / 2, col('#b3ac9e'), e.tx, e.tz, 3);
            for (const al of pw > 2.4 ? [-0.95, -0.32, 0.32, 0.95] : [-0.95, 0.95]) { const q = R2(al * pw, pd - 0.14, 0); mb.plain.box(q[0], q[2], yb, yb + 2.58, 0.075, 0.075, white, e.tx, e.tz, 3, false); }
            const yw = Math.min(yb + 3.0, top - 0.1), w2 = pw + 0.25; mb.shingle.quad(R2(-w2, 0.02, yw), R2(w2, 0.02, yw), R2(w2, pd + 0.3, yw - 0.42), R2(-w2, pd + 0.3, yw - 0.42), s.roofTint, [0, 0, w2 * 2 / 3, 0, w2 * 2 / 3, 0.8, 0, 0.8]);
            mb.plain.quad(R2(-w2, pd + 0.3, yw - 0.62), R2(w2, pd + 0.3, yw - 0.62), R2(w2, pd + 0.3, yw - 0.42), R2(-w2, pd + 0.3, yw - 0.42), white); mb.plain.quad(R2(-w2, 0.02, yw - 0.2), R2(w2, 0.02, yw - 0.2), R2(w2, pd + 0.3, yw - 0.6), R2(-w2, pd + 0.3, yw - 0.6), white);
            const st = Q(0, pd + 0.45, 0); mb.plain.box(st[0], st[2], b.ylo - 1, yb - 0.14, 0.75, 0.45, col('#a9a396'), e.tx, e.tz, 3);
          }
        } else {
          const big = Math.abs(b.A) > 600, dw = big ? 1.0 : 0.56, dh = big ? 2.7 : 2.3, sw = Math.min(e.L * 0.45, Math.max(dw + 0.55, s.bay * 0.44)), sh = Math.min(wallH - 0.25, big ? 3.9 : 3.1), modern = MODERN.has(s.wall);
          panel(mb.plain, sw, yb, yb + sh, 0.05, trim, [0, 0, sw / 2, 0, sw / 2, sh / 4, 0, sh / 4]);
          if (modern) panel(mb.gdoor, dw, yb + 0.02, yb + dh, 0.09, col('#ffffff')); else for (const sd of big ? [-0.5, 0.5] : [0]) m_door(mb.door, Q, sd * dw, big ? dw / 2 - 0.02 : dw, yb + 0.02, yb + dh, col(OLD.has(s.wall) ? '#2c4536' : DOORC[rnd() * 3 | 0]));
          if (OLD.has(s.wall)) { mb.plain.tri(Q(-sw - 0.15, 0.1, yb + sh), Q(sw + 0.15, 0.1, yb + sh), Q(0, 0.1, yb + sh + sw * 0.55), trim); const cp = Q(0, 0.2, 0); mb.plain.box(cp[0], cp[2], yb + sh - 0.12, yb + sh + 0.04, sw + 0.2, 0.2, trim, e.tx, e.tz, 3); }
          else { const cp = Q(0, 0.95, 0); mb.plain.box(cp[0], cp[2], yb + dh + 0.3, yb + dh + 0.48, sw + 0.25, 0.95, col(modern ? '#8f8f8c' : '#e2dccb'), e.tx, e.tz, 3); }
          const st = Q(0, 0.85, 0); mb.plain.box(st[0], st[2], b.ylo - 1, yb + 0.03, sw + 0.3, 0.85, col('#b9b5aa'), e.tx, e.tz, 3);
        }
      }
    }
    W.addSolid(r);
  }
  for (const k in mb) {
    if (mb[k].empty) continue;
    const roof = k === 'shingle' || k === 'gravel';
    const rm = tx[k].userData.rm, mat = new THREE.MeshStandardMaterial({ map: tx[k], vertexColors: true, roughness: rm ? 1 : roof ? 0.95 : 0.88, metalness: rm ? 1 : 0, roughnessMap: rm || null, metalnessMap: rm || null, envMapIntensity: rm ? 1.7 : 1, side: THREE.DoubleSide });
    W.mats[k] = mat; const mesh = new THREE.Mesh(mb[k].build(), mat); mesh.castShadow = mesh.receiveShadow = true; mesh.name = 'bld-' + k; W.scene.add(mesh);
  }
  W.tx = tx;
}

function buildWater(W) {
  const stone = new MB(), water = new MB(); W.waterY = {};
  for (const a of W.data.areas) {
    if (a.k !== 'water') continue;
    const r = a.r, hs = r.map(p => W.h(p[0], p[1])).sort((x, y) => x - y), y = hs[hs.length >> 1] + 0.42, c = centroid(r);
    const out = r.map(p => { const dx = p[0] - c[0], dz = p[1] - c[1], L = Math.hypot(dx, dz) || 1; return [p[0] + dx / L * 0.5, p[1] + dz / L * 0.5]; });
    for (let i = 0; i < r.length; i++) {
      const j = (i + 1) % r.length;
      stone.wall(out[j], out[i], hs[0] - 1, y + 0.1, col('#cfcabd'), 0, 1, 0, 1); stone.wall(r[i], r[j], y - 0.5, y + 0.1, col('#cfcabd'));
      stone.quad([out[i][0], y + 0.1, out[i][1]], [r[i][0], y + 0.1, r[i][1]], [r[j][0], y + 0.1, r[j][1]], [out[j][0], y + 0.1, out[j][1]], col('#dcd7ca'));
    }
    water.poly(r, y - 0.12, col('#fff')); W.addRingWalls(out); W.addWet(out); W.waterY[a.id] = y; if (a.n === 'Reflection Pool') W.poolY = y;
  }
  const sm = new THREE.Mesh(stone.build(), new THREE.MeshStandardMaterial({ map: T.flat('#d6d1c4', 'concrete', 31), vertexColors: true, roughness: 0.8, side: THREE.DoubleSide })); sm.castShadow = sm.receiveShadow = true; W.scene.add(sm);
  const rip = T.ripples(); rip.repeat.set(0.11, 0.11);
  W.mats.water = new THREE.MeshStandardMaterial({ color: '#1d4654', roughness: 0.05, metalness: 0.0, envMapIntensity: 2.4, normalMap: rip, normalScale: new THREE.Vector2(0.06, 0.06), side: THREE.DoubleSide });
  W.tick.push(dt => { rip.offset.x += dt * 0.008; rip.offset.y += dt * 0.005; });
  const wm = new THREE.Mesh(water.build(), W.mats.water); wm.receiveShadow = true; W.scene.add(wm);
}

// ---- trees: a branch skeleton plus leaf sprays on alpha-tested cards ----
function kit(seed, CC, green, yLo, ySpan, woodTint = [1, 1, 1]) {
  const rnd = rng(seed), V = (x, y, z) => new THREE.Vector3(x, y, z), wood = { p: [], n: [], u: [], c: [], i: [] }, leaf = { p: [], n: [], u: [], c: [], i: [] };
  const tube = (pts, r0, r1, sides) => {
    const base = wood.p.length / 3, m = pts.length; let len = 0;
    for (let k = 0; k < m; k++) {
      const t = pts[Math.min(m - 1, k + 1)].clone().sub(pts[Math.max(0, k - 1)]).normalize(), ref = Math.abs(t.y) > 0.92 ? V(1, 0, 0) : V(0, 1, 0);
      const u = new THREE.Vector3().crossVectors(t, ref).normalize(), v = new THREE.Vector3().crossVectors(t, u); if (k) len += pts[k].distanceTo(pts[k - 1]);
      const r = r0 + (r1 - r0) * Math.pow(k / (m - 1), 0.8);
      for (let j = 0; j <= sides; j++) { const a = j / sides * 6.2832, dx = u.x * Math.cos(a) + v.x * Math.sin(a), dy = u.y * Math.cos(a) + v.y * Math.sin(a), dz = u.z * Math.cos(a) + v.z * Math.sin(a), sh = 0.72 + 0.28 * Math.min(1, pts[k].y / 3) + (rnd() - 0.5) * 0.08;
        wood.p.push(pts[k].x + dx * r, pts[k].y + dy * r, pts[k].z + dz * r); wood.n.push(dx, dy, dz); wood.u.push(j / sides * Math.max(1, Math.round(r * 3)), len * 0.3); wood.c.push(sh * woodTint[0], sh * woodTint[1], sh * woodTint[2]); }
    }
    for (let k = 0; k < m - 1; k++) for (let j = 0; j < sides; j++) { const a = base + k * (sides + 1) + j, b = a + sides + 1; wood.i.push(a, b, a + 1, a + 1, b, b + 1); }
  };
  const quad = (P, n, tint, k, v0 = 0, v1 = 1) => { const base = leaf.p.length / 3, uv = [[0, v0], [1, v0], [1, v1], [0, v1]]; P.forEach((p, q) => { leaf.p.push(p.x, p.y, p.z); leaf.n.push(n.x, n.y, n.z); leaf.u.push(uv[q][0], uv[q][1]); leaf.c.push(tint.r * k, tint.g * k, tint.b * k); }); leaf.i.push(base, base + 1, base + 2, base, base + 2, base + 3); };
  const card = (p, size, tint = green, flat = false) => {
    const a = V(rnd() - 0.5, (rnd() - 0.5) * (flat ? 0.2 : 0.7), rnd() - 0.5).normalize(), b = new THREE.Vector3().crossVectors(a, flat ? V((rnd() - 0.5) * 0.4, 1, (rnd() - 0.5) * 0.4) : V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5)).normalize(), h = size / 2;
    const n = p.clone().sub(CC).normalize().multiplyScalar(0.75).add(V(0, 0.55, 0)).normalize(), k = (0.72 + rnd() * 0.42) * Math.min(1.08, Math.max(0.5, 0.5 + 0.55 * (p.y - yLo) / ySpan));
    quad([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sa, sb]) => V(p.x + (a.x * sa + b.x * sb) * h, p.y + (a.y * sa + b.y * sb) * h, p.z + (a.z * sa + b.z * sb) * h)), n, tint, k);
  };
  const cluster = (p, n, size, tint, flat) => { const j = size * 0.42; for (let i = 0; i < n; i++) card(V(p.x + (rnd() - 0.5) * j, p.y + (rnd() - 0.5) * j * 0.6, p.z + (rnd() - 0.5) * j), size * (0.8 + rnd() * 0.5), tint, flat); };
  const twigs = (P, az, n, len, size, sides = 3) => { for (let q = 0; q < n; q++) { const sa = az + (rnd() - 0.5) * 2.6, sl = len * (0.7 + rnd() * 0.7), d = V(Math.cos(sa), 0.35 + rnd() * 0.8, Math.sin(sa)).normalize(), end = P.clone().addScaledVector(d, sl), mid = P.clone().lerp(end, 0.5).add(V(0, sl * 0.08, 0)); tube([P, mid, end], 0.028 * len, 0.008 * len, sides); cluster(end, 3, size); cluster(mid, 2, size * 0.85); } };
  const mk = d => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(d.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(d.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(d.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(d.c, 3)); g.setIndex(d.i); return g; };
  return { rnd, V, tube, quad, card, cluster, twigs, build: () => ({ wood: mk(wood), leaf: mk(leaf) }) };
}
// Tall shade tree (willow oak / elm): clear trunk, ascending scaffold branches, oval crown.
function shadeGeo(seed) {
  const K = kit(seed, new THREE.Vector3(0, 10.5, 0), col('#5d8a38'), 5, 9), { rnd, V } = K, H = 13 + rnd() * 2.2;
  K.tube([V(0, -0.3, 0), V(0, 0.45, 0)], 0.64, 0.46, 8); K.tube([V(0, 0.3, 0), V(0.1, 3, 0), V(-0.06, 6, 0.06), V(0.1, 9.5, 0), V(0, H, 0)], 0.46, 0.07, 7);
  for (let i = 0; i < 6; i++) {
    const y0 = 4.6 + i * 1.25 + rnd() * 0.4, az = i * 2.4 + rnd() * 0.6, len = (5.6 - i * 0.42) * (0.85 + rnd() * 0.3), e = 0.5 + rnd() * 0.35, d = V(Math.cos(az) * Math.cos(e), Math.sin(e), Math.sin(az) * Math.cos(e));
    const P0 = V(0, y0, 0), P1 = P0.clone().addScaledVector(d, len * 0.5).add(V(0, 0.25, 0)), P2 = P0.clone().addScaledVector(d, len).add(V(0, (rnd() - 0.3) * 0.8, 0));
    K.tube([P0, P1, P2], 0.17 - 0.012 * i, 0.04, 5); K.twigs(P1, az, 1, 2.6, 2.8); K.twigs(P2, az, 2, 2.6, 2.8); K.cluster(P2, 3, 2.8);
  }
  K.cluster(V(0, H, 0), 4, 2.8);
  for (let i = 0; i < 26; i++) { const a = rnd() * 6.28, t = 0.15 + rnd() * 1.85, rr = 4.5 * Math.sin(t) * (0.8 + rnd() * 0.25); K.cluster(V(Math.cos(a) * rr, 10.3 + 4.5 * Math.cos(t), Math.sin(a) * rr), 2, 2.9); }
  return K.build();
}
// Loblolly pine: tall bare trunk, whorls of short limbs near the top, needle tufts.
function pineGeo(seed) {
  const K = kit(seed, new THREE.Vector3(0, 14, 0), col('#4b6e40'), 10, 8, [1.3, 0.95, 0.78]), { rnd, V } = K, H = 17 + rnd() * 3;
  K.tube([V(0, -0.3, 0), V(0.12, 5, 0), V(-0.1, 11, 0.1), V(0, H, 0)], 0.4, 0.06, 7);
  for (let l = 0; l < 6; l++) for (let b = 0; b < 3; b++) {
    const y = H * 0.55 + l * (H * 0.4 / 6) + rnd() * 0.5, az = l * 1.1 + b * 2.094 + rnd() * 0.5, len = 4.3 * (1 - l / 7.5) + 0.8, e = 0.12 + rnd() * 0.3, d = V(Math.cos(az) * Math.cos(e), Math.sin(e), Math.sin(az) * Math.cos(e));
    const P0 = V(0, y, 0), P1 = P0.clone().addScaledVector(d, len * 0.55), P2 = P0.clone().addScaledVector(d, len).add(V(0, 0.35, 0));
    K.tube([P0, P1, P2], 0.09, 0.03, 4); K.cluster(P2, 3, 2.5, undefined, true); K.cluster(P1.clone().add(V(0, 0.3, 0)), 2, 2.2, undefined, b % 2 === 0);
  }
  K.cluster(V(0, H + 0.2, 0), 3, 2.3);
  for (let i = 0; i < 2; i++) { const az = rnd() * 6.28, y = 7 + rnd() * 3; K.tube([V(0, y, 0), V(Math.cos(az) * 1.1, y + 0.2, Math.sin(az) * 1.1)], 0.05, 0.02, 4); }
  return K.build();
}
// Sabal palmetto: one trunk, a head of fan fronds, upper ones lifting and lower ones hanging.
function palmGeo(seed) {
  const K = kit(seed, new THREE.Vector3(0, 6, 0), col('#6f9442'), 5, 3, [1.2, 1.12, 1.0]), { rnd, V } = K, H = 6 + rnd() * 0.8, T0 = V(0, H, 0), up = V(0, 1, 0);
  K.tube([V(0, -0.3, 0), V(0.05, 2.5, 0), V(0, H - 0.6, 0)], 0.3, 0.24, 7); K.tube([V(0, H - 0.7, 0), V(0, H - 0.3, 0), V(0, H + 0.15, 0)], 0.25, 0.36, 7); K.tube([V(0, H + 0.1, 0), V(0, H + 0.5, 0)], 0.36, 0.08, 7);
  for (let i = 0; i < 24; i++) {
    const az = i * 2.4 + rnd() * 0.4, e = 1.1 - (i / 23) * 1.75 + (rnd() - 0.5) * 0.2, d = V(Math.cos(az) * Math.cos(e), Math.sin(e), Math.sin(az) * Math.cos(e)), wv = new THREE.Vector3().crossVectors(d, up).normalize().multiplyScalar(1.3);
    const P1 = T0.clone().addScaledVector(d, 1.55), P2 = P1.clone().add(d.clone().add(V(0, -0.5, 0)).normalize().multiplyScalar(1.5)), n = new THREE.Vector3().crossVectors(wv, d).normalize(); if (n.y < 0) n.negate(); n.add(V(0, 0.6, 0)).normalize();
    const dead = e < -0.45 && rnd() < 0.6, tint = dead ? col('#a8935a') : col('#6f9442'), k = dead ? 0.9 : 0.75 + rnd() * 0.35 + (e > 0.3 ? 0.1 : 0);
    K.quad([T0.clone().sub(wv), T0.clone().add(wv), P1.clone().add(wv), P1.clone().sub(wv)], n, tint, k, 0, 0.5); K.quad([P1.clone().sub(wv), P1.clone().add(wv), P2.clone().add(wv), P2.clone().sub(wv)], n, tint, k, 0.5, 1);
  }
  return K.build();
}
// Crepe myrtle: several slender smooth stems in a vase, a rounded head, optionally in bloom.
function crepeGeo(seed, bloom) {
  const K = kit(seed, new THREE.Vector3(0, 4, 0), col('#6a9440'), 2.2, 3.4, [1.4, 1.25, 1.08]), { rnd, V } = K, pink = bloom ? col(bloom) : null;
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + rnd() * 0.6, c = Math.cos(a), s = Math.sin(a), P = [V(c * 0.12, -0.2, s * 0.12), V(c * 0.42, 1.4, s * 0.42), V(c * 0.95, 2.8, s * 0.95), V(c * 1.45, 3.9, s * 1.45)]; K.tube(P, 0.09, 0.03, 5); K.twigs(P[2], a, 1, 1.3, 1.7); K.twigs(P[3], a, 2, 1.3, 1.7); }
  for (let i = 0; i < 16; i++) { const a = rnd() * 6.28, t = 0.2 + rnd() * 1.5, rr = 2.2 * Math.sin(t), y = 4.1 + 1.6 * Math.cos(t), p = V(Math.cos(a) * rr, y, Math.sin(a) * rr); K.cluster(p, 2, 1.8); if (bloom && y > 4.3) K.cluster(p.add(V(0, 0.35, 0)), 2, 1.1, pink); }
  return K.build();
}
// Live oak: flared trunk, heavy limbs that reach out and sag, twigs, and layered sprays of small leaves on cards.
function oakGeo(seed) {
  const rnd = rng(seed), V = (x, y, z) => new THREE.Vector3(x, y, z), wood = { p: [], n: [], u: [], c: [], i: [] }, leaf = { p: [], n: [], u: [], c: [], i: [] };
  const tube = (pts, r0, r1, sides) => {
    const base = wood.p.length / 3, m = pts.length; let len = 0;
    for (let k = 0; k < m; k++) {
      const t = pts[Math.min(m - 1, k + 1)].clone().sub(pts[Math.max(0, k - 1)]).normalize(), ref = Math.abs(t.y) > 0.92 ? V(1, 0, 0) : V(0, 1, 0);
      const u = new THREE.Vector3().crossVectors(t, ref).normalize(), v = new THREE.Vector3().crossVectors(t, u); if (k) len += pts[k].distanceTo(pts[k - 1]);
      const r = r0 + (r1 - r0) * Math.pow(k / (m - 1), 0.8);
      for (let j = 0; j <= sides; j++) { const a = j / sides * 6.2832, dx = u.x * Math.cos(a) + v.x * Math.sin(a), dy = u.y * Math.cos(a) + v.y * Math.sin(a), dz = u.z * Math.cos(a) + v.z * Math.sin(a), sh = 0.72 + 0.28 * Math.min(1, pts[k].y / 3) + (rnd() - 0.5) * 0.08;
        wood.p.push(pts[k].x + dx * r, pts[k].y + dy * r, pts[k].z + dz * r); wood.n.push(dx, dy, dz); wood.u.push(j / sides * Math.max(1, Math.round(r * 3)), len * 0.3); wood.c.push(sh, sh, sh); }
    }
    for (let k = 0; k < m - 1; k++) for (let j = 0; j < sides; j++) { const a = base + k * (sides + 1) + j, b = a + sides + 1; wood.i.push(a, b, a + 1, a + 1, b, b + 1); }
  };
  const CC = V(0, 5.2, 0), green = col('#4f6f2e');
  const card = (p, size) => {
    const a = V(rnd() - 0.5, (rnd() - 0.5) * 0.7, rnd() - 0.5).normalize(), b = new THREE.Vector3().crossVectors(a, V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5)).normalize(), h = size / 2, base = leaf.p.length / 3;
    const n = p.clone().sub(CC).normalize().multiplyScalar(0.75).add(V(0, 0.55, 0)).normalize();
    const k = (0.72 + rnd() * 0.42) * Math.min(1.08, Math.max(0.5, 0.5 + 0.55 * (p.y - 3.4) / 5)), wm = 0.94 + rnd() * 0.14;
    for (const [sa, sb, uu, vv] of [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]]) { leaf.p.push(p.x + (a.x * sa + b.x * sb) * h, p.y + (a.y * sa + b.y * sb) * h, p.z + (a.z * sa + b.z * sb) * h); leaf.n.push(n.x, n.y, n.z); leaf.u.push(uu, vv); leaf.c.push(green.r * k * wm, green.g * k, green.b * k * (2 - wm)); }
    leaf.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const cluster = (p, n, size) => { for (let i = 0; i < n; i++) card(V(p.x + (rnd() - 0.5) * 1.3, p.y + (rnd() - 0.5) * 0.8, p.z + (rnd() - 0.5) * 1.3), size * (0.8 + rnd() * 0.5)); };
  const twigs = (P, az, n) => { for (let q = 0; q < n; q++) { const sa = az + (rnd() - 0.5) * 2.6, sl = 2.0 + rnd() * 2.2, d = V(Math.cos(sa), 0.35 + rnd() * 0.8, Math.sin(sa)).normalize(), end = P.clone().addScaledVector(d, sl), mid = P.clone().lerp(end, 0.5).add(V(0, 0.25, 0)); tube([P, mid, end], 0.1, 0.025, 4); cluster(end, 3, 3.0); cluster(mid, 2, 2.5); } };
  tube([V(0, -0.4, 0), V(0, 0.25, 0), V(0, 0.9, 0)], 1.3, 0.8, 9); tube([V(0, 0.7, 0), V(0.05, 1.8, 0.04), V(0, 3.0, 0)], 0.82, 0.6, 9);
  const nL = 5 + (rnd() < 0.5 ? 1 : 0);
  for (let i = 0; i < nL; i++) {
    const az = i / nL * 6.2832 + rnd() * 0.6, len = 6.8 + rnd() * 2.8, dx = Math.cos(az), dz = Math.sin(az), px = -dz, pz = dx, w = () => (rnd() - 0.5) * 1.3, lift = rnd() * 1.3;
    const pt = (f, y) => { const o = w(); return V(dx * len * f + px * o, y, dz * len * f + pz * o); };
    const P = [V(dx * 0.2, 2.2 + rnd() * 0.6, dz * 0.2), pt(0.24, 3.5 + lift * 0.5), pt(0.5, 4.3 + lift), pt(0.76, 4.7 + lift), pt(1, 4.2 + lift - rnd() * 0.8)];
    tube(P, 0.38, 0.08, 6); for (let k = 1; k < 5; k++) twigs(P[k], az, k === 1 ? 1 : 2);
    cluster(P[4], 3, 3.2); cluster(P[3].clone().add(V(0, 1, 0)), 2, 3);
  }
  for (let i = 0; i < 2; i++) { const a = rnd() * 6.28, P = [V(0, 2.7, 0), V(Math.cos(a) * 0.7, 4.6, Math.sin(a) * 0.7), V(Math.cos(a) * 1.6, 6.4, Math.sin(a) * 1.6), V(Math.cos(a) * 2.1, 8.0, Math.sin(a) * 2.1)]; tube(P, 0.3, 0.06, 6); twigs(P[1], a, 2); twigs(P[2], a + 2, 3); twigs(P[3], a + 4, 2); cluster(P[3], 3, 3); }
  for (let i = 0; i < 36; i++) { const a = rnd() * 6.28, rr = Math.sqrt(rnd()) * 8.4; cluster(V(Math.cos(a) * rr, 6.5 + 2.7 * Math.sqrt(Math.max(0, 1 - (rr / 8.8) ** 2)) + rnd() * 0.5, Math.sin(a) * rr), 2, 3.3); }   // close the dome
  for (let i = 0; i < 18; i++) { const a = i / 18 * 6.28 + rnd() * 0.3, rr = 8.2 + rnd() * 1.6; cluster(V(Math.cos(a) * rr, 4.0 + rnd() * 1.6, Math.sin(a) * rr), 2, 3.0); }                                                // drooping skirt
  const mk = d => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(d.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(d.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(d.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(d.c, 3)); g.setIndex(d.i); return g; };
  return { wood: mk(wood), leaf: mk(leaf) };
}
function buildTrees(W) {
  const t = W.data.trees, rnd = rng(55), groups = new Map();
  const protos = [[301, 302, 303, 304].map(oakGeo), [311, 312].map(shadeGeo), [321, 322].map(pineGeo), [331].map(palmGeo), [crepeGeo(341, null), crepeGeo(342, '#ff5fa8')]];
  const barkMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: T.bark(), roughness: 1, metalness: 0 });
  const cardMat = (map, alphaTest) => new THREE.MeshStandardMaterial({ vertexColors: true, map, side: THREE.DoubleSide, roughness: 0.85, metalness: 0, alphaTest });
  const oakMat = cardMat(T.oakLeaves(), 0.42), leafMats = [oakMat, oakMat, cardMat(T.pineNeedles(), 0.3), cardMat(T.palmFan(), 0.4), oakMat];
  for (let i = 0; i < t.length; i += 4) {
    const x = t[i] / 10, z = t[i + 1] / 10, k = t[i + 2], s = t[i + 3] / 100, vr = (i / 4) % protos[k].length, key = k + ':' + vr + ':' + Math.floor(x / 450) + ':' + Math.floor(z / 450);
    if (k !== 0 && k !== 3 && W.q.treeSkip && rnd() < W.q.treeSkip) continue;
    let gq = groups.get(key); if (!gq) groups.set(key, gq = { k, vr, list: [] }); gq.list.push([x, z, s]);
    W.addCircle(x, z, (k === 0 ? 0.7 : k === 4 ? 0.2 : 0.38) * s, 6);
  }
  const m = new THREE.Matrix4(), qt = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color(); W.treeMeshes = [];
  for (const { k, vr, list } of groups.values()) {
    const ims = [[protos[k][vr].wood, barkMat], [protos[k][vr].leaf, leafMats[k]]].map(([g, mt]) => new THREE.InstancedMesh(g, mt, list.length));
    list.forEach(([x, z, s], i) => {
      qt.setFromAxisAngle(up, rnd() * 6.28); m.compose(new THREE.Vector3(x, W.h(x, z) - 0.15, z), qt, new THREE.Vector3(s * (0.9 + rnd() * 0.2), s * (0.88 + rnd() * 0.24), s * (0.9 + rnd() * 0.2)));
      const v = 0.9 + rnd() * 0.3; c.setRGB(v * (0.92 + rnd() * 0.2), v, v * (0.85 + rnd() * 0.2));
      ims.forEach((im, j) => { im.setMatrixAt(i, m); im.setColorAt(i, j === 0 ? c.clone().lerp(new THREE.Color(1, 1, 1), 0.6) : c); });
    });
    for (const im of ims) {
    im.computeBoundingSphere(); im.castShadow = true; im.receiveShadow = true; im.name = 'trees'; W.scene.add(im); W.treeMeshes.push(im); }
  }
}

// Grass tufts that follow the player: uneven blades standing on the lawn, coloured from the ground beneath them.
export function buildGrass(W) {
  const R = W.q.grassR; if (!R) return;
  const CELL = 0.4, MAX = Math.ceil(Math.PI * R * R / (CELL * CELL) * 0.86), rnd = rng(9), P = [], C = [], N = [], I = [];
  for (let b = 0; b < 12; b++) {
    const a = rnd() * 6.28, r0 = Math.sqrt(rnd()) * 0.27, bx = Math.cos(a) * r0, bz = Math.sin(a) * r0, h = 0.045 + rnd() * 0.075, w = 0.012 + rnd() * 0.012, a2 = rnd() * 6.28, lean = 0.015 + rnd() * 0.05, lx = Math.cos(a2) * lean, lz = Math.sin(a2) * lean, wx = -Math.sin(a2) * w, wz = Math.cos(a2) * w, base = P.length / 3;
    P.push(bx - wx, 0, bz - wz, bx + wx, 0, bz + wz, bx + lx * 0.35 - wx * 0.7, h * 0.55, bz + lz * 0.35 - wz * 0.7, bx + lx * 0.35 + wx * 0.7, h * 0.55, bz + lz * 0.35 + wz * 0.7, bx + lx, h, bz + lz);
    for (const k of [0.62, 0.62, 1.0, 1.0, 1.3]) { C.push(k, k, k); N.push(0, 1, 0); } I.push(base, base + 1, base + 3, base, base + 3, base + 2, base + 2, base + 3, base + 4);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.setIndex(I);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1, metalness: 0 }), uTime = { value: 0 };
  mat.onBeforeCompile = sh => { sh.uniforms.uTime = uTime; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\n float gw = sin(uTime * 1.6 + instanceMatrix[3].x * 0.5 + instanceMatrix[3].z * 0.37) + 0.5 * sin(uTime * 3.1 + instanceMatrix[3].x * 1.7); transformed.x += gw * 0.22 * position.y; transformed.z += gw * 0.12 * position.y;'); };
  const im = new THREE.InstancedMesh(geo, mat, MAX), M = im.instanceMatrix.array, col3 = new THREE.Color(); im.setColorAt(0, col3); const CA = im.instanceColor.array;
  im.count = 0; im.frustumCulled = false; im.receiveShadow = true; im.name = 'grass'; W.scene.add(im);
  const hash = (i, j) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const id = W.grassRGB; let lx = 1e9, lz = 1e9;
  W.tick.push((dt, time, pp) => {
    uTime.value = time; if (Math.hypot(pp.x - lx, pp.z - lz) < 2.5) return; lx = pp.x; lz = pp.z;
    const ci = Math.floor(pp.x / CELL), cj = Math.floor(pp.z / CELL), rc = Math.ceil(R / CELL); let n = 0;
    for (let i = -rc; i <= rc && n < MAX; i++) for (let j = -rc; j <= rc && n < MAX; j++) {
      const gi = ci + i, gj = cj + j, h1 = hash(gi, gj); if (h1 > 0.84) continue;
      const x = (gi + hash(gi + 91, gj)) * CELL, z = (gj + hash(gi, gj + 57)) * CELL, d = Math.hypot(x - pp.x, z - pp.z); if (d > R) continue;
      const q = W.grassAt(x, z); if (q < 0 || W.grassAt(x + 0.7, z) < 0 || W.grassAt(x - 0.7, z) < 0 || W.grassAt(x, z + 0.7) < 0 || W.grassAt(x, z - 0.7) < 0) continue;
      let pad = false; for (const p of W.pads || []) { const dx = x - p.cx, dz = z - p.cz; if (Math.abs(dx * p.ux + dz * p.uz) < p.hl + 0.5 && Math.abs(-dx * p.uz + dz * p.ux) < p.hw + 0.5) { pad = true; break; } } if (pad) continue;
      const h2 = hash(gi + 7, gj + 3), fade = 1 - Math.min(1, Math.max(0, (d - R * 0.6) / (R * 0.4))), sc = (0.6 + h1 * 1.0) * (h2 > 0.975 ? 2.2 : 1) * fade; if (sc < 0.08) continue;
      const a = h2 * 40, c = Math.cos(a), s = Math.sin(a), sy = sc * (0.7 + hash(gi + 3, gj + 11) * 0.9), o = n * 16;
      M[o] = sc * c; M[o + 1] = 0; M[o + 2] = -sc * s; M[o + 3] = 0; M[o + 4] = 0; M[o + 5] = sy; M[o + 6] = 0; M[o + 7] = 0; M[o + 8] = sc * s; M[o + 9] = 0; M[o + 10] = sc * c; M[o + 11] = 0; M[o + 12] = x; M[o + 13] = W.h(x, z) - 0.01; M[o + 14] = z; M[o + 15] = 1;
      const k = 0.95 + h2 * 0.32; col3.setRGB(id[q] / 255, id[q + 1] / 255, id[q + 2] / 255, THREE.SRGBColorSpace); CA[n * 3] = col3.r * k * (0.95 + h1 * 0.25); CA[n * 3 + 1] = col3.g * k; CA[n * 3 + 2] = col3.b * k * 0.9; n++;
    }
    im.count = n; im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true;
  });
}
