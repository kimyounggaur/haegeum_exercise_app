// 앱의 3D: 19음의 클립만 담은 GLB를 열고, 클립을 정한 시각에 맞춰 보여 준다. 확인 화면의 stage.js를 고쳐 쓴다. three.js r170
// 더한 것: 두 손을 함께 보는 시점(duo), 1번 자리의 식지 높이를 알리는 고리(mark), 카메라는 손을 따라가지 않는다(손이 내려가는 것이 보이게)
import * as THREE from "../vendor/three.module.min.js";
import { OrbitControls } from "../vendor/OrbitControls.js";
import { GLTFLoader } from "../vendor/GLTFLoader.js";
import { MeshoptDecoder } from "../vendor/meshopt_decoder.module.js";
import { plain, skinMaterial, studio } from "./skin.js";
// [눈, 보는 곳, 가로로 담는 폭(m)]. 좌표는 GLB와 같다: +x 줄 쪽, +y 위, -z 관객 쪽
export const VIEWS = {
  tips: [[0.175, 0.05, 0.47], [0.024, -0.03, 0], 0.21],   // 손끝: 연주자 쪽에서 가까이
  left: [[0.07, 0.0, -0.8], [0.012, -0.028, 0], 0.27],    // 왼손: 관객 쪽에서
  duo: [[0.28, 0.36, 1.25], [0.23, -0.07, 0.07], 0.71],   // 두 손: 연주자 쪽에서 왼손과 활 잡은 손. 활을 끝까지 뺀 때의 오른손까지 담는다
};
const ease = (t) => t * t * (3 - 2 * t);
const TIP = { 식지: "L_index-finger-tip", 장지: "L_middle-finger-tip", 무명지: "L_ring-finger-tip", 소지: "L_pinky-finger-tip" };

