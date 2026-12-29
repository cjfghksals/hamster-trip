// 대기실에서 미리 준비: 여행길, 인트로와 결말, 미니게임을 뒤에서 한 번씩 차려 그려 본다. 그래야 처음 열 때 화면이 멈추지 않는다
// 셰이더 하나, 무늬 몇 장마다 대기실로 돌아가므로 준비하는 동안에도 대기실은 움직이고 휴대폰이 들어온다
import * as THREE from 'three';
import { makeHamster } from './hamster.js'; import { plainFace } from './rider.js'; import { MAKE } from './games.js'; import { catMesh } from './games4.js'; import { rehearse } from './intro.js'; import { sfx } from './sfx.js';
const rest = ms => new Promise(r => setTimeout(r, ms));
// idle() 대기실인가, lobby() 대기실을 다시 차린다, few 가 참이면 여행길과 인트로만 (그래픽 메모리가 작은 태블릿)
export function makeReady({ S, idle, lobby, few }) {
  const h = makeHamster(0, { layers: 15 }), rt = new THREE.WebGLRenderTarget(4, 4), sent = new WeakSet(), gl = S.gl; h.face = plainFace(0); h.rider.setFace(h.face); h.dress(true); h.group.visible = false; S.scene.add(h.group);   // 대역 햄스터 하나가 모든 자리를 맡는다. 대기실의 햄스터는 건드리지 않는다
  const seat = k => ({ name: '대역', ham: k, bot: true, team: k % 2, tint: '#e23b3b', color: '#e23b3b', input: { x: 0, y: 0, b: 0, t: 0 }, h }), crew = [0, 1, 2, 3, 4, 5].map(seat);
  // 할 일 하나 = 차리는 함수 → { views: 무대에 올리는 함수들, stop }
  const board = () => { S.set('board'); return { views: [() => S.set('board')], stop() { } } }, film = f => () => { S.set('board'); return f({ S, crew: crew.slice(0, 4), cat: catMesh(), bird: S.place.magpie, sfx() { }, buzz() { }, puff() { } }) };
  const play = id => () => { const c = MAKE[id]({ S, L: crew, say() { }, buzz() { }, time: 30, solo: 0 }); c.step(0); const m = S.mode, k = S.split; return { views: [() => { S.set(m); S.split = k }], stop: () => c.stop() } };
  const left = [board, ...rehearse.map(film), ...few ? [] : Object.keys(MAKE).map(play)], all = left.length; let cur = null, busy = false;
  const hush = f => { const off = sfx.off, puff = S.puff; sfx.off = true; S.puff = () => { }; try { return f() } finally { sfx.off = off; S.puff = puff } };   // 준비하면서 나는 소리와 먼지는 막는다
  async function one(job) {
    const had = new Set([...S.scene.children, ...document.body.children]), me = cur = {}, live = () => cur === me && idle(); let own = [], o = null, mode;
    const hide = () => { own.forEach(x => x.visible = false); h.group.visible = false; S.split = null; lobby() }, up = view => { own.forEach(x => x.visible = true); h.group.visible = true; hush(view) };
    me.stop = () => { if (o) { S.set(mode); hush(o.stop) } hide() };
    try { o = hush(job) } finally { mode = S.mode; own = S.scene.children.filter(x => !had.has(x)); for (const e of document.body.children) if (!had.has(e)) e.hidden = true; hide() } await rest(30);
    for (const view of o.views) {
      if (!live()) return; up(view); const roots = [...own.filter(x => x.visible), S.place?.group, h.group].filter(Boolean), parts = new Set(), maps = new Set(); for (const r of roots) r.traverse(x => { if (!x.material) return; parts.add(x); for (const m of [x.material].flat()) for (const k in m) if (m[k]?.isTexture && m[k].image && !sent.has(m[k])) maps.add(m[k]) });
      for (const x of parts) {
        const P = gl.info.programs, n = P.length; gl.setRenderTarget(rt); gl.compile(x, S.cam, S.scene); gl.setRenderTarget(null); if (P.length === n) continue;
        const fresh = P.slice(n); hide(); do await rest(16); while (live() && fresh.some(p => !p.isReady())); if (!live()) return; up(view);
      }
      hide(); for (const t of maps) { sent.add(t); const a = performance.now(); gl.initTexture(t); if (performance.now() - a > 4) { await rest(16); if (!live()) return } }
      up(view); const was = []; for (const r of roots) r.traverse(x => { if (x.isLight) return; was.push([x, x.visible, x.frustumCulled]); x.visible = true; x.frustumCulled = false }); try { S.frame(0, true) } finally { was.forEach(([x, v, c]) => { x.visible = v; x.frustumCulled = c }); hide(); S.frame(0, true) } await rest(30);
    }
    if (live()) me.stop();
  }
  const R = {
    get busy() { return busy }, get rate() { return 1 - left.length / all },
    async go() { if (busy) return; busy = true; while (left.length && idle()) { const job = left[0]; try { await one(job) } catch (e) { console.warn('미리 준비 못 함', e); cur?.stop() } if (!cur && idle()) continue; if (idle()) left.shift(); cur = null; await rest(60) } busy = false },
    quit() { const c = cur; cur = null; c?.stop() },                       // 대기실을 떠나기 직전에 부른다. 하던 것은 다음에 대기실로 오면 다시 한다
  };
  return R;
}
