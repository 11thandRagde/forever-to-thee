// Boot, loop, title flyover, HUD.
import * as THREE from 'three';
import { buildWorld, buildGrass } from './world.js';
import { buildLandmarks } from './landmarks.js';
import { makeSky } from './sky.js';
import { makePlayer } from './player.js';
import { makeRoosters } from './roosters.js';

const $ = id => document.getElementById(id);
const store = { get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { } } };
const touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
if (touch) document.body.classList.add('touch');
const PRESETS = {
  low: { dpr: 1, shadowPx: 1024, shadowR: 60, groundPx: 2048, treeSkip: 0.55, grassR: 0 },
  medium: { dpr: 1.5, shadowPx: 2048, shadowR: 90, groundPx: touch ? 2048 : 4096, treeSkip: touch ? 0.35 : 0, grassR: touch ? 9 : 14 },
  high: { dpr: 2, shadowPx: touch ? 2048 : 4096, shadowR: 125, groundPx: touch ? 2048 : 4096, grassR: touch ? 12 : 20 },
};
const qName = store.get('ftt-quality', touch ? 'medium' : 'high'), q = PRESETS[qName] ?? PRESETS.high;
const bar = document.querySelector('#bar i'), status = $('status');
const progress = (f, msg) => { bar.style.width = Math.round(f * 100) + '%'; if (msg) status.textContent = msg; return new Promise(r => setTimeout(r, 16)); };
const fail = e => { console.error(e); status.textContent = 'Could not start: ' + (e && e.message || e); status.style.opacity = 1; };
addEventListener('error', e => { if ($('title').classList.contains('loading')) fail(e.error || e.message); });
addEventListener('unhandledrejection', e => { if ($('title').classList.contains('loading')) fail(e.reason); });
const slow = setTimeout(() => { if ($('title').classList.contains('loading')) status.textContent += ' (still building the campus…)'; }, 12000);