export async function createStage(canvas, tags, { onBytes = () => {}, hands = null, onContextLost = null, onContextRestored = null } = {}) {
  const get = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(u + " " + r.status); return r; };
  const bin = async (u, report = false) => {
    const r = await get(u), rd = r.body?.getReader();
    if (!rd) return new Uint8Array(await r.arrayBuffer());
    const parts = []; let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; if (report) onBytes(got); }
    const out = new Uint8Array(got); let off = 0;
    for (const p of parts) { out.set(p, off); off += p.length; }
    return out;
  };
  const [D, raw, shade] = await Promise.all([
    hands ? Promise.resolve(hands) : get("./data/hands.json").then((r) => r.json()),
    bin("./data/hands.glb", true),
    get("./data/shade.bin").then((r) => r.arrayBuffer()).then((b) => new Uint8Array(b)),
  ]);
  const G = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(raw.buffer, ""), root = G.scene;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" }); renderer.setClearColor(0, 0); renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.12; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.BasicShadowMap; renderer.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 0.05, 12); scene.environment = studio(renderer); scene.environmentIntensity = 0.95; scene.add(root);
  // 빛은 보는 쪽을 따라간다. 그림자는 왼손과 활 잡은 손을 함께 덮는다
  const key = new THREE.DirectionalLight(0xfff6ec, 2.7); key.castShadow = true; key.shadow.mapSize.setScalar(2048); key.shadow.bias = -0.0005; key.shadow.normalBias = 0.0005; key.shadow.radius = 0.0018; const rim = new THREE.DirectionalLight(0xfff3e6, 1.2); scene.add(key, key.target, rim, rim.target, new THREE.HemisphereLight(0xf7f8ff, 0xc9aea0, 0.8));

  // 재질: 살은 피부용으로 바꾸고, 울리는 줄은 따로 물들일 수 있게 나눈다
  const skins = [], str = {}, nodes = {}; let skin = null; root.updateMatrixWorld(true);
  root.traverse((o) => {
    nodes[o.name] ||= o; if (!o.isMesh) return; o.frustumCulled = false; o.castShadow = o.receiveShadow = true; const m = o.material;
    if (o.isSkinnedMesh) {
      const g = o.geometry, n = g.attributes.position.count, left = o.parent.name.startsWith("Left") || o.name.startsWith("Left"), W = o.skeleton.bones.findIndex((b) => b.name.endsWith("_wrist")), F = o.skeleton.bones.findIndex((b) => b.name.endsWith("_forearm")), at = (i) => new THREE.Vector3().setFromMatrixPosition(o.skeleton.boneInverses[i].clone().invert()), w = at(W), ax = at(F).sub(w).normalize(), v = new THREE.Vector3(), a = new Float32Array(n * 2), size = Math.cbrt(Math.abs(o.skeleton.boneInverses[W].determinant())); // 좌표를 정수로 줄인 배율
      for (let i = 0; i < n; i++) { v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(o.bindMatrix); a[i * 2] = 1; a[i * 2 + 1] = Math.max(0, v.sub(w).dot(ax)) * size / 0.3; }
      g.setAttribute("_shade", new THREE.BufferAttribute(a, 2)); const nail = m.name === "Nail";
      if (!nail) { skin ||= skinMaterial({ map: m.map, normalMap: m.normalMap, ort: m.roughnessMap }); o.material = skin; } else { plain(m); m.roughness = 0.8; m.color.setRGB(1.08, 1, 0.97); m.envMapIntensity = 1.1; }
      skins.push({ o, left, nail, a, n });
    } else { if (o.name.startsWith("String_")) { o.material = m.clone(); str[o.name] = o; } plain(o.material); for (const k of ["map", "normalMap", "roughnessMap"]) if (o.material[k]) o.material[k].anisotropy = 8; }
  });
  // 그늘 자료의 순서: 왼손 모양마다(살, 손톱), 오른손 모양마다(살, 손톱)
  for (const side of [true, false]) { const S = skins.filter((s) => s.left === side).sort((p, q) => p.nail - q.nail), T = S.reduce((p, s) => p + s.n, 0), base = side ? 0 : D.left.length * D.nL, names = side ? D.left : D.right; let off = 0; for (const s of S) { s.ao = Object.fromEntries(names.map((k, i) => [k, shade.subarray(base + i * T + off, base + i * T + off + s.n)])); off += s.n; } }

  // 클립이 움직이는 노드의 목록. 클립을 t초 자리에 두는 것이 pose()다
  const mixer = new THREE.AnimationMixer(root), tracks = new Map();
  for (const c of G.animations) for (const t of c.tracks) { const { nodeName, propertyName } = THREE.PropertyBinding.parseTrackName(t.name), o = THREE.PropertyBinding.findNode(root, nodeName); if (o) tracks.set(o.uuid + propertyName, [o, propertyName]); }
  const list = [...tracks.values()], read = () => list.map(([o, p]) => (p === "morphTargetInfluences" ? Float32Array.from(o[p]) : o[p].clone()));
  const CLIP = Object.fromEntries(G.animations.map((c, i) => [c.name, Object.assign(c, { extras: G.parser.json.animations[i].extras || {} })])); let on = null;
  const pose = (name, t) => { const c = CLIP[name], a = mixer.clipAction(c); if (on !== name) { mixer.stopAllAction(); a.play(); on = name; } a.time = Math.min(c.duration - 1e-4, Math.max(0, t)); mixer.update(0); };
  const bow = nodes.BowStroke, E = new THREE.Vector3(...bow.userData.bow_direction), tmp = new THREE.Vector3();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.01085, 0.00055, 10, 64), new THREE.MeshBasicMaterial({ color: 0xffcf3f, toneMapped: false })); ring.rotation.x = Math.PI / 2; ring.visible = false; scene.add(ring);
  let cur = null, raf = 0, moving = 0, flying = 0, looking = "tips", dirty = true, labels = true, marked = true, lift = 0, want = 0, lifting = 0, lost = false, settleGlide = null;   // lift: 손끝 보기가 손을 따라 내려간 높이(m), want: 가려는 높이
  const stopGlide = () => {
    if (moving) { cancelAnimationFrame(moving); moving = 0; }
    if (settleGlide) { const done = settleGlide; settleGlide = null; done(false); }
  };
  // 살의 그늘: 지금 섞인 모양의 비율대로 섞는다
  const shadeNow = () => { for (const s of skins) { const d = s.o.morphTargetDictionary, w0 = (k) => s.o.morphTargetInfluences[d["shape_" + k]] || 0, NEW = s.left ? Object.keys(D.mix).filter((k) => w0(k) > 0.004) : [], W = Object.keys(s.ao).map((k) => [k, w0(k) - NEW.reduce((p, n) => p + w0(n) * (D.mix[n][k] || 0), 0)]).filter((x) => x[1] > 0.004), sig = W.map((x) => x[0] + x[1].toFixed(2)).join(); if (s.sig === sig) continue; s.sig = sig; const T = W.reduce((p, x) => p + x[1], 0) || 1, a = s.a, L = W.map(([k, w]) => [s.ao[k], w / T / 255]); if (L.length === 1) { const [A, w] = L[0]; for (let i = 0; i < s.n; i++) a[i * 2] = A[i] * w; } else for (let i = 0; i < s.n; i++) { let v = 0; for (const [A, w] of L) v += A[i] * w; a[i * 2] = v; } s.o.geometry.attributes._shade.needsUpdate = true; } };
  const put = (from, to, w) => { list.forEach(([o, p], i) => { const A = from[i], B = to[i]; if (p === "morphTargetInfluences") { const m = o[p]; for (let k = 0; k < m.length; k++) m[k] = A[k] + (B[k] - A[k]) * w; } else if (p === "quaternion") o[p].slerpQuaternions(A, B, w); else o[p].lerpVectors(A, B, w); }); shadeNow(); dirty = true; ask(); };
  const paint = () => { for (const [n, o] of Object.entries(str)) { const on = marked && cur && n === (cur.line === "유" ? "String_Yu" : "String_Jung"); const yu = n === "String_Yu"; o.material.color.setRGB(...(on ? (yu ? [1, 0.42, 0.01] : [0.01, 0.2, 0.9]) : [0.9, 0.84, 0.7])); o.material.emissive.setRGB(...(on ? (yu ? [0.5, 0.14, 0] : [0, 0.07, 0.42]) : [0, 0, 0])); } };
  canvas.addEventListener("wheel", (e) => { if (!e.ctrlKey && !e.metaKey) e.stopImmediatePropagation(); }, { capture: true }); // 휠은 화면을 내리는 데 쓴다. 확대는 두 손가락이나 Ctrl+휠
  const ctl = new OrbitControls(cam, canvas); canvas.style.touchAction = "pan-y"; ctl.enablePan = false; ctl.minDistance = 0.2; ctl.maxDistance = 3.2; ctl.addEventListener("start", () => { if (flying) { cancelAnimationFrame(flying); flying = 0; ask(); } }); ctl.addEventListener("change", () => { dirty = true; ask(); });
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
  const lamps = () => {
    cam.updateMatrixWorld(); cam.matrixWorld.extractBasis(X, Y, Z); const T = ctl.target, r = Math.min(0.42, Math.max(0.16, cam.userData.span * 0.62));
    key.target.position.copy(T); key.position.copy(T).addScaledVector(X, -0.62).addScaledVector(Y, 0.86).addScaledVector(Z, 0.7); rim.target.position.copy(T); rim.position.copy(T).addScaledVector(X, 0.5).addScaledVector(Y, 0.6).addScaledVector(Z, -0.9);
    const c = key.shadow.camera; if (c.right !== r) { Object.assign(c, { left: -r, right: r, top: r, bottom: -r, near: 0.3, far: 2.4 }); c.updateProjectionMatrix(); } scene.environmentRotation.set(0, Math.atan2(Z.x, Z.z) + Math.PI, 0); renderer.shadowMap.needsUpdate = true; // 둘레의 빛도 보는 쪽을 따라 돈다
  };
  const place = () => { // 손가락과 줄의 이름표
    const w = canvas.clientWidth, h = canvas.clientHeight; for (const el of tags.children) el.hidden = true; if (!labels || !cur || flying) return;
    const seen = []; const pin = (name, p, dx, dy) => { const el = tags.querySelector(`[data-t="${name}"]`); if (!el) return; tmp.copy(p).project(cam); if (Math.abs(tmp.x) > 0.97 || Math.abs(tmp.y) > 0.94 || tmp.z > 1) return; let x = (tmp.x * 0.5 + 0.5) * w + dx, y = (0.5 - tmp.y * 0.5) * h + dy; for (const q of seen) if (Math.abs(q[0] - x) < 54 && Math.abs(q[1] - y) < 21) y = q[1] + 21; seen.push([x, y]); el.hidden = false; el.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`; };
    const away = cam.position.z < 0 ? -1 : 1, close = cam.userData.span < 0.4; for (const f of D.shapes[cur.shape].fingers) { const b = nodes[TIP[f]] || nodes[TIP[f].replace(/-/g, "")]; if (b) pin(f, b.getWorldPosition(new THREE.Vector3()), away * (close ? 46 : 28), 0); }
  };
  const draw = () => { raf = 0; if (lost) return; if (dirty) { root.updateMatrixWorld(true); lamps(); dirty = false; } renderer.render(scene, cam); place(); }, ask = () => { if (lost) return; raf ||= requestAnimationFrame(draw); };
  const fit = () => { if (lost) return; const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(w, h, false); cam.aspect = w / h; const s = cam.userData.span || 0.74, d = cam.position.distanceTo(ctl.target) || 1, k = cam.userData.d0 || d; cam.fov = 2 * Math.atan(Math.max(s / 2 / k / cam.aspect, s * 0.27 / k)) * 180 / Math.PI; cam.updateProjectionMatrix(); dirty = true; ask(); };
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    lost = true;
    stopGlide();
    if (flying) { cancelAnimationFrame(flying); flying = 0; }
    if (lifting) { cancelAnimationFrame(lifting); lifting = 0; }
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    onContextLost?.();
  });
  canvas.addEventListener("webglcontextrestored", () => {
    lost = false;
    const prevEnv = scene.environment;
    scene.environment = studio(renderer);
    prevEnv?.dispose();
    dirty = true;
    fit();
    onContextRestored?.();
  });
  // 카메라와 보는 점을 같은 만큼 위아래로 옮긴다(돌려 본 각도는 그대로)
  const liftTo = (y, ms) => {
    cancelAnimationFrame(lifting); lifting = 0; const from = lift, set = (w) => { const d = from + (y - from) * w - lift; if (!d) return; lift += d; cam.position.y += d; ctl.target.y += d; ctl.update(); dirty = true; ask(); };
    if (ms <= 0) return set(1); const t0 = performance.now(), step = (now) => { const w = Math.min(1, (now - t0) / ms); lifting = w < 1 ? requestAnimationFrame(step) : 0; set(ease(w)); }; lifting = requestAnimationFrame(step);
  };
  const api = {
    D, cam, ctl, fit, ask, renderer, stop: stopGlide,
    // 손끝 보기에서 화면을 y(m)만큼 올리거나(+) 내린다(-). 다른 보기에서는 값만 기억한다
    follow(y, ms = 220) { if (y === want) return; want = y; if (looking !== "tips") return; if (flying) return api.view(looking, ms); liftTo(want, ms); },
    // 클립을 t초 자리에 둔다. n은 지금 켜는 음(줄 표시와 손가락 이름에 쓴다)
    at(name, t, n) { stopGlide(); pose(name, t); if (n && n !== cur) { cur = n; paint(); } shadeNow(); dirty = true; ask(); },
    // 두 클립의 자세를 w(0~1)만큼 섞어 둔다. a 클립의 ta초 자세에서 b 클립의 tb초 자세로. n은 지금 켜는 음
    mix(a, ta, b, tb, w, n) {
      stopGlide(); pose(a, ta); const from = read(); pose(b, tb); const to = read();
      mixer.stopAllAction(); on = null;
      if (n && n !== cur) { cur = n; paint(); }
      put(from, to, w);
    },
    // 지금 자세에서 클립의 t초 자리로 부드럽게 옮긴다
    glide(name, t, n, ms = 220) {
      stopGlide(); const from = read(); on = null; pose(name, t); const to = read(); mixer.stopAllAction(); on = null; if (n) { cur = n; paint(); }
      if (ms <= 0) { put(from, to, 1); return Promise.resolve(true); } put(from, to, 0); const t0 = performance.now();
      return new Promise((resolve) => { settleGlide = resolve; const step = (now) => { const w = Math.min(1, (now - t0) / ms); if (w >= 1) { moving = 0; const done = settleGlide; settleGlide = null; put(from, to, 1); done?.(true); return; } moving = requestAnimationFrame(step); put(from, to, ease(w)); }; moving = requestAnimationFrame(step); });
    },
    bowAt: () => bow.position.dot(E), clip: (name) => CLIP[name],
    view(name, ms = 500) {
      looking = name; cancelAnimationFrame(lifting); lifting = 0; lift = name === "tips" ? want : 0; const [E0, T0, sp] = VIEWS[name], e = new THREE.Vector3(...E0), t = new THREE.Vector3(...T0); e.y += lift; t.y += lift; const d1 = e.distanceTo(t); cancelAnimationFrame(flying); flying = 0;
      if (ms <= 0) { cam.position.copy(e); ctl.target.copy(t); Object.assign(cam.userData, { span: sp, d0: d1 }); fit(); ctl.update(); return; }
      const a = new THREE.Spherical().setFromVector3(cam.position.clone().sub(ctl.target)), b = new THREE.Spherical().setFromVector3(e.clone().sub(t)), t1 = ctl.target.clone(), sp0 = cam.userData.span, k0 = cam.userData.d0; let dth = b.theta - a.theta; dth = Math.atan2(Math.sin(dth), Math.cos(dth)); const s = new THREE.Spherical(), t0 = performance.now();
      const step = (now) => { const w = ease(Math.min(1, (now - t0) / ms)); flying = w < 1 ? requestAnimationFrame(step) : 0; s.set(a.radius + (b.radius - a.radius) * w, a.phi + (b.phi - a.phi) * w, a.theta + dth * w); ctl.target.lerpVectors(t1, t, w); cam.position.setFromSpherical(s).add(ctl.target); Object.assign(cam.userData, { span: sp0 + (sp - sp0) * w, d0: k0 + (d1 - k0) * w }); fit(); ctl.update(); }; flying = requestAnimationFrame(step);
    },
    show({ names = labels, line = marked } = {}) { labels = names; marked = line; paint(); ask(); },
    // 고리를 지금 자세의 식지 끝 높이에 둔다. 1번 자리의 식지 음을 둔 뒤 한 번 부른다
    mark(off) { root.updateMatrixWorld(true); const b = nodes[TIP.식지] || nodes[TIP.식지.replace(/-/g, "")]; ring.position.set(0, b.getWorldPosition(new THREE.Vector3()).y + (off || 0), 0); ring.visible = true; dirty = true; ask(); return ring.position.y; },
    tipY(f = "식지") { root.updateMatrixWorld(true); const b = nodes[TIP[f]] || nodes[TIP[f].replace(/-/g, "")]; return b.getWorldPosition(new THREE.Vector3()).y; },
    // 검사용: 살과 줄의 정점(mm)
    verts(prefix) { const o_ = [], v = new THREE.Vector3(); root.updateMatrixWorld(true); root.traverse((o) => { if (!o.isMesh || !(o.name.startsWith(prefix) || o.parent.name.startsWith(prefix))) return; if (o.isSkinnedMesh) o.skeleton.update(); for (let i = 0; i < o.geometry.attributes.position.count; i++) { o.getVertexPosition(i, v); v.applyMatrix4(o.matrixWorld); o_.push(v.x * 1000, v.y * 1000, v.z * 1000); } }); return o_; },
  };
  new ResizeObserver(fit).observe(canvas); return api;
}
