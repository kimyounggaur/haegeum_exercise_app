// 공용 손 v1의 피부 재질(three.js r170). 앞서 만든 하모니카·미니하프 화면의 코드를 줄여 쓴다.
// 정점 값 _shade: x = 그늘(0 가림 ~ 1 열림), y = 손목에서 팔꿈치 쪽 거리 / 0.3m. ORM 그림: R 그늘, G 거칠기
import * as THREE from "../vendor/three.module.min.js";
const softShadow = THREE.ShaderChunk.shadowmap_pars_fragment.replace(/shadow = texture2DCompare\( shadowMap, shadowCoord\.xy, shadowCoord\.z \);/g, `{
    float turn = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), sum = 0.0;
    for (int i = 0; i < 16; i++) { float r = sqrt((float(i) + 0.5) / 16.0), t = float(i) * 2.399963 + turn; sum += texture2DCompare(shadowMap, shadowCoord.xy + shadowRadius * r * vec2(cos(t), sin(t)), shadowCoord.z); }
    shadow = sum / 16.0; }`);
export function plain(m) { m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <shadowmap_pars_fragment>", softShadow); }; m.customProgramCacheKey = () => "plain"; return m; }
export function skinMaterial(src) {
  const m = new THREE.MeshPhysicalMaterial({ map: src.map, normalMap: src.normalMap, normalScale: new THREE.Vector2(1.1, -1.1), roughness: 1, metalness: 0, clearcoat: 0.12, clearcoatRoughness: 0.4, transparent: true });
  const uni = { uWrap: { value: new THREE.Vector3(0.36, 0.17, 0.11) }, uFade: { value: new THREE.Vector2(0.16, 0.252) }, uOrt: { value: src.ort } }, chunk = THREE.ShaderChunk;
  for (const t of [src.map, src.normalMap, src.ort]) t.anisotropy = 8;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\n attribute vec2 _shade; varying float vAo, vAlong;").replace("#include <begin_vertex>", "#include <begin_vertex>\n vAo = _shade.x; vAlong = _shade.y * 0.3;");
    const direct = chunk.lights_physical_pars_fragment.replace(/reflectedLight\.directDiffuse \+= irradiance \* BRDF_Lambert\( material\.diffuseColor \);\s*\}/, `
      float nA = dot(geometryNormal, directLight.direction), nB = dot(gSoftN, directLight.direction);
      vec3 nl = vec3(mix(nA, nB, 0.92), mix(nA, nB, 0.55), mix(nA, nB, 0.12)), dw = clamp((nl + uWrap) / (1.0 + uWrap), 0.0, 1.0);
      reflectedLight.directDiffuse += dw * dw * (vec3(1.0) + 0.35 * uWrap) * directLight.color * BRDF_Lambert( material.diffuseColor );
    }`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\n uniform vec3 uWrap; uniform sampler2D uOrt; uniform vec2 uFade; varying float vAo, vAlong; vec3 gSoftN; vec3 gOrt;")
      .replace("#include <map_fragment>", "gOrt = texture2D(uOrt, vMapUv).rgb; diffuseColor.rgb = texture2D(map, vMapUv).rgb; diffuseColor.a = 1.0 - smoothstep(uFade.x, uFade.y, vAlong);")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = clamp(gOrt.g, 0.2, 1.0);")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        vec3 eye = normalize(vViewPosition); normal = normalize(mix(normal, nonPerturbedNormal, 0.75 * (1.0 - smoothstep(0.1, 0.5, dot(nonPerturbedNormal, eye))))); normal = normalize(normal + eye * max(0.0, 0.1 - dot(normal, eye)));
        gSoftN = normalize(mix(nonPerturbedNormal, normal, 0.28));`)
      .replace("#include <clearcoat_normal_fragment_maps>", "clearcoatNormal = normalize(mix(nonPerturbedNormal, normal, 0.6));")
      .replace("#include <lights_physical_pars_fragment>", direct).replace("#include <shadowmap_pars_fragment>", softShadow)
      .replace("#include <lights_fragment_begin>", chunk.lights_fragment_begin.replace(/directLight\.color \*= \( directLight\.visible && receiveShadow \) \? (getShadow\([^;]*\)) : 1\.0;/, "directLight.color *= ( directLight.visible && receiveShadow ) ? pow( vec3( $1 ), vec3( 0.55, 0.95, 1.15 ) ) : vec3( 1.0 );"))
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>
        float occ = clamp(vAo * 1.18, 0.0, 1.0) * mix(1.0, gOrt.r, 0.8); vec3 sha = pow(vec3(occ), vec3(0.72, 1.0, 1.16)); float gloss = clamp(occ * occ * 1.1, 0.0, 1.0);
        reflectedLight.indirectDiffuse *= sha; reflectedLight.directDiffuse *= mix(vec3(1.0), sha, 0.35);
        reflectedLight.indirectSpecular *= gloss; reflectedLight.directSpecular *= mix(1.0, gloss, 0.5);
        clearcoatSpecularIndirect *= gloss; clearcoatSpecularDirect *= mix(1.0, gloss, 0.5);`);
  };
  m.customProgramCacheKey = () => "skin"; return m;
}
export function studio(renderer) {
  const s = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer), c = document.createElement("canvas"); c.width = 4; c.height = 256;
  const x = c.getContext("2d"), g = x.createLinearGradient(0, 0, 0, 256);
  for (const [p, v] of [[0, "#eef0f2"], [0.25, "#cfd0d2"], [0.5, "#8f8d8b"], [0.75, "#6d6967"], [1, "#7c7672"]]) g.addColorStop(p, v); x.fillStyle = g; x.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 32), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide })));
  const panel = (w, h, color, power, at) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide })); m.position.set(...at); m.lookAt(0, 0, 0); s.add(m); };
  panel(7, 6, 0xfff6ec, 4.6, [6, 7, -6]); panel(3, 7, 0xe6efff, 2.0, [-9, 3, -2]); panel(6, 5, 0xffffff, 2.4, [3, 6, 8]); panel(5, 5, 0xffffff, 1.0, [0, 1.5, -11]);
  const e = pm.fromScene(s, 0.02).texture; pm.dispose(); return e;
}
