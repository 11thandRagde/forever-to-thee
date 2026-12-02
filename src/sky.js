// Sky model, one sun with a shadow map that follows the player, hemisphere fill, fog, time of day.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { clouds } from './textures.js';

export function makeSky(scene, renderer, q) {
  const sky = new Sky(); sky.scale.setScalar(30000); scene.add(sky);
  const U = sky.material.uniforms; U.turbidity.value = 3.2; U.rayleigh.value = 1.9; U.mieCoefficient.value = 0.004; U.mieDirectionalG.value = 0.82;
  const sun = new THREE.DirectionalLight(0xffffff, 3), hemi = new THREE.HemisphereLight(0xbcd4f0, 0x6b6a4a, 1);
  scene.add(sun, sun.target, hemi);
  if (q.shadowPx) {
    sun.castShadow = true; sun.shadow.mapSize.set(q.shadowPx, q.shadowPx); const c = sun.shadow.camera, R = q.shadowR;
    c.left = -R; c.right = R; c.top = R; c.bottom = -R; c.near = 50; c.far = 900; c.updateProjectionMatrix(); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.12;
  }
  scene.fog = new THREE.FogExp2(0xc8d6e2, 0.00042);
  const cl = new THREE.Mesh(new THREE.PlaneGeometry(26000, 26000).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ map: clouds(), transparent: true, depthWrite: false, fog: false, opacity: 0.85 }));
  cl.material.map.repeat.set(3, 3); cl.position.y = 2400; cl.renderOrder = 1; scene.add(cl);
  const pmrem = new THREE.PMREMGenerator(renderer), envScene = new THREE.Scene(); let envRT = null;
  const dir = new THREE.Vector3(), S = { sky, sun, hemi, dir, hour: 15.5 };
  const warm = new THREE.Color('#ffb476'), white = new THREE.Color('#fff3e2'), fogLow = new THREE.Color('#e9c3a4'), fogHigh = new THREE.Color('#c5d5e3');
  S.setHour = h => {
    S.hour = h; const t = (h - 6) / 14, el = Math.sin(Math.PI * t) * 1.02 + 0.02, az = Math.PI * (0.5 + t);    // east -> south -> west
    dir.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
    const k = THREE.MathUtils.smoothstep(el, 0.04, 0.72);
    sun.color.copy(warm).lerp(white, k); sun.intensity = 1.5 + 2.1 * k; hemi.intensity = 0.95 + 0.75 * k; hemi.color.set('#f0c8a8').lerp(new THREE.Color('#bcd4f0'), k);
    scene.fog.color.copy(fogLow).lerp(fogHigh, k); cl.material.color.set('#ffd9b8').lerp(new THREE.Color('#ffffff'), k); U.sunPosition.value.copy(dir);
    scene.remove(sky); envScene.add(sky); const rt = pmrem.fromScene(envScene); envScene.remove(sky); scene.add(sky);
    if (envRT) envRT.dispose(); envRT = rt; scene.environment = rt.texture; scene.environmentIntensity = 0.6;
  };
  S.drift = dt => { cl.material.map.offset.x += dt * 0.0006; };
  S.follow = p => { const g = 6, x = Math.round(p.x / g) * g, z = Math.round(p.z / g) * g, y = Math.round(p.y / g) * g; sun.target.position.set(x, y, z); sun.position.set(x + dir.x * 400, y + dir.y * 400, z + dir.z * 400); };
  S.setHour(S.hour); return S;
}