async function boot() {
  const canvas = $('c'); if (!canvas.getContext('webgl2')) throw new Error('this browser has no WebGL 2');
  await progress(0.05, 'Fetching the map…');
  const res = await fetch('data/world.json'); if (!res.ok) throw new Error('map data failed to load (' + res.status + ')');
  const total = +res.headers.get('content-length') || 1.1e6, reader = res.body.getReader(), chunks = []; let got = 0;
  for (; ;) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); got += value.length; bar.style.width = Math.min(60, 5 + got / total * 55) + '%'; }
  const data = JSON.parse(await new Blob(chunks).text());

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, q.dpr)); renderer.setSize(innerWidth, innerHeight, false);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.56;
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); $('title').style.opacity = 1; $('title').classList.add('loading'); $('title').hidden = false; $('menu').hidden = true; $('loader').hidden = false; status.textContent = 'The graphics context was lost. Reload the page to continue.'; });
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.3, 9000);
  addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

  await progress(0.62, 'Laying out streets and lawns…'); const W = buildWorld(data, scene, q);
  await progress(0.8, 'Raising the landmarks…'); buildLandmarks(W); buildGrass(W);
  await progress(0.88, 'Lighting the sky…'); const sky = makeSky(scene, renderer, q); sky.setHour(+store.get('ftt-hour', 15.5));
  await progress(0.92, 'Letting the gamecocks out…');
  const player = makePlayer(scene, W, camera, canvas);
  const roosters = makeRoosters(scene, W, (n, total, r) => { $('cockN').textContent = n; toast(n === total ? `All ${total} gamecocks found. Forever to thee!` : (r.name ? `You found ${r.name}!  ` : 'Gamecock spotted  ') + `${n} / ${total}`); });
  $('cockT').textContent = roosters.total;
  const hsm = W.marks.horseshoe; player.teleport(hsm.x, hsm.z, Math.atan2(-(hsm.look[0] - hsm.x), -(hsm.look[1] - hsm.z)));

  // ---- HUD ----
  let toastT = 0, placeT = 0, lastPlace = '';
  function toast(msg) { const t = $('toast'); t.textContent = msg; t.style.opacity = 1; toastT = 3.2; }
  const mini = $('mini'), mc = mini.getContext('2d'), gm = W.groundMap, gc = W.groundCanvas;
  function drawMini() {
    const R = 150, k = 1.15 / gm.s * 1;    // 1.15 px per metre
    mc.save(); mc.clearRect(0, 0, 300, 300); mc.beginPath(); mc.arc(R, R, R, 0, 6.3); mc.clip(); mc.translate(R, R); mc.rotate(player.yaw); mc.scale(k, k);
    mc.drawImage(gc, -(player.pos.x - gm.x0) * gm.s, -(player.pos.z - gm.z0) * gm.s); mc.restore();
    mc.save(); mc.translate(R, R); mc.rotate(player.yaw - player.heading); mc.fillStyle = '#fff'; mc.strokeStyle = '#73000a'; mc.lineWidth = 3; mc.beginPath(); mc.moveTo(0, -13); mc.lineTo(9, 10); mc.lineTo(0, 5); mc.lineTo(-9, 10); mc.closePath(); mc.fill(); mc.stroke(); mc.restore();
  }
  function updatePlace() {
    let best = null; for (const p of W.data.places) { const d = Math.hypot(player.pos.x - p.x, player.pos.z - p.z); if (d < p.r && (!best || p.r < best.r)) best = p; }
    const n = best ? best.n : ''; if (n && n !== lastPlace) { $('place').innerHTML = '<small>University of South Carolina</small>'; $('place').append(n); if (/Five Points|Salty|Maxcy Gregg/.test(n)) $('place').firstChild.textContent = 'Columbia, South Carolina'; $('place').style.opacity = 1; placeT = 3.6; }
    lastPlace = n || lastPlace;
  }
  // ---- states ----
  let state = 'title', flyT = 0, flyI = 0; const fly = ['horseshoe', 'fountain', 'library', 'stadium', 'saltyNut'];
  const show = (el, on) => { el.hidden = !on; };
  function setState(s) {
    state = s; player.enabled = s === 'play'; show($('hud'), s === 'play'); show($('title'), s === 'title'); show($('panel'), s === 'panel'); show($('mapsheet'), s === 'map');
    if (s !== 'play' && document.pointerLockElement) document.exitPointerLock(); if (s === 'play') player.fig.root.visible = true;
  }
  let panelFrom = 'title';
  function openPanel(kind) { panelFrom = state; $('panelTitle').textContent = kind === 'look' ? 'Your look' : 'Settings'; show($('setRows'), kind !== 'look'); show($('lookRows'), kind === 'look'); show($('toTitle'), panelFrom === 'play'); setState('panel'); if (kind === 'look') lookCam = true; }
  let lookCam = false;
  $('play').onclick = () => { setState('play'); toast('Find all ' + roosters.total + ' gamecocks'); };
  $('settings').onclick = () => openPanel('set'); $('custom').onclick = () => openPanel('look'); $('menuBtn').onclick = () => openPanel('set');
  $('resume').onclick = () => { lookCam = false; setState(panelFrom); }; $('toTitle').onclick = () => { lookCam = false; setState('title'); };
  const hour = $('hour'), hourTxt = h => { const m = Math.round(h * 60), hh = Math.floor(m / 60); return (hh % 12 || 12) + ':' + String(m % 60).padStart(2, '0') + (hh < 12 ? ' am' : ' pm'); };
  hour.value = sky.hour; $('hourTxt').textContent = hourTxt(sky.hour);
  hour.oninput = () => { sky.setHour(+hour.value); $('hourTxt').textContent = hourTxt(+hour.value); store.set('ftt-hour', hour.value); };
  $('quality').value = qName; $('quality').onchange = e => { store.set('ftt-quality', e.target.value); location.reload(); };
  const SW = { shirt: ['#73000a', '#1c1c1e', '#f2f0ea', '#2d4a6b', '#3d6b45', '#c9a227'], pants: ['#2b3240', '#1c1c1e', '#8a7a5c', '#6f7f8f', '#73000a'], skin: ['#f0c8a6', '#dba27a', '#c99672', '#9a6a48', '#6b4530', '#44291c'], hair: ['#3a2a1e', '#111111', '#7a4a22', '#c9a55a', '#8a8a8a', '#a8321e'] };
  const look = JSON.parse(store.get('ftt-look', '{}'));
  document.querySelectorAll('.sw').forEach(el => { const k = el.dataset.k; SW[k].forEach(c => { const i = document.createElement('i'); i.style.background = c; if ((look[k] ?? SW[k][k === 'skin' ? 2 : 0]) === c) i.classList.add('on'); i.onclick = () => { look[k] = c; player.fig.M[k].color.set(c); store.set('ftt-look', JSON.stringify(look)); el.querySelectorAll('i').forEach(x => x.classList.toggle('on', x === i)); }; el.append(i); }); });
  // map
  const big = $('bigmap'), wrap = $('mapwrap'), LABEL = { horseshoe: 'The Horseshoe', fountain: 'Fountain', library: 'Thomas Cooper Library', stadium: 'Williams-Brice', saltyNut: 'Salty Nut Cafe' };
  function openMap() {
    setState('map'); big.width = gc.width / 2; big.height = gc.height / 2; const g = big.getContext('2d'); g.drawImage(gc, 0, 0, big.width, big.height);
    const px = (player.pos.x - gm.x0) * gm.s / 2, pz = (player.pos.z - gm.z0) * gm.s / 2; g.fillStyle = '#fff'; g.strokeStyle = '#73000a'; g.lineWidth = 5; g.beginPath(); g.arc(px, pz, 11, 0, 6.3); g.fill(); g.stroke();
    wrap.querySelectorAll('.pin').forEach(p => p.remove());
    for (const k of fly) { const m = W.marks[k], b = document.createElement('button'); b.className = 'btn pin primary'; b.textContent = LABEL[k]; b.style.left = ((m.look[0] - gm.x0) * gm.s / gc.width * 100) + '%'; b.style.top = ((m.look[1] - gm.z0) * gm.s / gc.height * 100) + '%'; b.onclick = () => go(k); wrap.append(b); }
  }
  function go(k) { const m = W.marks[k]; $('fade').style.opacity = 1; setTimeout(() => { player.teleport(m.x, m.z, Math.atan2(-(m.look[0] - m.x), -(m.look[1] - m.z))); player.pitch = 0.1; setState('play'); $('fade').style.opacity = 0; }, 450); }
  $('mapBtn').onclick = openMap; mini.onclick = openMap; $('mapClose').onclick = () => setState('play');
  addEventListener('keydown', e => {
    if (e.code === 'KeyM' && (state === 'play' || state === 'map')) state === 'map' ? setState('play') : openMap();
    if (e.code === 'Escape') { if (state === 'play') openPanel('set'); else if (state === 'map') setState('play'); else if (state === 'panel') $('resume').click(); }
  });

  // ---- loop ----
  const focus = new THREE.Vector3(), clock = new THREE.Clock(); let time = 0, uiT = 0;
  function step(dt) {
    time += dt;
    if (state === 'title' || (state === 'panel' && panelFrom === 'title' && !lookCam)) {
      flyT += dt; if (flyT > 13) { flyT = 0; flyI = (flyI + 1) % fly.length; $('fade').style.opacity = 0; } else if (flyT > 12.5) $('fade').style.opacity = 1;
      const k = fly[flyI], m = W.marks[k], big = k === 'stadium', a = flyT * 0.045 + flyI * 1.7 + (k === 'stadium' ? 3.2 : 0), rad = big ? 235 : k === 'horseshoe' ? 120 : 62, hgt = big ? 78 : k === 'horseshoe' ? 34 : 15, gy = W.h(m.look[0], m.look[1]);
      camera.position.set(m.look[0] + Math.cos(a) * rad, gy + hgt, m.look[1] + Math.sin(a) * rad); camera.lookAt(m.look[0], gy + (big ? 12 : 5), m.look[1]); focus.set(m.look[0], gy, m.look[1]);
      if (camera.fov !== 50) { camera.fov = 50; camera.updateProjectionMatrix(); } player.update(dt);
    } else if (lookCam) {
      player.update(dt); const p = player.pos, h = player.heading; camera.position.set(p.x - Math.sin(h) * 3.2 + Math.cos(h) * 0.9, p.y + 1.5, p.z - Math.cos(h) * 3.2 - Math.sin(h) * 0.9); camera.lookAt(p.x + Math.cos(h) * 0.9, p.y + 1.05, p.z - Math.sin(h) * 0.9); focus.copy(p);
    } else { player.update(dt); focus.copy(player.pos); }
    roosters.update(dt, state === 'play' ? player.pos : focus, time);
    for (const f of W.tick) f(dt, time, focus);
    sky.follow(focus); sky.drift(dt);
    if (state === 'play') {
      uiT -= dt; if (uiT <= 0) { uiT = 0.25; updatePlace(); } drawMini();
      if (toastT > 0 && (toastT -= dt) <= 0) $('toast').style.opacity = 0; if (placeT > 0 && (placeT -= dt) <= 0) $('place').style.opacity = 0;
    }
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(() => step(Math.min(0.05, clock.getDelta())));

  // debug handles (console only)
  window.dbg = {
    W, scene, camera, renderer, player, sky, roosters, step: (n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) step(dt); },
    tp: (x, z, yaw, pitch) => { player.teleport(x, z, yaw); if (pitch !== undefined) player.pitch = pitch; }, go, setState,
    info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geos: renderer.info.memory.geometries, tex: renderer.info.memory.textures, glError: renderer.getContext().getError(), pos: player.pos.toArray().map(v => +v.toFixed(1)), lib: W.libInfo }),
    bench: (n = 60) => { const gl = renderer.getContext(), px = new Uint8Array(4); step(0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t0 = performance.now(); for (let i = 0; i < n; i++) step(0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return { ms: +((performance.now() - t0) / n).toFixed(2), calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; },
  };
  await progress(0.97, 'First light…'); step(0); await progress(1, '');
  clearTimeout(slow); $('title').classList.remove('loading'); $('loader').hidden = true; $('menu').hidden = false; setState('title');
}
boot().catch(fail);
