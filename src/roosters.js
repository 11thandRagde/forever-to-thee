// Gamecocks wandering the campus. Find them all.
import * as THREE from 'three';
import { SB, col, rng, centroid } from './util.js';

function geos() {
  const black = col('#141c18'), sheen = col('#16382c'), red = col('#c21a1a'), gold = col('#d98a2b'), rust = col('#a8451a'), wing = col('#5a2a14'), yel = col('#d9b23a');
  const body = new SB().ell(0, 0.12, 0, 0.13, 0.13, 0.2, black).ell(0, 0.1, -0.12, 0.11, 0.125, 0.12, black).ell(0, 0.2, 0.05, 0.11, 0.07, 0.15, rust)
    .ell(0.12, 0.13, 0.02, 0.035, 0.09, 0.15, wing).ell(-0.12, 0.13, 0.02, 0.035, 0.09, 0.15, wing);
  for (let i = 0; i < 7; i++) {            // sickle tail feathers
    const x = (i - 3) * 0.028, lift = 0.5 + (3 - Math.abs(i - 3)) * 0.06, w = 0.035, c = i % 2 ? sheen : black;
    const pts = [[x, 0.2, 0.16], [x * 1.6, lift * 0.75, 0.27], [x * 2, lift, 0.4], [x * 2.2, lift * 0.78, 0.53], [x * 2.3, lift * 0.45, 0.6]];
    for (let k = 0; k < pts.length - 1; k++) { const a = pts[k], b = pts[k + 1], wa = w * (1 - k * 0.12), wb = w * (1 - (k + 1) * 0.12); body.quad([a[0] - wa, a[1], a[2]], [a[0] + wa, a[1], a[2]], [b[0] + wb, b[1], b[2]], [b[0] - wb, b[1], b[2]], c, [0, 0.5, 0.86]); }
  }
  const head = new SB().limb([0, 0, 0], [0, 0.2, -0.06], 0.075, 0.05, gold).ell(0, 0.03, 0.01, 0.095, 0.085, 0.095, gold).ell(0, 0.25, -0.08, 0.052, 0.052, 0.06, rust)
    .limb([0, 0.25, -0.12], [0, 0.232, -0.2], 0.022, 0.003, yel, 5).ell(0.016, 0.2, -0.125, 0.012, 0.032, 0.016, red).ell(-0.016, 0.2, -0.125, 0.012, 0.032, 0.016, red);
  for (let i = 0; i < 4; i++) head.ell(0, 0.315 - Math.abs(i - 1.3) * 0.012, -0.125 + i * 0.03, 0.011, 0.034, 0.022, red);
  const leg = new SB().ell(0, 0.0, 0, 0.045, 0.075, 0.055, black).limb([0, -0.03, 0], [0, -0.21, 0.01], 0.014, 0.012, yel, 5);
  for (const [x, z] of [[0, -0.07], [0.045, -0.05], [-0.045, -0.05], [0, 0.04]]) leg.limb([0, -0.21, 0.01], [x, -0.228, z], 0.011, 0.005, yel, 4);
  return { body: body.build(), head: head.build(), leg: leg.build() };
}

