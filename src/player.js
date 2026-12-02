// Third-person character, keyboard/mouse/touch input, follow camera.
import * as THREE from 'three';

export function makeFigure(look = {}) {
  const L = { skin: '#c99672', shirt: '#73000a', pants: '#2b3240', shoes: '#e8e6df', hair: '#3a2a1e', ...look };
  const mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 });
  const M = { skin: mat(L.skin), shirt: mat(L.shirt), pants: mat(L.pants), shoes: mat(L.shoes), hair: mat(L.hair) };
  const cap = (r, len, m) => { const g = new THREE.CapsuleGeometry(r, len, 4, 10); g.translate(0, -len / 2 - r * 0.2, 0); const o = new THREE.Mesh(g, m); o.castShadow = true; return o; };
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const hips = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.12, 4, 10).rotateZ(Math.PI / 2), M.pants); hips.position.y = 0.93; hips.scale.set(0.82, 0.8, 0.7); hips.castShadow = true; body.add(hips);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.3, 4, 12), M.shirt); torso.position.y = 1.24; torso.scale.set(1.05, 1, 0.68); torso.castShadow = true; body.add(torso);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.1, 8), M.skin); neck.position.y = 1.52; body.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), M.skin); head.position.y = 1.65; head.scale.set(0.92, 1.08, 1); head.castShadow = true; body.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.122, 16, 10, 0, 6.3, 0, 1.75), M.hair); hair.position.set(0, 1.665, 0.012); hair.scale.set(0.95, 1.05, 1.02); hair.rotation.x = 0.25; body.add(hair);
  const limb = (x, y, m1, m2, r, l1, l2, end) => {
    const a = new THREE.Group(); a.position.set(x, y, 0); const up = cap(r, l1, m1); a.add(up); const b = new THREE.Group(); b.position.y = -l1 - r * 0.4; a.add(b); b.add(cap(r * 0.86, l2, m2));
    if (end) { end.position.y = -l2 - r; b.add(end); } body.add(a); return [a, b];
  };
  const shoe = () => { const s = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.25), M.shoes); s.geometry.translate(0, 0, -0.05); s.castShadow = true; return s; };
  const hand = () => new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), M.skin);
  const [legL, kneeL] = limb(-0.09, 0.9, M.pants, M.pants, 0.075, 0.36, 0.36, shoe()), [legR, kneeR] = limb(0.09, 0.9, M.pants, M.pants, 0.075, 0.36, 0.36, shoe());
  const [armL, elbL] = limb(-0.215, 1.43, M.shirt, M.skin, 0.05, 0.24, 0.22, hand()), [armR, elbR] = limb(0.215, 1.43, M.shirt, M.skin, 0.05, 0.24, 0.22, hand());
  armL.rotation.z = -0.05; armR.rotation.z = 0.05;
  const pose = (phase, amt, run) => {     // amt 0 idle .. 1 moving
    const s = Math.sin(phase), c = Math.cos(phase), A = (0.5 + 0.35 * run) * amt;
    legL.rotation.x = s * A; legR.rotation.x = -s * A; kneeL.rotation.x = -Math.max(0, c) * (0.9 + 0.5 * run) * amt - 0.05; kneeR.rotation.x = -Math.max(0, -c) * (0.9 + 0.5 * run) * amt - 0.05;
    armL.rotation.x = -s * A * 0.8; armR.rotation.x = s * A * 0.8; elbL.rotation.x = (0.25 + 0.9 * run) * amt + 0.08; elbR.rotation.x = (0.25 + 0.9 * run) * amt + 0.08;
    body.position.y = Math.abs(c) * 0.035 * amt - 0.02 * amt; body.rotation.x = -0.05 * amt - 0.12 * run * amt; torso.rotation.y = s * 0.12 * amt;
  };
  return { root, pose, M };
}

