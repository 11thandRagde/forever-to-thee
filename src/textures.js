// Procedural canvas textures. No photos: every surface is drawn here.
import * as THREE from 'three';
import { rng } from './util.js';

export function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function grit(g, w, h, amt, rnd) {
  const d = g.getImageData(0, 0, w, h), a = d.data;
  for (let i = 0; i < a.length; i += 4) { const n = (rnd() - 0.5) * amt; a[i] += n; a[i + 1] += n; a[i + 2] += n; }
  g.putImageData(d, 0, 0);
}
export function tex(c, repeat = true) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
function shade(hex, k) { const c = new THREE.Color(hex); c.multiplyScalar(k); return '#' + c.getHexString(); }
function jitter(hex, rnd, amt) { const c = new THREE.Color(hex); const k = 1 + (rnd() - 0.5) * amt; c.r *= k * (1 + (rnd() - .5) * amt * .4); c.g *= k; c.b *= k; return '#' + c.getHexString(); }

function drawBrick(g, w, h, base, mortar, rnd, bw = 16, bh = 8) {
  g.fillStyle = mortar; g.fillRect(0, 0, w, h);
  for (let y = 0, row = 0; y < h; y += bh, row++) for (let x = -bw; x < w + bw; x += bw) {
    g.fillStyle = jitter(base, rnd, 0.28); g.fillRect(x + (row % 2 ? bw / 2 : 0) + 0.5, y + 0.5, bw - 1.2, bh - 1.2);
  }
}
function drawWall(g, w, h, kind, base, rnd) {
  if (kind === 'brick') drawBrick(g, w, h, base, shade(base, 1.35), rnd);
  else if (kind === 'siding') { g.fillStyle = base; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 10) { g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(0, y, w, 1.5); g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(0, y + 1.5, w, 1); } }
  else if (kind === 'concrete') { g.fillStyle = base; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,0.10)'; g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, h); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(0,0,0,${rnd() * 0.035})`; g.fillRect(rnd() * w, 0, 2 + rnd() * 6, h); } }
  else { g.fillStyle = base; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '0,0,0' : '255,255,255'},${rnd() * 0.05})`; g.fillRect(rnd() * w, rnd() * h, 6 + rnd() * 30, 4 + rnd() * 16); } }
}
let GLASS = [];
function pbr(c, S) {           // G = roughness, B = metalness: walls matte, glass glossy and mirror-like
  const [rc, rg] = cv(S, S); rg.fillStyle = 'rgb(0,232,0)'; rg.fillRect(0, 0, S, S); rg.fillStyle = 'rgb(0,26,150)'; for (const q of GLASS) rg.fillRect(q[0], q[1], q[2], q[3]); GLASS = [];
  const t = tex(c), r = tex(rc); r.colorSpace = THREE.NoColorSpace; t.userData.rm = r; return t;
}
function drawGlass(g, x, y, w, h, rnd, tone = '#27333d') {
  GLASS.push([x, y, w, h]);
  const gr = g.createLinearGradient(x, y, x + w * 0.6, y + h); gr.addColorStop(0, shade(tone, 1.9)); gr.addColorStop(0.45, tone); gr.addColorStop(1, shade(tone, 0.7));
  g.fillStyle = gr; g.fillRect(x, y, w, h);
  g.fillStyle = 'rgba(190,215,235,0.16)'; g.beginPath(); g.moveTo(x, y + h * 0.5); g.lineTo(x + w, y + h * 0.15); g.lineTo(x + w, y); g.lineTo(x, y); g.fill();
}
/* One bay x one floor, 256x256. o: {wall, base, trim, win:[w,h] as fractions, shutters, panes:[nx,ny], arch, band} */
export function facade(o, seed = 1) {
  const S = 256, [c, g] = cv(S, S), rnd = rng(seed); GLASS = [];
  drawWall(g, S, S, o.wall, o.base, rnd);
  if (o.win) {
    const ww = S * o.win[0], wh = S * o.win[1], x = (S - ww) / 2, y = S * (o.sillY ?? 0.2) + (S * 0.62 - wh) / 2 * 0;
    const top = S - S * (o.sillY ?? 0.22) - wh;      // canvas y of window top (sill sits sillY up from the floor)
    if (o.shutters) { g.fillStyle = o.shutters; const sw = ww * 0.42; g.fillRect(x - sw - 3, top, sw, wh); g.fillRect(x + ww + 3, top, sw, wh); g.fillStyle = 'rgba(0,0,0,0.22)'; for (let yy = top + 3; yy < top + wh; yy += 5) { g.fillRect(x - sw - 3, yy, sw, 1.5); g.fillRect(x + ww + 3, yy, sw, 1.5); } }
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x - 4, top - 4, ww + 10, wh + 10);   // reveal shadow
    g.fillStyle = o.trim; g.fillRect(x - 5, top - (o.lintel ?? 9), ww + 10, wh + (o.lintel ?? 9) + 7);
    drawGlass(g, x, top, ww, wh, rnd, o.glass);
    g.fillStyle = o.trim; const [nx, ny] = o.panes ?? [2, 2];
    for (let i = 1; i < nx; i++) g.fillRect(x + ww * i / nx - 1.2, top, 2.4, wh);
    for (let i = 1; i < ny; i++) g.fillRect(x, top + wh * i / ny - (i === Math.floor(ny / 2) ? 2 : 1.2), ww, i === Math.floor(ny / 2) ? 4 : 2.4);
    g.fillStyle = shade(o.trim, 0.82); g.fillRect(x - 8, top + wh + 4, ww + 16, 5);  // sill
  }
  if (o.band) { g.fillStyle = o.band; g.fillRect(0, 0, S, 7); g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, 7, S, 2); }
  if (o.wall === 'brick' || o.wall === 'stucco') { for (let i = 0; i < 7; i++) { const x = rnd() * S, gr = g.createLinearGradient(0, 0, 0, S); gr.addColorStop(0, 'rgba(30,25,20,0)'); gr.addColorStop(1, `rgba(30,25,20,${0.05 + rnd() * 0.07})`); g.fillStyle = gr; g.fillRect(x, 0, 6 + rnd() * 22, S); } }
  grit(g, S, S, 14, rnd);
  return pbr(c, S);
}
export function storefront(seed = 3) {
  const S = 256, [c, g] = cv(S, S), rnd = rng(seed); GLASS = [];
  g.fillStyle = '#d9d2c4'; g.fillRect(0, 0, S, S);
  g.fillStyle = '#efe9dc'; g.fillRect(0, 0, S, 58);                      // sign band (tinted by vertex colour)
  g.fillStyle = 'rgba(0,0,0,0.20)'; g.fillRect(0, 58, S, 10);            // awning shadow
  g.fillStyle = '#2b2d2f'; g.fillRect(8, 72, S - 16, S - 72 - 22);
  drawGlass(g, 12, 76, 150, S - 76 - 26, rnd, '#2a3640'); drawGlass(g, 172, 76, 72, S - 76 - 8, rnd, '#253038');
  g.fillStyle = '#2b2d2f'; g.fillRect(166, 72, 6, S - 72); g.fillRect(205, 150, 3, 26);
  g.fillStyle = '#8b8377'; g.fillRect(0, S - 22, 166, 22);
  grit(g, S, S, 12, rnd); return pbr(c, S);
}
export function deck(seed = 4) {   // parking structure: concrete spandrels with dark openings
  const S = 256, [c, g] = cv(S, S), rnd = rng(seed);
  drawWall(g, S, S, 'concrete', '#bdb8ac', rnd); g.fillStyle = '#23262a'; g.fillRect(0, 40, S, 120); g.fillStyle = '#9d988d'; g.fillRect(118, 0, 20, S);
  grit(g, S, S, 12, rnd); return tex(c);
}
export function curtain(seed = 5) { // modern glass tower
  const S = 256, [c, g] = cv(S, S), rnd = rng(seed); GLASS = [];
  g.fillStyle = '#c9c5bb'; g.fillRect(0, 0, S, S); drawGlass(g, 10, 30, S - 20, S - 80, rnd, '#2c3e4c');
  g.fillStyle = '#c9c5bb'; g.fillRect(S / 2 - 3, 30, 6, S - 80); g.fillStyle = '#8f8c84'; g.fillRect(0, S - 50, S, 6);
  grit(g, S, S, 10, rnd); return pbr(c, S);
}
export function flat(base, kind = 'plain', seed = 7, S = 256) { const [c, g] = cv(S, S), rnd = rng(seed); drawWall(g, S, S, kind, base, rnd); grit(g, S, S, 16, rnd); return tex(c); }

export function roofShingle(seed = 9) {
  const S = 256, [c, g] = cv(S, S), rnd = rng(seed); g.fillStyle = '#6a6c70'; g.fillRect(0, 0, S, S);
  for (let y = 0, r = 0; y < S; y += 16, r++) { for (let x = -32; x < S; x += 32) { g.fillStyle = jitter('#77797d', rnd, 0.22); g.fillRect(x + (r % 2 ? 16 : 0), y, 31, 15); } g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, y + 14, S, 2); }
  grit(g, S, S, 18, rnd); return tex(c);
}
export function gravelRoof(seed = 10) { const S = 256, [c, g] = cv(S, S), rnd = rng(seed); g.fillStyle = '#8f8d86'; g.fillRect(0, 0, S, S); for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(0,0,0,${rnd() * 0.06})`; g.fillRect(rnd() * S, rnd() * S, 20 + rnd() * 80, 10 + rnd() * 50); } grit(g, S, S, 34, rnd); return tex(c); }