export function makeRoosters(scene, W, onFound) {
  const G = geos(), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }), rnd = rng(1801), list = [];
  const hsC = [-9, 2], pool = centroid(W.poi.pool), sc = W.data.stadiumCentre, salty = W.poi.saltyNode[0];
  const place = n => { const p = W.data.places.find(q => q.n === n); return p ? [p.x, p.z] : null; };
  const spots = [];
  const add = (c, n, r, name) => { if (!c) return; for (let i = 0; i < n; i++) spots.push({ c, r, name: i === 0 ? name : null }); };
  add(hsC, 6, 60); add(pool, 4, 30); add(place('Russell House University Union'), 2, 45); add(sc, 3, 40, 'Sir Big Spur'); add([sc[0], sc[1] - 190], 3, 25);
  add(salty, 3, 16); add(place('The Fountain at Five Points'), 2, 20); add(place('Maxcy Gregg Park'), 2, 40); add(place('Longstreet Theatre'), 1, 30); add(place('Darla Moore Building'), 1, 45);
  add(place('Capstone House'), 1, 35); add(place('South Caroliniana Garden'), 1, 12); add(place('McKissick Museum'), 1, 28);
  for (const s of spots) {
    let x, z, tries = 0; do { const a = rnd() * 6.28, d = Math.sqrt(rnd()) * s.r; x = s.c[0] + Math.cos(a) * d; z = s.c[1] + Math.sin(a) * d; } while ((W.inside(x, z) || W.wet(x, z)) && ++tries < 40);
    const g = new THREE.Group(), body = new THREE.Mesh(G.body, mat), head = new THREE.Mesh(G.head, mat), l1 = new THREE.Mesh(G.leg, mat), l2 = new THREE.Mesh(G.leg, mat);
    const big = s.name ? 1.7 : 1.15 + rnd() * 0.25; g.scale.setScalar(big); body.position.y = 0.235; head.position.set(0, 0.2, -0.14); body.add(head); l1.position.set(0.055, 0.235, 0.02); l2.position.set(-0.055, 0.235, 0.02);
    g.add(body, l1, l2); for (const m of [body, head, l1, l2]) m.castShadow = true; scene.add(g);
    list.push({ g, body, head, l1, l2, x, z, hx: s.c[0], hz: s.c[1], hr: s.r, dir: rnd() * 6.28, state: 'idle', t: rnd() * 3, phase: rnd() * 6, found: false, name: s.name, speed: 0 });
  }
  let found = 0; const R = { list, total: list.length, get found() { return found; } };
  R.update = (dt, pp, time) => {
    for (const r of list) {
      const dx = r.x - pp.x, dz = r.z - pp.z, d = Math.hypot(dx, dz); r.g.visible = d < 170; if (!r.g.visible) continue;
      if (!r.found && d < 6) { r.found = true; found++; onFound(found, list.length, r); }
      r.t -= dt;
      if (d < 2.6 && r.state !== 'flee') { r.state = 'flee'; r.t = 1.6 + Math.random(); r.dir = Math.atan2(dx, dz) + (Math.random() - 0.5); }
      else if (r.t <= 0) {
        const far = Math.hypot(r.x - r.hx, r.z - r.hz) > r.hr, n = Math.random();
        if (far) { r.state = 'walk'; r.dir = Math.atan2(r.hx - r.x, r.hz - r.z); r.t = 3; }
        else if (n < 0.4) { r.state = 'walk'; r.dir += (Math.random() - 0.5) * 2.4; r.t = 1.5 + Math.random() * 3; }
        else if (n < 0.75) { r.state = 'peck'; r.t = 1.2 + Math.random() * 2; } else { r.state = 'idle'; r.t = 1 + Math.random() * 2.5; }
      }
      const want = r.state === 'flee' ? 4.6 : r.state === 'walk' ? 0.75 : 0; r.speed += (want - r.speed) * Math.min(1, dt * 6);
      if (r.speed > 0.02) {
        const nx = r.x + Math.sin(r.dir) * r.speed * dt, nz = r.z + Math.cos(r.dir) * r.speed * dt;
        if (W.inside(nx, nz) || W.wet(nx, nz)) { r.dir += 2.4; } else { r.x = nx; r.z = nz; } r.phase += r.speed * dt * 9;
      }
      r.g.position.set(r.x, W.h(r.x, r.z), r.z);
      let dr = (r.dir + Math.PI) - r.g.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); r.g.rotation.y += dr * Math.min(1, dt * 8);
      const s = Math.sin(r.phase), mv = Math.min(1, r.speed / 0.7);
      r.l1.rotation.x = s * 0.6 * mv; r.l2.rotation.x = -s * 0.6 * mv; r.body.position.y = 0.235 + Math.abs(Math.cos(r.phase)) * 0.012 * mv;
      const peck = r.state === 'peck' ? Math.max(0, Math.sin(time * 7 + r.phase)) : 0;
      r.head.rotation.x += ((-peck * 1.5 - (r.state === 'flee' ? 0.5 : 0)) - r.head.rotation.x) * Math.min(1, dt * 14); r.head.position.z = -0.14 + Math.sin(r.phase * 2) * 0.018 * mv;
      r.body.rotation.x = r.state === 'peck' ? -peck * 0.35 : 0; r.body.rotation.z = r.state === 'flee' ? Math.sin(time * 30) * 0.12 : 0;
    }
  };
  return R;
}
