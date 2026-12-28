// 진짜 같은 햄스터. 모양은 거리 함수로 빚고, 털은 얇은 껍질 여러 겹에 가닥 무늬를 그려 만든다. 그림 파일은 쓰지 않는다
// makeHamster(n) → { group, update(dt, 상태), ... }.  앞 +z, 위 +y, 몸길이 약 1.2, 발바닥 y=0
import * as THREE from 'three';
import { makeRider } from './rider.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x) };
// ---------- 뼈: [부모, 자리] ----------
const BONE = { hips: [null, 0, .27, -.2], chest: ['hips', 0, .29, .1], head: ['chest', 0, .35, .33], cheekL: ['head', .1, .3, .4], cheekR: ['head', -.1, .3, .4],
  armL: ['chest', .125, .19, .23], armR: ['chest', -.125, .19, .23], handL: ['armL', .125, .06, .27], handR: ['armR', -.125, .06, .27],
  legL: ['hips', .17, .17, -.25], legR: ['hips', -.17, .17, -.25], footL: ['legL', .18, .05, -.24], footR: ['legR', -.18, .05, -.24] };
const NAMES = Object.keys(BONE), at = n => V(...BONE[n].slice(1));
// ---------- 몸 모양 ----------
const ell = (b, x, y, z, rx, ry, rz, k = .07) => ({ b, k, d: (p) => { const a = (p.x - x) / rx, c = (p.y - y) / ry, e = (p.z - z) / rz, m = Math.hypot(a, c, e), g = Math.hypot(a / rx, c / ry, e / rz); return g < 1e-6 ? -Math.min(rx, ry, rz) : m * (m - 1) / g } });
const cap = (b, A, B, r1, r2, k = .04) => ({ b, k, d: p => { const bx = B[0] - A[0], by = B[1] - A[1], bz = B[2] - A[2], h = clamp(((p.x - A[0]) * bx + (p.y - A[1]) * by + (p.z - A[2]) * bz) / (bx * bx + by * by + bz * bz)); return Math.hypot(p.x - A[0] - bx * h, p.y - A[1] - by * h, p.z - A[2] - bz * h) - lerp(r1, r2, h) } });
const both = f => [f(1), f(-1)], side = s => s > 0 ? 'L' : 'R';
const BODY = [
  ell('hips', 0, .3, -.23, .285, .272, .28), ell('hips', 0, .28, -.02, .272, .25, .27, .12), ell('chest', 0, .285, .15, .226, .236, .2, .11),
  ell('head', 0, .36, .365, .182, .163, .17, .09), ...both(s => ell('cheek' + side(s), s * .098, .3, .385, .108, .098, .118, .07)),
  ell('head', 0, .318, .515, .078, .064, .085, .07), ...both(s => ell('head', s * .03, .303, .565, .036, .032, .034, .025)), ell('head', 0, .262, .5, .042, .026, .055, .035), ell('head', 0, .335, .575, .022, .018, .028, .025),
  ...both(s => ell('leg' + side(s), s * .2, .165, -.235, .1, .15, .165, .06)), ...both(s => cap('arm' + side(s), [s * .122, .19, .21], [s * .128, .062, .258], .075, .036, .06)),
];
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25 };
const EYE = [.112, .385, .468], SOCKET = s => p => Math.hypot(p.x - s * EYE[0] * 1.1, p.y - EYE[1], p.z - EYE[2] * 1.01) - .037;
const body = p => { let d = 9; for (const q of BODY) d = smin(d, q.d(p), q.k); for (const s of [1, -1]) { const e = -SOCKET(s)(p); const h = Math.max(.02 - Math.abs(d - e), 0) / .02; d = Math.max(d, e) + h * h * .005 } return d };
// 거리 함수 → 매끈한 그물 (surface nets)
function net(f, lo, hi, s) {
  const n = lo.map((a, i) => Math.ceil((hi[i] - a) / s) + 1), [X, Y, Z] = n, val = new Float32Array(X * Y * Z), id = (x, y, z) => x + X * (y + Y * z), p = V(), pos = [], idx = [], vert = new Int32Array(X * Y * Z).fill(-1);
  for (let z = 0; z < Z; z++) for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) val[id(x, y, z)] = f(p.set(lo[0] + x * s, lo[1] + y * s, lo[2] + z * s));
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let z = 0; z < Z - 1; z++) for (let y = 0; y < Y - 1; y++) for (let x = 0; x < X - 1; x++) {
    const v = [...Array(8)].map((_, i) => val[id(x + (i & 1), y + (i >> 1 & 1), z + (i >> 2))]); let c = 0, a = [0, 0, 0];
    for (const [i, j] of E) if (v[i] < 0 !== v[j] < 0) { const t = v[i] / (v[i] - v[j]); c++; for (let k = 0; k < 3; k++) a[k] += lerp(i >> k & 1, j >> k & 1, t) }
    if (c) { vert[id(x, y, z)] = pos.length / 3; pos.push(lo[0] + (x + a[0] / c) * s, lo[1] + (y + a[1] / c) * s, lo[2] + (z + a[2] / c) * s) }
  }
  const quad = (a, b, c, d, flip) => flip ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c);
  for (let z = 1; z < Z - 1; z++) for (let y = 1; y < Y - 1; y++) for (let x = 1; x < X - 1; x++) {
    const o = val[id(x, y, z)] < 0, g = (a, b, c) => vert[id(x - a, y - b, z - c)];
    if (o !== val[id(x + 1, y, z)] < 0) quad(g(0, 1, 1), g(0, 0, 1), g(0, 1, 0), g(0, 0, 0), !o);
    if (o !== val[id(x, y + 1, z)] < 0) quad(g(1, 0, 1), g(1, 0, 0), g(0, 0, 1), g(0, 0, 0), !o);
    if (o !== val[id(x, y, z + 1)] < 0) quad(g(1, 1, 0), g(0, 1, 0), g(1, 0, 0), g(0, 0, 0), !o);
  }
  const N = [], e = .004, q = V(), grad = p => { const g = V(f(q.set(p.x + e, p.y, p.z)) - f(q.set(p.x - e, p.y, p.z)), f(q.set(p.x, p.y + e, p.z)) - f(q.set(p.x, p.y - e, p.z)), f(q.set(p.x, p.y, p.z + e)) - f(q.set(p.x, p.y, p.z - e))); return g.normalize() };
  for (let i = 0; i < pos.length; i += 3) { p.fromArray(pos, i); for (let k = 0; k < 2; k++) p.addScaledVector(grad(p.clone()), -f(p)); p.toArray(pos, i); grad(p.clone()).toArray(N, i) }
  return { pos, N, idx };
}
// ---------- 품종 여섯. color 는 안장과 옷 색 ----------
const C = h => new THREE.Color(h), mix = (a, b, t) => a.clone().lerp(b, clamp(t));
export const BREED = [
  { name: '골든', back: C('#94582c'), side: C('#bd8148'), belly: C('#f3e7d6'), root: C('#4b4038'), tick: .75, ear: C('#8d6f62'), color: '#e23b3b', size: 1.04 },
  { name: '정글리안', back: C('#6d6259'), side: C('#978a7c'), belly: C('#f4f0ea'), root: C('#3a3634'), tick: .8, stripe: C('#231f1e'), ear: C('#5e5450'), color: '#2f7fe0' },
  { name: '푸딩', back: C('#e0a75c'), side: C('#efc78a'), belly: C('#fdf5e6'), root: C('#a98a63'), tick: .12, stripe: C('#c4853c'), ear: C('#d9a58c'), color: '#8a4fd0' },
  { name: '화이트 펄', back: C('#e9e6e1'), side: C('#f5f3ef'), belly: C('#ffffff'), root: C('#b9b4ae'), tick: .22, stripe: C('#a49f9b'), ear: C('#cfa79c'), color: '#2fae6a' },
  { name: '로보로브스키', back: C('#a87d4e'), side: C('#c9a274'), belly: C('#fffdf8'), root: C('#6a5a48'), tick: .5, ear: C('#a98873'), color: '#ff8420', size: .88 },
  { name: '블랙', back: C('#1f1a18'), side: C('#2b2522'), belly: C('#3a332f'), root: C('#0f0c0b'), tick: 0, ear: C('#3a2f2c'), color: '#ffc52e' },
];
const wob = (x, y, z) => Math.sin(x * 23 + y * 11) * .5 + Math.sin(z * 19 - y * 17 + 1.3) * .5;
function coat(b, n, p, N) {                                        // 자리마다 털 색
  const j = wob(p.x, p.y, p.z) * .02, ax = Math.abs(p.x), head = p.z > .28;
  let c = mix(b.side, b.back, smooth(.3, .5, p.y + j));
  if (b.stripe) c = mix(c, b.stripe, (1 - smooth(.012, .042 + j * .6, ax)) * smooth(.42, .5, p.y) * (1 - smooth(.42, .5, p.z)) * (n === 1 ? .95 : .7));
  c = mix(c, b.belly, 1 - smooth(.15, .24, p.y + j * 1.6 + (n === 1 ? Math.max(0, Math.sin(p.z * 9 + 1)) * -.04 : 0)));
  if (head) {
    c = mix(c, b.belly, 1 - smooth(.27, .315, p.y + j));                                       // 턱과 볼 아래
    c = mix(c, b.belly, smooth(.5, .56, p.z) * [.75, .9, .9, .9, 1, .25][n]);                           // 주둥이
    if (n === 0) { const f = smooth(.0, .035, .04 - Math.hypot((p.y - .3) * 1, (p.z - .27) * .55) + .02); c = mix(c, C('#3b2a22'), f * smooth(.1, .14, ax) * .85); c = mix(c, b.belly, smooth(.0, .02, .03 - Math.abs(p.z - .36 - (p.y - .3) * .4)) * smooth(.12, .15, ax) * (1 - smooth(.3, .36, p.y)) * .9) }
    if (n > 1 && n < 5) c = mix(c, b.belly, (1 - smooth(n === 4 ? .03 : .02, n === 4 ? .07 : .05, Math.hypot(ax - .08, p.y - .445, (p.z - .44) * .7))) * (n === 4 ? 1 : .8));   // 눈썹
  }
  if (n === 5) c = mix(c, C('#f1ebe4'), (1 - smooth(.05, .09, Math.hypot(ax, (p.y - .17) * .7, (p.z - .33) * .6))) * .95);   // 가슴의 흰 무늬
  return c;
}
const eyeGap = p => Math.min(...[1, -1].map(s => Math.hypot(p.x - s * EYE[0], p.y - EYE[1], p.z - EYE[2])));
function furLen(p) {                                               // 자리마다 털 길이
  let l = .062; l = lerp(l, .03, smooth(.22, .42, p.z)); l = lerp(l, .012, smooth(.46, .57, p.z)); l *= lerp(.8, 1, smooth(.05, .16, p.y)); l *= smooth(.036, .075, eyeGap(p)) * .92 + .08;
  l *= smooth(.008, .03, Math.hypot(p.x, p.y - .342, p.z - .6)); const ax = Math.abs(p.x); return l * smooth(.03, .085, Math.min(Math.hypot(ax - .128, p.y - .035, p.z - .262), Math.hypot(ax - .2, p.y - .0, p.z + .2)));
}
// 옷이 덮는 자리: 0보다 크면 옷 안쪽 (가장자리에서 떨어진 거리). 목과 엉덩이 끝에서 끝나고, 앞발은 소매, 뒷다리는 구멍
const worn = p => { const ax = Math.abs(p.x), leg = (Math.hypot((ax - .215) / .125, (p.y - .12) / .17, (p.z + .235) / .165) - 1) * .13; return Math.min(.235 - (p.y - .3) * .42 - p.z, p.z + .4, p.y - .088, leg) };
let shape;
function getShape() {                                              // 모양은 한 번만 만들어 넷이 같이 쓴다
  if (shape) return shape;
  const { pos, N, idx } = net(body, [-.37, -.07, -.6], [.37, .63, .66], .021), n = pos.length / 3, comb = [], len = [], cut = [], si = [], sw = [], p = V(), m = V(), t = V();
  for (let i = 0; i < n; i++) {
    p.fromArray(pos, i * 3); m.fromArray(N, i * 3);
    t.set(p.x * .5, -.42 + (p.z > .3 ? .32 : 0), p.z > .3 ? -1 : -.85); if (p.z > .42) t.set(p.x * 3, (p.y - .33) * 2.4, -.8); t.addScaledVector(m, -t.dot(m)).normalize(); comb.push(t.x, t.y, t.z); cut.push(worn(p)); len.push(furLen(p));
    const w = {}; for (const q of BODY) w[q.b] = Math.max(w[q.b] || 0, Math.exp(-Math.max(q.d(p), -.01) * 34)); const a = Object.entries(w).sort((x, y) => y[1] - x[1]).slice(0, 4), s = a.reduce((x, y) => x + y[1], 0); while (a.length < 4) a.push(['hips', 0]);
    for (const [b, v] of a) { si.push(NAMES.indexOf(b)); sw.push(v / s) }
  }
  const cidx = [], cpos = pos.map((v, i) => v + N[i] * lerp(.01, .036, smooth(0, .03, cut[i / 3 | 0]))); for (let i = 0; i < idx.length; i += 3) if (Math.max(cut[idx[i]], cut[idx[i + 1]], cut[idx[i + 2]]) > 0) cidx.push(idx[i], idx[i + 1], idx[i + 2]);
  return shape = { pos, N, idx, comb, len, tuck: len.map((l, i) => l * smooth(.012, -.006, cut[i])), cut, cidx, cpos, si, sw, n };
}
// ---------- 털 가닥 무늬 (이어 붙는 그림): R 가닥 높이, G 가닥마다 다른 수, B·A 뭉치 쪽 방향 ----------
let strand;
function getStrand() {
  if (strand) return strand;
  const S = 512, G = 118, K = 26, d = new Uint8Array(S * S * 4), R = (() => { let s = 7; return () => (s = s * 16807 % 2147483647) / 2147483647 })(), cell = [...Array(G * G)].map(() => [R(), R(), .45 + R() * .55, R()]), knot = [...Array(K * K)].map(() => [R(), R()]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const near = (g, a) => { const u = x / S * g, v = y / S * g, i = u | 0, j = v | 0; let best = 9, o; for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) { const q = a[(i + c + g) % g + (j + b + g) % g * g], dx = i + c + q[0] - u, dy = j + b + q[1] - v, e = dx * dx + dy * dy; if (e < best) { best = e; o = [q, dx, dy] } } return [best, ...o] };
    const [e, q] = near(G, cell), [, , kx, ky] = near(K, knot), i = (x + y * S) * 4;
    d[i] = 255 * q[2] * clamp(1 - e * 1.9); d[i + 1] = 255 * q[3]; d[i + 2] = 127.5 + kx * 90; d[i + 3] = 127.5 + ky * 90;
  }
  strand = new THREE.DataTexture(d, S, S); strand.wrapS = strand.wrapT = THREE.RepeatWrapping; strand.magFilter = THREE.LinearFilter; strand.minFilter = THREE.LinearMipmapLinearFilter; strand.generateMipmaps = true; strand.anisotropy = 8; strand.needsUpdate = true; return strand;
}
export const SUN = { value: V(.45, .75, .35).normalize() };        // 무대에서 해 방향을 넣는다 (보는 쪽 좌표로 바꾸는 건 셰이더)
function furMaterial(layers, look, wind) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, alphaToCoverage: true, transparent: false }); m.userData.uN = { value: layers };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tStrand: { value: getStrand() }, uN: m.userData.uN, uRoot: { value: look.root }, uTick: { value: look.tick }, uWind: wind, uSun: SUN });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aComb;attribute float aLen;uniform float uN;uniform vec3 uWind;varying vec3 vRest,vRN,vComb;varying float vH,vL;')
      .replace('#include <project_vertex>', `vH=(float(gl_InstanceID)+1.)/uN;vRest=position;vRN=normal;vL=aLen;vec3 cb=(skinMatrix*vec4(aComb,0.)).xyz;
        vec3 lean=cb*1.15+uWind*.5;transformed+=(normalize(objectNormal)*vH*(1.-.38*vH)+lean*vH*vH*.78)*aLen;vComb=normalize(normalMatrix*(normalize(objectNormal)*(1.1-vH*.7)+lean*vH*1.6));\n#include <project_vertex>`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tStrand;uniform vec3 uRoot,uSun;uniform float uTick;varying vec3 vRest,vRN,vComb;varying float vH,vL;float gRnd;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 an=abs(vRN);vec2 uv=an.y>max(an.x,an.z)?vRest.xz:an.x>an.z?vRest.zy+.37:vRest.xy+.71;uv*=2.35;
        vec2 k=texture2D(tStrand,uv).ba-.5;vec4 st=texture2D(tStrand,uv-k*vH*.021);gRnd=st.g;
        float edge=(st.r-vH*.86)/max(fwidth(st.r),.02)+.5;float far=smoothstep(1.8,4.6,length(fwidth(uv))*512.);if(far>0.)edge=mix(edge,(texture2D(tStrand,uv*.42).r*1.15+.32-vH*.86)*2.6,far);if(vL<.0035||edge<.02)discard;
        float tip=smoothstep(.1,.72,vH);vec3 col=diffuseColor.rgb;float pale=smoothstep(.3,.7,col.g);col*=.82+.36*st.g;col=mix(mix(mix(uRoot*col*1.9,uRoot,.35),col*.72,pale),col,tip);
        col=mix(col,col*.16,uTick*(1.-pale)*step(.7,st.g)*smoothstep(.55,.95,vH)*smoothstep(.24,.4,vRest.y));
        float cleft=smoothstep(.0075,.001,abs(vRest.x))*smoothstep(.575,.6,vRest.z)*smoothstep(.335,.325,vRest.y);col=mix(col,vec3(.16,.07,.06),cleft*.85);
        col*=mix(mix(.3,.62,pale),1.06,pow(vH,.75));diffuseColor.rgb=col;diffuseColor.a=clamp(edge,0.,1.);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nnormal=normalize(normal+vComb*.35+(vec3(gRnd,fract(gRnd*7.3),fract(gRnd*13.7))-.5)*.75);`)
      .replace('#include <opaque_fragment>', `vec3 L=normalize((viewMatrix*vec4(uSun,0.)).xyz),Vw=normalize(vViewPosition),T=normalize(vComb),H=normalize(L+Vw);
        float th=dot(T,H),sp=pow(max(0.,1.-th*th),34.),lit=smoothstep(-.25,.5,dot(normalize(vNormal),L));outgoingLight+=directionalLightColorX()*(sp*.16*lit*vH*(.4+gRnd)*mix(vec3(1.),diffuseColor.rgb*2.,.6));
        float rim=pow(1.-abs(dot(normalize(vNormal),Vw)),3.)*vH;outgoingLight+=diffuseColor.rgb*rim*(.5+1.7*max(0.,dot(-Vw,L)+.35));\n#include <opaque_fragment>`)
      .replace('void main() {', `vec3 directionalLightColorX(){\n#if NUM_DIR_LIGHTS>0\nreturn directionalLights[0].color;\n#else\nreturn vec3(1.);\n#endif\n}\nvoid main() {`);
  };
  m.customProgramCacheKey = () => 'fur'; return m;
}
// ---------- 옷: 캐릭터 색 니트. 가장자리는 크림색 단 ----------
function knit(color) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: .92 }); m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aCut;varying float vCut;varying vec3 vP;').replace('#include <project_vertex>', 'vCut=aCut;vP=position;\n#include <project_vertex>');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCut;varying vec3 vP;').replace('#include <color_fragment>', `#include <color_fragment>
      if(vCut<0.)discard;float hem=smoothstep(.026,.022,vCut);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.93,.84,.66),hem);float q=vP.z*330.,w=smoothstep(2.2,.6,fwidth(q)),a=atan(vP.x,vP.y-.28)*26.;diffuseColor.rgb*=mix(.93,.8+.24*abs(sin(q*.5+.9*abs(sin(a)))),w);`);
  }; m.customProgramCacheKey = () => 'knit'; return m;
}
// ---------- 맨살: 발, 귀, 코 ----------
const skin = (c, more = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: .55, clearcoat: .12, clearcoatRoughness: .5, sheen: .5, sheenColor: C('#ffb9a6'), sheenRoughness: .6, ...more });
let paws;
function getPaws() {
  if (paws) return paws;
  const make = (toes, long, w) => {
    const parts = [ell('', 0, .012, .0, w, .018, long * .55, .02)];
    for (let i = 0; i < toes; i++) { const u = (i / (toes - 1) - .5) * 2, x = u * w * 1.05, z = long * .5 + (1 - u * u) * .012; parts.push(cap('', [x * .75, .013, long * .2], [x, .016, z], .0085, .0075, .012), cap('', [x, .016, z], [x * 1.08, .008, z + .014], .0085, .0075, .008)) }
    const f = p => { let d = 9; for (const q of parts) d = smin(d, q.d(p), q.k); return d }, { pos, N, idx } = net(f, [-w * 1.6, -.02, -long * .8], [w * 1.6, .045, long * .8 + .03], .0062);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(idx);
    const claw = new THREE.ConeGeometry(.0034, .018, 6).rotateX(Math.PI / 2 + .35), tips = []; for (let i = 0; i < toes; i++) { const u = (i / (toes - 1) - .5) * 2; tips.push([u * w * 1.05 * 1.1, .009, long * .5 + (1 - u * u) * .012 + .026]) } return { g, claw, tips };
  };
  return paws = { hand: make(4, .06, .024), foot: make(5, .1, .03) };
}
function earShape() {                                              // 얇고 오목한 귀
  const U = 16, W = 14, pos = [], uv = [], idx = [];
  for (let i = 0; i <= U; i++) for (let j = 0; j <= W; j++) { const v = i / U, a = (j / W - .5) * 2, w = .074 * Math.pow(Math.max(0, Math.sin(Math.PI * (.2 + v * .8))), .5), x = a * w, cup = a * a * .034 * (1 - v * .45) - Math.sin(v * Math.PI) * .012; pos.push(x, v * .122, cup + v * v * .018); uv.push(j / W, v) }
  for (let i = 0; i < U; i++) for (let j = 0; j < W; j++) { const a = i * (W + 1) + j, b = a + W + 1; idx.push(a, a + 1, b, a + 1, b + 1, b) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function earPaint(c) {                                             // 안쪽은 분홍빛 살, 가장자리는 잔털
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d'), q = g.createRadialGradient(64, 78, 6, 64, 64, 74); q.addColorStop(0, '#c98a7c'); q.addColorStop(.55, '#d39a8b'); q.addColorStop(1, '#' + c.getHexString()); g.fillStyle = q; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1500; i++) { const x = Math.random() * 128, y = Math.random() * 128, r = Math.hypot(x - 64, y - 74) / 74; g.strokeStyle = `rgba(${r > .6 ? '60,42,36' : '255,235,225'},${.08 + r * .22})`; g.lineWidth = .8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (x - 64) * .06, y - 6 - Math.random() * 5); g.stroke() }
  g.strokeStyle = 'rgba(170,70,60,.25)'; for (let i = 0; i < 7; i++) { g.lineWidth = 1.1; g.beginPath(); g.moveTo(64 + (i - 3) * 5, 120); g.quadraticCurveTo(64 + (i - 3) * 9, 70, 64 + (i - 3) * 15, 24); g.stroke() }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; return t;
}
// ---------- 고삐: 주둥이 띠에서 이마를 지나 기수의 두 손까지 이어진 가죽 줄. 손을 들면 놓아서 안장 앞에 걸린다 ----------
const REIN = [[.1, .345, .548], [.064, .475, .53], [.044, .578, .4]];      // 머리뼈에 붙어 다니는 점: 띠의 고리, 눈 사이, 귀 사이
function makeRein(rider, group, head, hang) {
  const N = 44, K = 6, r = .0085, pos = new Float32Array(N * K * 3), nor = new Float32Array(N * K * 3), ix = [], g = new THREE.BufferGeometry(); for (let i = 0; i < N - 1; i++) for (let j = 0; j < K; j++) { const a = i * K + j, b = i * K + (j + 1) % K; ix.push(a, a + K, b, b, a + K, b + K) } g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(ix);
  const rope = new THREE.Mesh(g, rider.leather), band = hang('head', new THREE.Mesh(new THREE.TorusGeometry(.102, .0095, 8, 36), rider.leather), 0, .325, .538); band.scale.y = .82; band.rotation.x = .12; rope.castShadow = true; rope.frustumCulled = false; group.add(rope); for (const s of [1, -1]) { const o = new THREE.Mesh(new THREE.TorusGeometry(.016, .005, 6, 16), rider.brass); o.position.set(s * .103, .02, .006); o.rotation.y = Math.PI / 2; band.add(o) }
  const w = at('head'), on = REIN.map(q => V(...q).sub(w)), pt = [...Array(9)].map(() => V()), curve = new THREE.CatmullRomCurve3(pt, false, 'centripetal'), inv = new THREE.Matrix4(), P = V(), T = V(), A = V(), Q = V(), rest = V(), Y = V(.13, .9, .4).normalize();
  return () => {
    rope.visible = band.visible = rider.group.visible; if (!rope.visible) return; head.updateWorldMatrix(true, false); rider.palms.forEach(p => p.updateWorldMatrix(true, false)); rider.pom.updateWorldMatrix(true, false); inv.copy(group.matrixWorld).invert(); const local = (v, m) => v.applyMatrix4(m).applyMatrix4(inv), free = rider.arm.map(a => smooth(.15, .6, a.userData.up));
    [1, -1].forEach((s, k) => { on.forEach((q, i) => local(pt[k ? 8 - i : i].set(q.x * s, q.y, q.z), head.matrixWorld)); local(pt[k ? 5 : 3].set(0, 0, 0), rider.palms[k].matrixWorld).lerp(local(rest.set(s * .05, .03, .03), rider.pom.matrixWorld), free[k]) }); pt[4].copy(pt[3]).add(pt[5]).multiplyScalar(.5); pt[4].y -= .07 * (1 - Math.max(...free)); pt[4].z += .015;
    for (let i = 0; i < N; i++) { curve.getPoint(i / (N - 1), P); curve.getTangent(i / (N - 1), T); A.crossVectors(T, Y).normalize(); Q.crossVectors(T, A); for (let j = 0; j < K; j++) { const a = j / K * 6.283, c = Math.cos(a), d = Math.sin(a), o = (i * K + j) * 3; for (let e = 0; e < 3; e++) { const n = A.getComponent(e) * c + Q.getComponent(e) * d; nor[o + e] = n; pos[o + e] = P.getComponent(e) + n * r } } } g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
  };
}
// ---------- 한 마리 ----------
export function makeHamster(n, { layers = 30, pack = true } = {}) {
  const S = getShape(), look = BREED[n], group = new THREE.Group(), bones = NAMES.map(k => Object.assign(new THREE.Bone(), { name: k })), B = Object.fromEntries(NAMES.map((k, i) => [k, bones[i]]));
  for (const k of NAMES) { const [p] = BONE[k], w = at(k); B[k].position.copy(p ? w.sub(at(p)) : w); if (p) B[p].add(B[k]) } const rest = Object.fromEntries(NAMES.map(k => [k, B[k].position.clone()]));
  const col = [], naked = [], p = V(), m = V(), pink = C('#d99a8c'); for (let i = 0; i < S.n; i++) { p.fromArray(S.pos, i * 3); m.fromArray(S.N, i * 3); const c = coat(look, n, p, m), e = eyeGap(p); mix(c, C('#1b1210'), 1 - smooth(.04, .052, e)).toArray(col, i * 3); const u = mix(c.clone().lerp(look.root, .3 * (1 - c.g)).multiplyScalar(.7), pink, 1 - smooth(.004, .014, S.len[i])); mix(u, C('#140d0c'), 1 - smooth(.04, .056, e)).toArray(naked, i * 3) }
  const fill = (g, c) => { g.setIndex(S.idx); const f = (k, a, s) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); f('position', S.pos, 3); f('normal', S.N, 3); f('color', c, 3); f('skinWeight', S.sw, 4); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(S.si, 4)); return f };
  const g0 = new THREE.BufferGeometry(); fill(g0, naked); const g1 = new THREE.InstancedBufferGeometry(), f1 = fill(g1, col); f1('aComb', S.comb, 3); const bare = new THREE.Float32BufferAttribute(S.len, 1), tuck = new THREE.Float32BufferAttribute(S.tuck, 1); g1.instanceCount = layers;
  const wind = { value: V(0, 0, 0) }, base = new THREE.SkinnedMesh(g0, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85 })), fur = new THREE.SkinnedMesh(g1, furMaterial(layers, look, wind));
  const g2 = new THREE.BufferGeometry(); fill(g2, col); g2.setIndex(S.cidx); g2.setAttribute('position', new THREE.Float32BufferAttribute(S.cpos, 3)); g2.setAttribute('aCut', new THREE.Float32BufferAttribute(S.cut, 1)); const wear = new THREE.SkinnedMesh(g2, knit(look.color));
  const G = new THREE.Group(); G.scale.set(1.1, 1.04, .88).multiplyScalar(look.size || 1); base.add(B.hips); group.add(G); G.add(base, fur, wear); group.updateMatrixWorld(true); const sk = new THREE.Skeleton(bones); base.bind(sk); fur.bind(sk, base.bindMatrix); wear.bind(sk, base.bindMatrix); wear.castShadow = wear.receiveShadow = true; wear.frustumCulled = false; base.castShadow = true; base.receiveShadow = fur.receiveShadow = true; base.frustumCulled = fur.frustumCulled = false;
  const hang = (bone, o, x, y, z) => { const w = at(bone); o.position.set(x - w.x, y - w.y, z - w.z); B[bone].add(o); return o }, mesh = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = true; o.receiveShadow = true; return o };
  // 눈: 젖은 검은 구슬
  const wet = new THREE.MeshPhysicalMaterial({ color: '#0a0606', roughness: .12, clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: .8 }), lid = []; for (const s of [1, -1]) { const e = hang('head', mesh(new THREE.SphereGeometry(.0385, 28, 20), wet), s * EYE[0], EYE[1], EYE[2]); e.castShadow = false; lid.push(e) }
  // 코
  const nose = hang('head', new THREE.Group(), 0, .343, .601), nm = skin('#c98078', { roughness: .38, clearcoat: .4 }), nb = mesh(new THREE.SphereGeometry(1, 20, 14), nm); nb.scale.set(.0165, .0115, .0105); nose.add(nb); for (const s of [1, -1]) { const h = mesh(new THREE.SphereGeometry(.0036, 10, 8), new THREE.MeshStandardMaterial({ color: '#2a0f0d', roughness: .9 })); h.position.set(s * .0085, -.002, .0075); h.scale.set(1.2, .8, .7); nose.add(h) }
  // 귀
  const eg = earShape(), em = new THREE.MeshPhysicalMaterial({ map: earPaint(look.ear), side: THREE.DoubleSide, roughness: .8, emissive: C('#7a2a1c'), emissiveIntensity: .12, sheen: 1, sheenColor: look.side, sheenRoughness: .5 }), ears = [1, -1].map(s => { const o = hang('head', mesh(eg, em), s * .108, .468, .3); o.rotation.set(-.32, s * .5, -s * .5); return o });
  // 수염
  const wh = []; for (const s of [1, -1]) for (let i = 0; i < 13; i++) { const a = V(s * (.034 + (i % 3) * .009), .322 - (i / 13) * .04, .578 - (i % 4) * .012), l = .16 + (i * 37 % 10) * .011, d = V(s * (1.0 - (i % 4) * .08), .42 - i * .075, -.12 - (i % 3) * .22 + .12).normalize(); let q = a; for (let k = 1; k <= 7; k++) { const t = k / 7, e = a.clone().addScaledVector(d, l * t).add(V(0, -.05 * t * t, -.045 * t * t)); wh.push(q.x, q.y, q.z, e.x, e.y, e.z); q = e } }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wh, 3)); const wl = new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: n === 5 ? '#b9afa6' : '#fff8ee', transparent: true, opacity: .4, depthWrite: false })); hang('head', wl, 0, 0, 0);
  // 발
  const P = getPaws(), pm = skin(n === 1 ? '#d8a79b' : '#dc9a8c'), cm = new THREE.MeshStandardMaterial({ color: '#e9d8c8', roughness: .4 }); for (const [k, q, dz] of [['handL', P.hand, .012], ['handR', P.hand, .012], ['footL', P.foot, .02], ['footR', P.foot, .02]]) { const o = mesh(q.g, pm), s = k.endsWith('L') ? 1 : -1, w = at(k); hang(k, o, w.x, .0, w.z + dz); o.rotation.y = s * .16; if (q === P.hand) { const arm = mesh(new THREE.CapsuleGeometry(.021, .03, 4, 12), pm); arm.position.set(0, .03, -.006); arm.rotation.x = .12; o.add(arm) } for (const t of q.tips) { const c = new THREE.Mesh(q.claw, cm); c.position.set(...t); o.add(c) } }
  const tail = hang('hips', mesh(new THREE.CapsuleGeometry(.013, .035, 4, 10), pm), 0, .2, -.505); tail.rotation.x = 1.2;
  const rider = pack ? makeRider(n, look.color) : null; if (rider) { hang('chest', rider.group, 0, .572, -.06); rider.group.rotation.x = -.04 }
  const rein = rider && makeRein(rider, group, B.head, hang);
  // ---------- 움직임 ----------
  let phase = Math.random() * 6, t = Math.random() * 20, sit = 0, hold = 0, blink = 2, look2 = 0, want = 0, vel = 0;
  const H = { group, B, fur, dressed: null, dress(on) { if (on === H.dressed) return false; H.dressed = wear.visible = on; g1.setAttribute('aLen', on ? tuck : bare); return true }, base, wind, cheeks: 0, n, rider, whiskers: wl.material, eyes: lid, setLayers(k) { g1.instanceCount = k; fur.material.userData.uN.value = k }, update(dt, { speed = 0, turn = 0, sitting = false, air = false, arms = 0, armsUp = 0, wild = 0, lasso = 0, wag = 0 } = {}) {   // wag: 엉덩이만 옆으로 흔든다
    t += dt; hold = lerp(hold, arms, 1 - Math.exp(-dt * 8)); vel = lerp(vel, speed, 1 - Math.exp(-dt * 10)); sit = lerp(sit, sitting ? 1 : 0, 1 - Math.exp(-dt * 6)); const run = clamp(vel / 1.2) * (1 - sit * .75), w = 9 + vel * 7; phase += dt * w * (run > .03 ? 1 : 0); if (air) phase += dt * 26;
    const s = Math.sin(phase), c = Math.cos(phase), breathe = Math.sin(t * 11) * .5 + .5, amp = (air ? 1 : run) * .85, up = smooth(0, 1, sit);
    if ((look2 -= dt) < 0) { look2 = .8 + Math.random() * 2.6; want = (Math.random() - .5) * 1.1 * (1 - run) }
    B.hips.position.y = rest.hips.y + Math.abs(s) * .022 * run - up * .02; B.hips.position.z = rest.hips.z + up * .05; B.hips.rotation.set(-up * .82 + c * .05 * run, turn * .12 + wag, s * .035 * run); const q = 1 + breathe * .012; B.hips.scale.set(q, 1, 1); B.chest.scale.set(1 / q * (1 + breathe * .008), 1, 1);
    B.chest.rotation.set(-up * .22 - c * .07 * run, turn * .22 - wag * .8, 0); B.head.rotation.set(up * .92 + c * .05 * run + Math.sin(t * .7) * .05 * (1 - run), lerp(B.head.rotation.y, turn * .35 + want, 1 - Math.exp(-dt * 7)), Math.sin(t * .9) * .05 * (1 - run));
    for (const [k, f] of [['L', 1], ['R', -1]]) {
      const a = f * s, l = f * -s, lift = Math.max(0, f * c), lift2 = Math.max(0, -f * c), o = f; B['arm' + k].rotation.set(a * -amp - up * (.55 - hold * .22) - (up > .5 && hold < .5 ? Math.abs(Math.sin(t * 9)) * .08 : 0), 0, -o * up * (.28 - hold * .2)); B['arm' + k].position.set(rest['arm' + k].x, rest['arm' + k].y + lift * .022 * amp, rest['arm' + k].z); B['hand' + k].rotation.set(a * amp * .7 + lift * .5 * amp + up * 1.35, 0, 0);
      B['leg' + k].rotation.set(l * -amp * .9 + up * .82, 0, 0); B['leg' + k].position.set(rest['leg' + k].x, rest['leg' + k].y + lift2 * .02 * amp + up * .0, rest['leg' + k].z + up * .06); B['foot' + k].rotation.set(l * amp * .75 + lift2 * .45 * amp, 0, 0); const ch = 1 + H.cheeks * .75 + (sit > .5 ? Math.abs(Math.sin(t * 13)) * .06 : 0); B['cheek' + k].scale.set(ch, lerp(1, ch, .5), lerp(1, ch, .8)); B['cheek' + k].position.x = rest['cheek' + k].x + f * H.cheeks * .03;
    }
    const sniff = Math.sin(t * 34) * (Math.sin(t * 1.7) > -.2 ? 1 : 0); nb.scale.set(.0165 * (1 + sniff * .05), .0115 * (1 + sniff * .07), .0105); wl.rotation.set(sniff * .03, 0, 0); ears.forEach((e, i) => e.rotation.x = -.32 - run * .16 + Math.sin(t * 2.3 + i) * .04);
    if ((blink -= dt) < 0) blink = 2 + Math.random() * 4; const z = blink < .12 ? Math.max(.12, Math.abs(blink - .06) / .06) : 1; lid.forEach(e => e.scale.y = z);
    wind.value.set(Math.sin(t * 2.1) * .05, -.05, -vel * .16); rider?.update(dt, { speed: vel, lean: turn, armsUp, wild, lasso }); if (rider) { rider.group.rotation.x = -.04 + up * .7; rein() }
  } };
  H.dress(true); H.update(0); return H;
}