export function asphalt(lined, seed = 11) {    // u runs across the road, v along it (one tile = 16 m)
  const S = 512, [c, g] = cv(S, S), rnd = rng(seed + (lined ? 7 : 0)); g.fillStyle = '#48494b'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 90; i++) { const v = rnd() < 0.5 ? 0 : 150; g.fillStyle = `rgba(${v},${v},${v},${rnd() * 0.05})`; g.fillRect(rnd() * S, rnd() * S, 20 + rnd() * 120, 40 + rnd() * 200); }
  for (const u of lined ? [0.15, 0.37, 0.63, 0.85] : [0.27, 0.73]) { const gr = g.createLinearGradient(u * S - 26, 0, u * S + 26, 0); gr.addColorStop(0, 'rgba(160,160,158,0)'); gr.addColorStop(0.5, 'rgba(160,160,158,0.10)'); gr.addColorStop(1, 'rgba(160,160,158,0)'); g.fillStyle = gr; g.fillRect(u * S - 26, 0, 52, S); }
  for (const u of lined ? [0.26, 0.74] : [0.5]) for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(15,15,15,${0.05 + rnd() * 0.1})`; g.beginPath(); g.ellipse(u * S + (rnd() - 0.5) * 30, rnd() * S, 3 + rnd() * 10, 4 + rnd() * 16, 0, 0, 6.3); g.fill(); }
  for (let i = 0; i < 2; i++) { const x = rnd() * S * 0.7, y = rnd() * S * 0.8, w = 50 + rnd() * 90, h = 40 + rnd() * 110; g.fillStyle = 'rgba(40,41,43,0.75)'; g.fillRect(x, y, w, h); g.strokeStyle = 'rgba(20,20,20,0.5)'; g.lineWidth = 1.5; g.strokeRect(x, y, w, h); }
  grit(g, S, S, 34, rnd);
  for (let i = 0; i < 11; i++) { let x = rnd() * S, y = rnd() * S; g.strokeStyle = `rgba(18,18,18,${0.45 + rnd() * 0.3})`; g.lineWidth = 0.8 + rnd() * 1.2; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 9; k++) { x += (rnd() - 0.5) * 34; y += 8 + rnd() * 26; g.lineTo(x, y); } g.stroke(); }
  for (let i = 0; i < 3; i++) { let x = rnd() * S, y = 0; g.strokeStyle = 'rgba(12,12,12,0.75)'; g.lineWidth = 2.5 + rnd() * 1.5; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { g.quadraticCurveTo(x + (rnd() - 0.5) * 50, y + 30, x += (rnd() - 0.5) * 30, y += 50 + rnd() * 40); } g.stroke(); }
  { const x = S * (lined ? 0.26 : 0.6), y = S * 0.3; g.fillStyle = '#3a3a3b'; g.beginPath(); g.arc(x, y, lined ? 13 : 20, 0, 6.3); g.fill(); g.strokeStyle = '#626262'; g.lineWidth = 2.5; g.stroke(); g.strokeStyle = 'rgba(90,90,90,0.8)'; g.lineWidth = 1; for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(x - 10, y + k * 4); g.lineTo(x + 10, y + k * 4); g.stroke(); } }
  if (lined) {
    g.fillStyle = '#d2ad32'; g.fillRect(S / 2 - 7, 0, 4.5, S); g.fillRect(S / 2 + 2.5, 0, 4.5, S); g.fillStyle = '#d6d6cf'; g.fillRect(20, 0, 5, S); g.fillRect(S - 25, 0, 5, S);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(72,73,75,${0.4 + rnd() * 0.5})`; const x = [S / 2 - 7, S / 2 + 2.5, 20, S - 25][i % 4] + rnd() * 5; g.fillRect(x, rnd() * S, 1 + rnd() * 2.5, 1 + rnd() * 5); }
  }
  for (const [x0, x1] of [[0, 9], [S - 9, S]]) { const gr = g.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(x0 ? 1 : 0, 'rgba(25,25,25,0.5)'); gr.addColorStop(x0 ? 0 : 1, 'rgba(25,25,25,0)'); g.fillStyle = gr; g.fillRect(x0, 0, 9, S); }   // gutter grime
  return tex(c);
}
export function concreteWalk(seed = 12) {      // two poured slabs per tile, tooled joints, stains and a crack
  const S = 256, [c, g] = cv(S, S), rnd = rng(seed);
  for (let k = 0; k < 2; k++) { const v = 172 + rnd() * 22; g.fillStyle = `rgb(${v + 4},${v + 1},${v - 8})`; g.fillRect(0, k * S / 2, S, S / 2); }
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${rnd() < 0.6 ? '60,55,45' : '235,232,222'},${rnd() * 0.07})`; g.beginPath(); g.ellipse(rnd() * S, rnd() * S, 8 + rnd() * 40, 6 + rnd() * 26, rnd() * 3, 0, 6.3); g.fill(); }
  grit(g, S, S, 26, rnd);
  for (const y of [0, S / 2]) { g.fillStyle = 'rgba(40,38,34,0.55)'; g.fillRect(0, y, S, 2.5); g.fillStyle = 'rgba(255,255,250,0.18)'; g.fillRect(0, y + 2.5, S, 5); g.fillRect(0, y + S / 2 - 5, S, 5); }
  g.fillStyle = 'rgba(40,38,34,0.25)'; g.fillRect(0, 0, 3, S); g.fillRect(S - 3, 0, 3, S);
  { let x = 40 + rnd() * 150, y = S / 2 + 4; g.strokeStyle = 'rgba(40,38,34,0.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) { x += (rnd() - 0.5) * 26; y += 14 + rnd() * 6; g.lineTo(x, y); } g.stroke(); }
  return tex(c);
}
export function oldBrick(seed = 29) {          // an old hand-laid brick drive: uneven colours, sandy joints, moss at the edges
  const S = 512, [c, g] = cv(S, S), rnd = rng(seed), PAL = ['#8e4a38', '#7a3f32', '#9a5b45', '#6d3a30', '#a26a50', '#5c3a34', '#86523f', '#93604c', '#4f3530'];
  g.fillStyle = '#6a5a48'; g.fillRect(0, 0, S, S);
  const brick = (x, y, w, h) => { g.fillStyle = jitter(PAL[rnd() * PAL.length | 0], rnd, 0.22); const d = rnd() < 0.12 ? 1.6 : 0.7; g.fillRect(x + d, y + d, w - d * 2 - rnd(), h - d * 2 - rnd()); if (rnd() < 0.2) { g.fillStyle = 'rgba(0,0,0,0.14)'; g.fillRect(x + d, y + d, w - d * 2, h - d * 2); } };
  for (let y = 0; y < S; y += 16) { brick(0, y, 26, 16); brick(S - 26, y, 26, 16); }                       // soldier course edging
  for (let y = 0, row = 0; y < S; y += 10.24, row++) for (let x = 26 - (row % 2 ? 10 : 0); x < S - 26; x += 20) { const x0 = Math.max(26, x), x1 = Math.min(S - 26, x + 20); if (x1 - x0 > 3) brick(x0, y, x1 - x0, 10.24); }
  { const gr = g.createLinearGradient(0, 0, S, 0); gr.addColorStop(0, 'rgba(60,80,40,0.30)'); gr.addColorStop(0.16, 'rgba(60,80,40,0)'); gr.addColorStop(0.5, 'rgba(210,190,170,0.10)'); gr.addColorStop(0.84, 'rgba(60,80,40,0)'); gr.addColorStop(1, 'rgba(60,80,40,0.30)'); g.fillStyle = gr; g.fillRect(0, 0, S, S); }
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '70,95,45' : '30,24,20'},${0.06 + rnd() * 0.12})`; g.beginPath(); g.ellipse(rnd() * S, rnd() * S, 8 + rnd() * 34, 6 + rnd() * 22, rnd() * 3, 0, 6.3); g.fill(); }
  grit(g, S, S, 26, rnd); return tex(c);
}
export function crosswalk(seed = 30) {         // worn white bars, clear between them
  const [c, g] = cv(128, 128), rnd = rng(seed); g.fillStyle = '#dcdcd4'; g.fillRect(4, 0, 120, 64);
  g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(0,0,0,${0.5 + rnd() * 0.5})`; g.fillRect(rnd() * 128, rnd() * 64, 1 + rnd() * 5, 1 + rnd() * 3); }
  return tex(c);
}
export function brickWalk(seed = 13) {   // herringbone-ish basket weave
  const S = 256, [c, g] = cv(S, S), rnd = rng(seed); g.fillStyle = '#6b4638'; g.fillRect(0, 0, S, S);
  const u = 16;
  for (let y = 0; y < S; y += u * 2) for (let x = 0; x < S; x += u * 2) {
    const flip = ((x / (u * 2)) + (y / (u * 2))) % 2;
    for (let k = 0; k < 2; k++) { g.fillStyle = jitter('#9a5b45', rnd, 0.3); if (flip) g.fillRect(x + 0.7, y + k * u + 0.7, u * 2 - 1.4, u - 1.4); else g.fillRect(x + k * u + 0.7, y + 0.7, u - 1.4, u * 2 - 1.4); }
  }
  grit(g, S, S, 20, rnd); return tex(c);
}
export function wood(seed = 14) { const S = 256, [c, g] = cv(S, S), rnd = rng(seed); for (let x = 0; x < S; x += 32) { g.fillStyle = jitter('#8a6a48', rnd, 0.25); g.fillRect(x, 0, 31, S); g.fillStyle = '#3d2c1c'; g.fillRect(x + 31, 0, 1, S); } for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(40,25,10,${rnd() * 0.12})`; g.fillRect(rnd() * S, rnd() * S, 1.5, 20 + rnd() * 60); } grit(g, S, S, 14, rnd); return tex(c); }
export function detail(seed = 15) {      // multiplies the painted ground up close; mid-grey = no change
  const S = 512, [c, g] = cv(S, S), rnd = rng(seed); g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 16000; i++) { const v = rnd() < 0.5 ? 40 : 220; g.fillStyle = `rgba(${v},${v},${v},${0.08 + rnd() * 0.2})`; const x = rnd() * S, y = rnd() * S; g.fillRect(x, y, 1 + rnd() * 2.5, 2 + rnd() * 6); }
  grit(g, S, S, 40, rnd); const t = tex(c); t.colorSpace = THREE.NoColorSpace; return t;
}
export function leaves(seed = 16) {   // leaf masses with holes (alpha-tested); a solid block at the origin for trunks
  const S = 512, [c, g] = cv(S, S), rnd = rng(seed); g.fillStyle = '#a8a8a8'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 9000; i++) { const v = 105 + rnd() * 150; g.fillStyle = `rgba(${v},${v},${v * 0.88},0.6)`; const x = rnd() * S, y = rnd() * S, r = 2.5 + rnd() * 6; g.beginPath(); g.ellipse(x, y, r, r * 0.5, rnd() * 3.14, 0, 6.3); g.fill(); }
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 300; i++) { const x = rnd() * S, y = rnd() * S, r = 5 + rnd() * 10; for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) { g.beginPath(); g.ellipse(x + ox, y + oy, r, r * (0.5 + rnd() * 0.5), rnd() * 3.14, 0, 6.3); g.fill(); } }
  g.globalCompositeOperation = 'source-over'; g.fillStyle = '#b0b0b0'; g.fillRect(0, 0, 24, 24); g.fillRect(S - 8, 0, 8, 24); g.fillRect(0, S - 8, 24, 8); g.fillRect(S - 8, S - 8, 8, 8);
  return tex(c);
}
export function clouds(seed = 18) {
  const S = 1024, [c, g] = cv(S, S), rnd = rng(seed);
  for (let k = 0; k < 11; k++) { const cx = rnd() * S, cy = rnd() * S, n = 8 + rnd() * 20, sp = 26 + rnd() * 70; for (let i = 0; i < n; i++) { const x = cx + (rnd() - 0.5) * sp * 2.6, y = cy + (rnd() - 0.5) * sp, r = 14 + rnd() * 44; for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) { const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); gr.addColorStop(0, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2); } } }
  return tex(c);
}
export function seats(seed = 17) {       // rows of stadium seating, mostly garnet/black with aluminium
  const S = 256, [c, g] = cv(S, S), rnd = rng(seed); g.fillStyle = '#7d7f82'; g.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 16) { g.fillStyle = '#5d5f62'; g.fillRect(0, y, S, 5); for (let x = 0; x < S; x += 8) { g.fillStyle = jitter(rnd() < 0.9 ? '#6f0d16' : '#1c1c1e', rnd, 0.25); g.fillRect(x + 1, y + 6, 6, 8); } }
  for (let x = 0; x < S; x += 128) { g.fillStyle = '#a9aaac'; g.fillRect(x, 0, 6, S); }
  return tex(c);
}
export function field() {
  const W = 1024, H = 512, [c, g] = cv(W, H);   // 120 yd x 53.3 yd
  for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#3f8a3a' : '#377f34'; g.fillRect(i * W / 12, 0, W / 12 + 1, H); }
  const ez = W / 12; g.fillStyle = '#73000a'; g.fillRect(0, 0, ez, H); g.fillRect(W - ez, 0, ez, H);
  g.strokeStyle = '#f4f4f0'; g.lineWidth = 4; g.strokeRect(2, 2, W - 4, H - 4);
  g.lineWidth = 2.5; for (let i = 0; i <= 20; i++) { const x = ez + i * (W - 2 * ez) / 20; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  g.fillStyle = '#f4f4f0'; for (let i = 0; i <= 100; i++) { const x = ez + i * (W - 2 * ez) / 100; g.fillRect(x - 0.5, H * 0.36, 1.5, 8); g.fillRect(x - 0.5, H * 0.64 - 8, 1.5, 8); g.fillRect(x - 0.5, 4, 1.5, 8); g.fillRect(x - 0.5, H - 12, 1.5, 8); }
  g.font = 'bold 34px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 1; i < 10; i++) { const n = String(50 - Math.abs(5 - i) * 10), x = ez + i * (W - 2 * ez) / 10; g.save(); g.translate(x, H * 0.82); g.fillText(n, 0, 0); g.restore(); g.save(); g.translate(x, H * 0.18); g.rotate(Math.PI); g.fillText(n, 0, 0); g.restore(); }
  g.fillStyle = '#73000a'; g.beginPath(); g.arc(W / 2, H / 2, 46, 0, 6.3); g.fill(); g.fillStyle = '#f4f4f0'; g.font = 'bold 60px Georgia, serif'; g.fillText('SC', W / 2, H / 2 + 3);
  g.font = 'bold 54px Georgia, serif'; for (const [x, r, s] of [[ez / 2, -Math.PI / 2, 'CAROLINA'], [W - ez / 2, Math.PI / 2, 'GAMECOCKS']]) { g.save(); g.translate(x, H / 2); g.rotate(r); g.fillText(s, 0, 3, H * 0.86); g.restore(); }
  const t = tex(c, false); return t;
}
export function sign(text, o = {}) {
  const W = o.w ?? 1024, H = o.h ?? 192, [c, g] = cv(W, H);
  g.fillStyle = o.bg ?? '#73000a'; g.fillRect(0, 0, W, H);
  if (o.border) { g.strokeStyle = o.border; g.lineWidth = 8; g.strokeRect(6, 6, W - 12, H - 12); }
  g.fillStyle = o.fg ?? '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${o.weight ?? 'bold'} ${o.size ?? Math.round(H * 0.56)}px ${o.font ?? 'Georgia, "Times New Roman", serif'}`;
  g.fillText(text, W / 2, H / 2 + (o.sub ? -H * 0.12 : 4), W * 0.92);
  if (o.sub) { g.font = `${Math.round(H * 0.2)}px Georgia, serif`; g.fillText(o.sub, W / 2, H * 0.78, W * 0.9); }
  return tex(c, false);
}
export function marbleScreen(seed = 21) {   // Thomas Cooper upper storey: white marble grille over shadow
  const S = 256, [c, g] = cv(S, S), rnd = rng(seed); g.fillStyle = '#f1efe8'; g.fillRect(0, 0, S, S);
  for (let x = 16; x < S; x += 32) { g.fillStyle = '#5a646c'; g.fillRect(x - 5, 26, 10, S - 52); g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(x + 5, 26, 3, S - 52); }
  for (let i = 0; i < 30; i++) { g.strokeStyle = `rgba(120,120,125,${rnd() * 0.10})`; g.beginPath(); g.moveTo(rnd() * S, rnd() * S); g.lineTo(rnd() * S, rnd() * S); g.stroke(); }
  grit(g, S, S, 8, rnd); return tex(c);
}
export function glassWall(seed = 22) {
  const S = 256, [c, g] = cv(S, S), rnd = rng(seed); GLASS = []; drawGlass(g, 0, 0, S, S, rnd, '#22303a');
  g.fillStyle = '#d9d6cc'; g.fillRect(0, 0, 5, S); g.fillRect(S / 2 - 2, 0, 4, S); g.fillRect(0, S - 8, S, 8); g.fillRect(0, 0, S, 5); g.fillRect(0, S * 0.38, S, 3);
  return pbr(c, S);
}
export function videoBoard() {
  const W = 1024, H = 384, [c, g] = cv(W, H); const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, '#1a0003'); gr.addColorStop(0.5, '#73000a'); gr.addColorStop(1, '#1a0003'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 150px Georgia, serif'; g.fillText('GAMECOCKS', W / 2, H * 0.42, W * 0.9);
  g.font = '44px Georgia, serif'; g.fillText('FOREVER TO THEE', W / 2, H * 0.8); g.strokeStyle = '#111'; g.lineWidth = 14; g.strokeRect(0, 0, W, H); return tex(c, false);
}
export function ripples() {            // tileable normal map from summed sines
  const S = 256, [c, g] = cv(S, S), d = g.createImageData(S, S), H = (x, y) => { let h = 0; for (const [fx, fy, a, ph] of [[3, 1, 1, 0], [-2, 4, 0.8, 1.3], [5, -3, 0.5, 2.1], [7, 6, 0.35, 0.7], [-9, 4, 0.25, 4.0], [11, -8, 0.2, 5.2]]) h += a * Math.sin((x * fx + y * fy) / S * 6.2832 + ph); return h; };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const dx = (H(x + 1, y) - H(x - 1, y)) * 0.9, dy = (H(x, y + 1) - H(x, y - 1)) * 0.9, l = Math.hypot(dx, dy, 1), i = (y * S + x) * 4; d.data[i] = (-dx / l * 0.5 + 0.5) * 255; d.data[i + 1] = (-dy / l * 0.5 + 0.5) * 255; d.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0); const t = tex(c); t.colorSpace = THREE.NoColorSpace; return t;
}
export function oakLeaves(seed = 23) {     // one spray of small live-oak leaves on a transparent card
  const S = 512, [c, g] = cv(S, S), rnd = rng(seed);
  g.strokeStyle = 'rgba(70,58,46,1)'; g.lineCap = 'round';
  for (let i = 0; i < 9; i++) { const a = rnd() * 6.28, l = 90 + rnd() * 130; g.lineWidth = 2 + rnd() * 2.5; g.beginPath(); g.moveTo(S / 2, S / 2); g.quadraticCurveTo(S / 2 + Math.cos(a + 0.4) * l * 0.5, S / 2 + Math.sin(a + 0.4) * l * 0.5, S / 2 + Math.cos(a) * l, S / 2 + Math.sin(a) * l); g.stroke(); }
  for (let i = 0; i < 1500; i++) {
    const a = rnd() * 6.28, d = Math.pow(rnd(), 0.62) * 238, x = S / 2 + Math.cos(a) * d * (0.86 + rnd() * 0.3), y = S / 2 + Math.sin(a) * d * (0.86 + rnd() * 0.3);
    if (rnd() < 0.16 + 0.3 * (d / 238)) continue;                       // thinner toward the edge
    const v = 95 + rnd() * 160, len = 6.5 + rnd() * 5.5; g.fillStyle = `rgb(${v * 0.88 | 0},${v | 0},${v * 0.74 | 0})`;
    g.beginPath(); g.ellipse(x, y, len, len * (0.3 + rnd() * 0.14), rnd() * 3.14, 0, 6.3); g.fill();
    if (rnd() < 0.35) { g.fillStyle = 'rgba(255,255,235,0.22)'; g.beginPath(); g.ellipse(x - 1, y - 1, len * 0.6, len * 0.12, rnd() * 3.14, 0, 6.3); g.fill(); }
  }
  const t = tex(c, false); t.anisotropy = 4; return t;
}
export function bark(seed = 24) {
  const W = 128, H = 256, [c, g] = cv(W, H), rnd = rng(seed); g.fillStyle = '#62574b'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) { const x = rnd() * W, y = rnd() * H, l = 18 + rnd() * 70; g.strokeStyle = rnd() < 0.6 ? `rgba(45,36,28,${0.12 + rnd() * 0.2})` : `rgba(140,130,115,${0.08 + rnd() * 0.14})`; g.lineWidth = 1 + rnd() * 2.5; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + (rnd() - 0.5) * 8, y + l * 0.3, x + (rnd() - 0.5) * 8, y + l * 0.7, x + (rnd() - 0.5) * 6, y + l); g.stroke(); }
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(120,135,95,${rnd() * 0.14})`; g.beginPath(); g.ellipse(rnd() * W, rnd() * H, 6 + rnd() * 14, 4 + rnd() * 10, rnd() * 3, 0, 6.3); g.fill(); }
  grit(g, W, H, 22, rnd); return tex(c);
}
export function pineNeedles(seed = 25) {   // tufts of long needles on a transparent card
  const S = 256, [c, g] = cv(S, S), rnd = rng(seed); g.lineCap = 'round';
  const tufts = []; for (let i = 0; i < 15; i++) { const a = rnd() * 6.28, d = 18 + Math.sqrt(rnd()) * 78; tufts.push([S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d]); }
  g.strokeStyle = '#5a4636'; g.lineWidth = 3; for (const [x, y] of tufts) { g.beginPath(); g.moveTo(S / 2, S / 2); g.lineTo(x, y); g.stroke(); }
  for (const [x, y] of tufts) for (let k = 0; k < 46; k++) { const a = rnd() * 6.28, l = 20 + rnd() * 16, v = 105 + rnd() * 140; g.strokeStyle = `rgb(${v * 0.8 | 0},${v | 0},${v * 0.72 | 0})`; g.lineWidth = 1.8 + rnd() * 1.2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  const t = tex(c, false); t.anisotropy = 4; return t;
}
export function palmFan(seed = 26) {       // one palmetto frond: stalk at the bottom, fan above
  const S = 256, [c, g] = cv(S, S), rnd = rng(seed), cx = S / 2, cy = S * 0.66;
  for (let i = 0; i < 44; i++) {
    const a = -Math.PI / 2 + (i / 43 - 0.5) * 4.3 + (rnd() - 0.5) * 0.05, l = (100 + rnd() * 26) * (1 - 0.22 * Math.abs(i / 43 - 0.5) * 2), v = 120 + rnd() * 120, w = 0.062;
    g.fillStyle = `rgb(${v * 0.82 | 0},${v | 0},${v * 0.68 | 0})`; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a - w) * l * 0.55, cy + Math.sin(a - w) * l * 0.55); g.lineTo(cx + Math.cos(a) * l, cy + Math.sin(a) * l + 6); g.lineTo(cx + Math.cos(a + w) * l * 0.55, cy + Math.sin(a + w) * l * 0.55); g.closePath(); g.fill();
  }
  g.fillStyle = '#93a05c'; g.fillRect(cx - 3.5, cy - 4, 7, S - cy + 4);
  const t = tex(c, false); t.anisotropy = 4; return t;
}
export function door(seed = 27) {           // panelled front door with a transom; light so vertex colour paints it
  const W = 128, H = 256, [c, g] = cv(W, H), rnd = rng(seed); g.fillStyle = '#e4e4e2'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#39444c'; g.fillRect(8, 6, W - 16, 30); g.fillStyle = '#e4e4e2'; g.fillRect(W / 2 - 2, 6, 4, 30);
  for (const [x, y, w, h] of [[14, 50, 44, 62], [70, 50, 44, 62], [14, 122, 44, 62], [70, 122, 44, 62], [14, 194, 44, 50], [70, 194, 44, 50]]) { g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(x, y, w, h); g.fillStyle = '#d6d6d3'; g.fillRect(x + 3, y + 3, w - 5, h - 5); g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(x + 3, y + h - 4, w - 5, 2); }
  g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, 40, W, 3); g.fillRect(0, 0, 3, H); g.fillRect(W - 3, 0, 3, H); g.fillStyle = '#b8964a'; g.beginPath(); g.arc(W - 16, 150, 5, 0, 6.3); g.fill();
  grit(g, W, H, 10, rnd); return tex(c, false);
}
export function glassDoor(seed = 28) {
  const S = 256, [c, g] = cv(S, S), rnd = rng(seed); GLASS = []; g.fillStyle = '#8f9092'; g.fillRect(0, 0, S, S);
  drawGlass(g, 10, 10, S - 20, 48, rnd, '#263039'); drawGlass(g, 10, 68, S / 2 - 15, S - 76, rnd, '#263039'); drawGlass(g, S / 2 + 5, 68, S / 2 - 15, S - 76, rnd, '#263039');
  g.fillStyle = '#d8d8d6'; g.fillRect(S / 2 - 22, 140, 5, 44); g.fillRect(S / 2 + 17, 140, 5, 44); const t = pbr(c, S); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.userData.rm.wrapS = t.userData.rm.wrapT = THREE.ClampToEdgeWrapping; return t;
}