export function makePlayer(scene, W, camera, dom) {
  const fig = makeFigure(JSON.parse(localStorage.getItem('ftt-look') || '{}')); scene.add(fig.root);
  const P = { fig, pos: new THREE.Vector3(-128, 0, 4), yaw: -Math.PI / 2, pitch: 0.16, dist: 5.2, curDist: 5.2, heading: -Math.PI / 2, vy: 0, air: false, phase: 0, amt: 0, run: 0, enabled: false, walked: 0 };
  const keys = {}, inp = { x: 0, y: 0, sprint: false, jump: false }; P.inp = inp;
  addEventListener('keydown', e => { keys[e.code] = true; if (e.code === 'Space') e.preventDefault(); });
  addEventListener('keyup', e => { keys[e.code] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  // mouse: pointer lock when available, otherwise drag to look
  let drag = false;
  dom.addEventListener('mousedown', e => { if (!P.enabled) return; drag = true; if (dom.requestPointerLock && !P.noLock) { const r = dom.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } });
  addEventListener('mouseup', () => { drag = false; });
  addEventListener('mousemove', e => { if (!P.enabled) return; if (document.pointerLockElement === dom || drag) { P.yaw -= e.movementX * 0.0026; P.pitch = Math.min(1.25, Math.max(-0.5, P.pitch + e.movementY * 0.0022)); } });
  dom.addEventListener('wheel', e => { P.dist = Math.min(14, Math.max(2.2, P.dist * (e.deltaY > 0 ? 1.1 : 0.9))); e.preventDefault(); }, { passive: false });
  // touch: left half = floating stick, right half = look
  const stick = document.getElementById('stick'), knob = document.getElementById('knob'); let sid = null, lid = null, sx = 0, sy = 0, lx = 0, ly = 0;
  dom.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch' || !P.enabled) return; dom.setPointerCapture(e.pointerId);
    if (e.clientX < innerWidth * 0.45 && sid === null) { sid = e.pointerId; sx = e.clientX; sy = e.clientY; stick.style.display = 'block'; stick.style.left = sx + 'px'; stick.style.top = sy + 'px'; knob.style.transform = 'translate(-50%,-50%)'; }
    else if (lid === null) { lid = e.pointerId; lx = e.clientX; ly = e.clientY; }
  });
  dom.addEventListener('pointermove', e => {
    if (e.pointerId === sid) { let dx = (e.clientX - sx) / 56, dy = (e.clientY - sy) / 56; const l = Math.hypot(dx, dy); inp.sprint = l > 1.25; if (l > 1) { dx /= l; dy /= l; } inp.x = dx; inp.y = -dy; knob.style.transform = `translate(calc(-50% + ${dx * 44}px), calc(-50% + ${dy * 44}px))`; }
    else if (e.pointerId === lid) { P.yaw -= (e.clientX - lx) * 0.006; P.pitch = Math.min(1.25, Math.max(-0.5, P.pitch + (e.clientY - ly) * 0.005)); lx = e.clientX; ly = e.clientY; }
  });
  const up = e => { if (e.pointerId === sid) { sid = null; inp.x = inp.y = 0; inp.sprint = false; stick.style.display = 'none'; } if (e.pointerId === lid) lid = null; };
  dom.addEventListener('pointerup', up); dom.addEventListener('pointercancel', up);
  const jb = document.getElementById('jump'); if (jb) jb.addEventListener('pointerdown', e => { inp.jump = true; e.preventDefault(); });

  const tgt = new THREE.Vector3(), tmp = new THREE.Vector3();
  P.teleport = (x, z, yaw) => { P.pos.set(x, W.h(x, z), z); if (yaw !== undefined) { P.yaw = P.heading = yaw; } P.vy = 0; };
  P.update = dt => {
    let ix = inp.x, iy = inp.y;
    if (P.enabled) {
      if (keys.KeyW || keys.ArrowUp) iy += 1; if (keys.KeyS || keys.ArrowDown) iy -= 1; if (keys.KeyD) ix += 1; if (keys.KeyA) ix -= 1;
      if (keys.ArrowLeft || keys.KeyQ) P.yaw += dt * 1.9; if (keys.ArrowRight || keys.KeyE) P.yaw -= dt * 1.9;
    } else ix = iy = 0;
    const l = Math.hypot(ix, iy); if (l > 1) { ix /= l; iy /= l; }
    const sprint = P.enabled && (keys.ShiftLeft || keys.ShiftRight || inp.sprint), speed = (sprint ? 9.5 : 4.2) * Math.min(1, l);
    const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
    const mx = fx * iy + rx * ix, mz = fz * iy + rz * ix;
    if (l > 0.05) {
      const want = Math.atan2(-mx, -mz); let d = want - P.heading; d = Math.atan2(Math.sin(d), Math.cos(d)); P.heading += d * Math.min(1, dt * 11);
      const steps = Math.max(1, Math.ceil(speed * dt / 0.25)), ox = P.pos.x, oz = P.pos.z;
      for (let i = 0; i < steps; i++) { P.pos.x += mx / (l || 1) * speed * dt / steps; P.pos.z += mz / (l || 1) * speed * dt / steps; W.collide(P.pos, 0.42); }
      W.clampToWorld(P.pos); const moved = Math.hypot(P.pos.x - ox, P.pos.z - oz); P.phase += moved * (sprint ? 2.5 : 3.9); P.walked += moved;
    }
    P.amt += ((l > 0.05 ? 1 : 0) - P.amt) * Math.min(1, dt * 9); P.run += ((sprint && l > 0.05 ? 1 : 0) - P.run) * Math.min(1, dt * 6);
    const gy = W.h(P.pos.x, P.pos.z);
    if ((keys.Space || inp.jump) && !P.air && P.enabled) { P.vy = 5.4; P.air = true; } inp.jump = false;
    if (P.air) { P.vy -= 15 * dt; P.pos.y += P.vy * dt; if (P.pos.y <= gy) { P.pos.y = gy; P.air = false; P.vy = 0; } } else P.pos.y = gy;
    fig.root.position.copy(P.pos); fig.root.rotation.y = P.heading; fig.pose(P.phase, P.amt, P.run);
    if (!P.enabled) return;
    // camera
    const cp = Math.cos(P.pitch), sp = Math.sin(P.pitch), f = tmp.set(fx * cp, -sp, fz * cp); tgt.set(P.pos.x + rx * 0.45, P.pos.y + 1.55, P.pos.z + rz * 0.45);
    let ok = P.dist;
    for (let d = 0.8; d <= P.dist; d += 0.35) { const x = tgt.x - f.x * d, z = tgt.z - f.z * d, y = tgt.y - f.y * d; if ((W.inside(x, z) && y < W.h(x, z) + 30) || y < W.h(x, z) + 0.35) { ok = d - 0.45; break; } }
    ok = Math.max(0.5, ok); P.curDist = ok < P.curDist ? ok : P.curDist + (ok - P.curDist) * Math.min(1, dt * 4);
    camera.position.set(tgt.x - f.x * P.curDist, tgt.y - f.y * P.curDist, tgt.z - f.z * P.curDist);
    const cy = W.h(camera.position.x, camera.position.z) + 0.3; if (camera.position.y < cy) camera.position.y = cy;
    camera.lookAt(tgt.x + f.x * 4, tgt.y + f.y * 4 + 0.1, tgt.z + f.z * 4);
    const wantFov = (innerHeight > innerWidth ? 72 : 55) + P.run * 5; if (Math.abs(camera.fov - wantFov) > 0.05) { camera.fov += (wantFov - camera.fov) * Math.min(1, dt * 5); camera.updateProjectionMatrix(); }
    fig.root.visible = P.curDist > 0.9;
  };
  return P;
}
