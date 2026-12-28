// 미니게임 열째 묶음: 화면을 나눠 겨루는 부엌 게임 두 개. 얼굴 쿠키 맞추기, 아이싱 그리기
// 돌려주는 것은 games.js, games2.js 와 같고, 나눈 화면의 틀은 games8.js 의 panes. 모두 같은 자리에 서 있으므로 S.puff 같은 무대 전체 효과는 쓰지 않는다
import * as THREE from 'three';
import { sfx } from './sfx.js'; import { merge } from './places.js'; import { pillow } from './house.js'; import { clamp, lerp, rnd } from './games.js'; import { pick, std, mesh, put, swarm } from './games2.js'; import { E, C, paint, sit } from './games4.js'; import { panes } from './games8.js';
const Q = Math.PI / 2, dough = (x, y, z) => Math.sin(x * 23 + z * 9) * Math.sin(z * 27 - x * 7) > .82 ? '#b9783a' : '#dfa85f', AT = [0, .66, .42], TILT = .5;
// 손님 앞의 깔개와 비스듬한 받침. 쿠키는 돌려주는 묶음 안에 눕혀 놓는다 (+z 가 화면 아래쪽)
function desk(p) { const { g, l } = p, cloth = mesh(g, new THREE.PlaneGeometry(3.3, 2.7).rotateX(-Q), std(l.color, { roughness: .85 }), 0, .012, .3), d = new THREE.Group(); cloth.castShadow = false; mesh(d, merge([[pillow(2.62, .14, 2.62, .06).translate(0, -.09, 0), (x, y, z) => Math.sin(z * 30 + Math.sin(x * 3) * 1.4) > .55 ? '#c98f52' : '#e2b478']]), paint({ roughness: .6 })); d.position.set(...AT); d.rotation.x = TILT; g.add(d); mesh(g, merge([[pillow(1.9, .62, 1.5, .1).translate(0, .31, -1.62), (x, y) => y > .4 && y < .5 ? '#fff6df' : '#8a5a34'], [pillow(1.5, .5, .5, .08).translate(0, .25, -.35), '#a8703a']]), paint({ roughness: .8 })); return d }
const chef = (p, dt, o) => { sit(p.l.h, 0, .62, -1.7, 0, 1.45, dt, o); p.l.h.group.rotation.x -= .38 };       // 책 더미 위에 올라서서 고개를 들고 화면을 본다
const shot = (F, demo) => F.frame([0, demo ? 1.42 : .92, -.3], [.7, .72], [3.3, demo ? 4.8 : 4.2]);

// ==================== 47. 얼굴 쿠키 맞추기 ====================
// 얼굴 사진을 아이싱 테두리 안에 넣은 그림. 테두리와 모서리 덕분에 어느 조각이든 어디가 위인지 알 수 있다
function print(face, choc) {
  const c = document.createElement('canvas'), N = c.width = c.height = 512, g = c.getContext('2d'); g.fillStyle = choc ? '#5a2f1a' : '#e5b26a'; g.fillRect(0, 0, N, N); g.drawImage(face, 34, 34, N - 68, N - 68); if (choc) { const d = g.getImageData(0, 0, N, N), q = d.data; for (let i = 0; i < q.length; i += 4) q[i] = q[i + 1] = q[i + 2] = (q[i] * .213 + q[i + 1] * .715 + q[i + 2] * .072 - 128) * 1.25 + 128; g.putImageData(d, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = '#c8854f'; g.fillRect(0, 0, N, N); g.globalCompositeOperation = 'source-over' }
  g.fillStyle = choc ? '#f3dcc0' : '#fffaf0'; for (let i = 0; i <= 14; i++) for (const [x, y] of [[i, 0], [i, 14], [0, i], [14, i]]) { g.beginPath(); g.arc(20 + x * (N - 40) / 14, 20 + y * (N - 40) / 14, 21, 0, 7); g.fill() } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const tile = (n, r, c) => { const s = 2.3 / n, g = new THREE.PlaneGeometry(s * .965, s * .965).rotateX(-Q).translate(0, .101, 0), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (c + u.getX(i)) / n, 1 - (r + 1 - u.getY(i)) / n); return g };
export function puzzle(ctx) {
  const { L, say, buzz, time, demo } = ctx, F = panes(ctx), order = L.map((l, i) => i).sort((a, b) => !!L[b].p - !!L[a].p || a - b), look = c => new THREE.MeshStandardMaterial({ map: c, roughness: .55 }), pics = order.map(i => ({ who: L[i].name, m: [look(print(L[i].h.face)), look(print(L[i].h.face, true))] })), cookie = paint({ roughness: .9 }); let t = 0, choc = false;
  const shape = [1, 2, 3].map(n => ({ top: [...Array(n * n)].map((_, i) => tile(n, i / n | 0, i % n)), body: merge([[pillow(2.3 / n * .985, .2, 2.3 / n * .985, .07), dough]]) })), plans = [], plan = s => plans[s] ??= (() => { const n = s ? 3 : 2, a = [...Array(n * n)].map(() => 1 + Math.random() * 3 | 0); if (n > 2) a[Math.random() * 9 | 0] = 0; return { n, a } })();   // 몇 번째 쿠키든 모두에게 같은 문제를 낸다
  const P = F.P.map(p => { const d = desk(p), bits = [...Array(9)].map(() => { const g = new THREE.Group(); mesh(g, shape[2].body, cookie); mesh(g, shape[2].top[0], pics[0].m[0]).castShadow = false; d.add(g); return g }), whole = new THREE.Group(); mesh(whole, shape[0].body, cookie); mesh(whole, shape[0].top[0], pics[0].m[0]); whole.visible = false; p.g.add(whole); return Object.assign(p, { bits, whole, s: 0, pts: 0, off: [], a: [], v: [], hop: [], pop: 0, fly: 1, joy: 0, hurt: 0, wait: rnd(.9, 1.5), skill: rnd(.55, 1), was: 0 }) });
  const pic = s => pics[s % pics.length], solved = p => p.off.filter(x => !x).length;
  function serve(p, off) { const { n, a } = off ? { n: off.length ** .5, a: off } : plan(p.s), q = pic(p.s); p.n = n; p.off = [...a]; p.a = a.map(x => x * Q); p.v = [...p.a]; p.hop = a.map(() => 0); p.pop = 1; p.bits.forEach((g, i) => { g.visible = i < n * n; if (!g.visible) return; const s = 2.3 / n; g.children[0].geometry = shape[n - 1].body; g.children[1].geometry = shape[n - 1].top[i]; g.position.set((i % n - (n - 1) / 2) * s, .1, ((i / n | 0) - (n - 1) / 2) * s) }); wear(p); p.name.textContent = `${q.who} 얼굴` }
  const wear = p => { const m = pic(p.s).m[choc ? 1 : 0]; p.bits.forEach(g => g.children[1].material = m) };
  // 한 번 누르면 그 조각이 오른쪽으로 반의반 바퀴. off 는 똑바로 서기까지 남은 횟수
  function press(p, i) {
    if (!(i >= 0 && i < p.off.length)) return; const loud = p.l.p || demo && !p.i; p.off[i] = (p.off[i] + 3) % 4; p.a[i] -= Q; p.hop[i] = 1; if (loud) sfx('click'); if (p.off.some(x => x)) return;
    p.whole.children[1].material = pic(p.s).m[choc ? 1 : 0]; p.fly = 0; p.pts++; p.pts2.textContent = p.pts; p.joy = 1; p.s++; buzz(p.i, 80); sfx(loud ? 'gold' : 'pop'); serve(p);
    for (const q of P) if (q !== p) { const ok = q.off.map((x, j) => x ? -1 : j).filter(j => j >= 0); if (!ok.length || q.off.length - ok.length < 1) continue; const j = pick(ok); q.off[j] = 1; q.a[j] += Q; q.hop[j] = 1; q.hurt = .5; q.d.className = 'bad'; if (q.l.p) { sfx('slip'); buzz(q.i, 180) } } say(`${p.l.name} 완성! 나머지는 한 조각씩 돌아감`, p.l.color, 1);
  }
  function bot(p, dt) { if ((p.wait -= dt) > 0) return; const left = p.off.map((x, j) => x ? j : -1).filter(j => j >= 0), slow = choc ? 1.25 : 1; if (p.last === undefined || !p.off[p.last]) { p.last = pick(left); p.wait = rnd(.35, .75) * slow / (.4 + p.skill * .6) } else { press(p, Math.random() < .04 ? Math.random() * p.off.length | 0 : p.last); p.wait = rnd(.24, .4) } if (p.last >= p.off.length) p.last = undefined }
  function step(dt) {
    if (!t) P.forEach(p => { if (p.l.input.taps) p.l.input.taps.length = 0 }); t += dt; if (!choc && time - t < 15 && !demo) { choc = true; P.forEach(wear); say('초콜릿 얼굴!', '#ffc52e', 1.8); sfx('last') }
    for (const p of P) {
      if (dt) { if (demo && !p.i) { const g = p.l.input.g || 0; if (g && !p.was) press(p, g - 1); p.was = g } else if (demo || p.l.bot) bot(p, dt); if (p.l.input.taps) for (const q of p.l.input.taps.splice(0)) if (q.k >= 47 && q.s === p.s) press(p, q.k - 47) }
      const e = 1 - Math.exp(-dt * 18); p.pop = Math.max(0, p.pop - dt * 4.5); p.joy = Math.max(0, p.joy - dt * 1.6); if (p.hurt && !(p.hurt = Math.max(0, p.hurt - dt))) p.d.className = ''; p.fly = Math.min(1, p.fly + dt * 1.9);
      p.bits.forEach((g, i) => { if (!g.visible) return; p.v[i] = lerp(p.v[i], p.a[i], e); p.hop[i] = Math.max(0, p.hop[i] - dt * 5); g.rotation.y = p.v[i]; g.position.y = .1 + Math.sin(p.hop[i] * 3.14) * .2; g.scale.setScalar(clamp(1.3 - p.pop * 1.3 - i * .03, .01, 1)) });
      { const u = p.fly, w = p.whole; w.visible = u < 1; w.position.set(0, lerp(.95, 1.45, u) + Math.sin(u * 3.14) * .7, lerp(.4, -1, u)); w.rotation.set(TILT + u * .9, 0, Math.sin(u * 3.14) * .35); w.scale.setScalar(lerp(1, .1, u * u)); if (u > .82 && !p.ate && p.pts) { p.ate = true; if (p.l.p || demo) sfx('chomp') } if (u < .5) p.ate = false }
      chef(p, dt, { armsUp: p.joy > .3 ? 1 : 0, wild: p.hurt ? .6 : 0, cheeks: p.fly > .8 ? p.joy * 2.2 : 0 });
    }
    shot(F, demo);
  }
  P.forEach(p => serve(p));
  return { step, P, press, serve, get choc() { return choc }, set choc(v) { choc = v; P.forEach(wear) }, get left() { return Math.max(0, time - t) }, get over() { return t >= time }, score: i => P[i].pts, text: i => `얼굴 ${P[i].pts}개, 다음 것 ${solved(P[i])}조각`, val: i => P[i].pts * 100 + solved(P[i]), hint: i => ({ t: '', n: P[i].n, s: P[i].s, on: 1 }), stop() { pics.forEach(q => q.m.forEach(m => { m.map.dispose(); m.dispose() })); F.stop() } };
}

// ==================== 48. 아이싱 그리기 ====================
const LOOK = 2.9, JUDGE = 3.4, DRAW = [8, 9, 10, 11], W = 1.05, GAP = .042;       // 외우기, 채점, 판마다 그리는 초, 그림판 반 너비, 아이싱 알갱이 사이
export function icing(ctx) {
  const { L, say, buzz, demo } = ctx, F = panes(ctx), base = (Math.random() * 1e6 | 0) * 8; let t = 0, T = 0, ph = '', round = -1, shape = null, done = false;
  const blob = new THREE.SphereGeometry(.062, 12, 8).scale(1, .62, 1), bagG = merge([[new THREE.ConeGeometry(.055, .17, 14, 1, true).rotateX(Math.PI).translate(0, .085, 0), '#c9d2d6'], [new THREE.CylinderGeometry(.25, .055, .62, 20).translate(0, .47, 0), (x, y, z) => Math.sin(Math.atan2(x, z) * 5) > .7 ? '#ffe9d2' : '#fffaf0'], E(.25, 0, .78, 0, 1, .55, 1, '#fffaf0'), C(.05, .16, .2, 0, .96, 0, '#ffe9d2'), E(.15, .2, .55, .08, .8, 1, .95, '#fff6df'), E(.15, -.2, .5, .08, .8, 1, .95, '#fff6df')]), bagM = paint({ roughness: .7, side: 2 }), cookieM = paint({ roughness: .9 }), plate = merge([[pillow(2.44, .2, 2.44, .09), dough], [pillow(2.26, .07, 2.26, .035).translate(0, .1, 0), (x, y, z) => Math.sin(x * 19 + z * 7) * Math.sin(z * 23 - x * 5) > .8 ? '#2c150b' : '#46240f']]);
  const spread = l => l.flatMap(s => { const o = [s[0]]; for (let i = 1; i < s.length; i++) { const [a, b] = [o.at(-1), s[i]], d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.floor(d / GAP); for (let j = 1; j <= n; j++) o.push([a[0] + (b[0] - a[0]) * j * GAP / d, a[1] + (b[1] - a[1]) * j * GAP / d]) } return o }), lines = d => { const o = []; let c = null; for (const v of d) if (v < 0) c = null; else { if (!c) o.push(c = []); c.push([((v >> 7) / 63.5 - 1) * W, ((v & 127) / 63.5 - 1) * W]) } return o }, pack = l => l.flatMap(s => [...s.map(([x, y]) => Math.round(clamp((x + 1) * 63.5, 0, 127)) * 128 + Math.round(clamp((y + 1) * 63.5, 0, 127))), -1]);
  const P = F.P.map(p => { const d = desk(p), turn = new THREE.Group(); d.add(turn); mesh(turn, plate, cookieM, 0, .1, 0); const kit = (c, o) => { const s = swarm(turn, blob, std(c, o), 760); s.count = 0; return s }, ink = kit(p.l.color, { roughness: .5 }), want = kit('#fff6e6', { roughness: .6 }), bag = mesh(d, bagG, bagM); return Object.assign(p, { turn, ink, want, bag, d2: [], B: [], G: [], n: 0, pts: 0, got: 0, plan: [], skill: rnd(.45, 1), flip: 0, joy: 0, seen: null }) });
  const drawn = (p, d) => { const B = spread(lines(d)).slice(0, 760); if (B.length < p.B.length || !p.B.length || B[0][0] !== p.B[0][0] || B[0][1] !== p.B[0][1]) p.n = 0; p.d2 = d; p.B = B }, fill = (s, B, n, y = .245, k = 1) => { n = Math.min(Math.floor(n), B.length); for (let i = n < s.count ? 0 : s.count; i < n; i++) put(s, i, B[i][0], y, B[i][1], 0, i, 0, k); s.count = n; s.instanceMatrix.needsUpdate = true };
  // 컴퓨터의 그림: 본보기를 솜씨만큼 일그러뜨리고, 서툴면 획 하나를 빼먹는다
  const sloppy = (l, k) => { const a = .08 + (1 - k) * .2, q = [...Array(6)].map(() => rnd(6.28)), sx = rnd(.78, 1), sy = rnd(.78, 1), out = l.filter((s, i) => !i || Math.random() < .55 + k * .45); return pack(out.map(s => s.map(([x, y]) => [x * sx * .92 + a * (Math.sin(x * 3 + q[0]) + Math.sin(y * 4 + q[1])) * .5, y * sy * .92 + a * (Math.sin(y * 3 + q[2]) + Math.sin(x * 4 + q[3])) * .5]))) };
  const go = next => {
    ph = next; T = 0; if (ph === 'look') { round++; shape = demo ? ICING[0][0] : pick(ICING[Math.min(round, 3)]); const B = spread(shape[1].map(s => s.map(([x, y]) => [x * .92 * W, y * .92 * W]))); for (const p of P) { Object.assign(p, { d2: [], B: [], n: 0, got: 0, G: B, plan: p.l.bot || demo ? sloppy(shape[1], p.skill) : [] }); p.ink.count = p.want.count = 0; p.name.className = '' } if (round === 3) { say('마지막 그림은 점수 두 배', '#ffc52e', 1.8); sfx('last') } }
    if (ph === 'draw') { for (const p of P) { p.flip = 1; p.want.count = 0; if ((p.l.bot || demo) && !(demo && !p.i)) drawn(p, p.plan) } sfx('go') } if (ph === 'judge') { P.forEach(p => { p.G = [] }); sfx('stop') } P.forEach(p => p.name.textContent = ph === 'judge' ? '' : shape[0]);
  };
  const marks = () => { for (const p of P) { const r = inkScore(p.d2, shape[1]); p.got = r.s * (round === 3 ? 2 : 1); p.pts += p.got; p.n = p.B.length; p.G = r.at ? spread(shape[1].map(s => s.map(q => { const [x, y] = r.at(q); return [(x / 63.5 - 1) * W, (y / 63.5 - 1) * W] }))).filter((_, i) => i % 3 === 0) : []; p.want.count = 0; p.name.className = 'big'; if (r.s >= 75) { p.joy = 1.6; buzz(p.i, 80) } } sfx('ready') };
  function step(dt) {
    if (!ph) go('look'); t += dt; const T0 = T; T += dt; const over = t0 => T0 < t0 && T >= t0; if (!demo) { if (ph === 'look' && T > LOOK) go('draw'); else if (ph === 'draw' && T > DRAW[round]) go('judge'); else if (ph === 'judge' && T > JUDGE) { if (round < 3) go('look'); else done = true } } if (ph === 'judge' && over(.7)) marks(); if (ph === 'judge' && over(1.7)) sfx(P.some(p => p.l.p && p.got > 74) ? 'gold' : 'nib', .8);
    for (const p of P) {
      const I = p.l.input.ink; if (demo && !p.i && ph === 'draw') { const i = p.l.input; if (i.b) { const v = Math.round((i.x + 1) * 63.5) * 128 + Math.round((i.y + 1) * 63.5); if (v !== p.d2.at(-1)) drawn(p, [...p.d2, v]) } } else if (I && I.r === base + round && I !== p.seen && ph !== 'look' && (ph === 'draw' || T < .7)) { p.seen = I; drawn(p, I.d) }
      if (ph === 'look') fill(p.want, p.G, p.G.length * clamp(T / .9, 0, 1)); if (ph === 'draw' || ph === 'judge') { const len = p.B.length; p.n = Math.min(len, p.l.bot && ph === 'draw' && !(demo && !p.i) ? len * clamp((T - .4) / (demo ? 2.4 : DRAW[round] * (.95 - p.skill * .25)), 0, 1) : p.n + ((len - p.n) * 9 + 24) * dt); fill(p.ink, p.B, p.n) } if (ph === 'judge') fill(p.want, p.G, p.G.length * clamp((T - .8) / .8, 0, 1), .3, .62);
      if (ph === 'judge' && T > .7) p.name.textContent = Math.round(p.got * clamp((T - .8) / .8, 0, 1)) + '점'; const sum = Math.round(p.pts - (ph === 'judge' ? p.got * (1 - clamp((T - .8) / .8, 0, 1)) : 0)) + ''; if (p.pts2.textContent !== sum) p.pts2.textContent = sum;
      p.flip = Math.max(0, p.flip - dt * 2.4); p.joy = Math.max(0, p.joy - dt); p.turn.rotation.x = p.flip * p.flip * Math.PI * 2; p.turn.position.y = Math.sin(p.flip * 3.14) * .9;
      { const busy = ph === 'draw' && p.n < p.B.length - .5 || ph === 'draw' && p.n > 1 && p.idle < .5, q = p.B[Math.max(0, Math.floor(p.n) - 1)], e = 1 - Math.exp(-dt * 20), rest = [1.12, .75 + Math.sin(t * 2.6 + p.i) * .04, -.75], to = busy && q ? [q[0], .27, q[1]] : rest; p.idle = p.n < p.B.length - .5 ? 0 : (p.idle || 0) + dt; p.bag.position.set(...['x', 'y', 'z'].map((k, i) => lerp(p.bag.position[k], to[i], e))); p.bag.rotation.set(-.35, 0, busy ? -.5 + Math.sin(t * 22) * .05 : -.75); p.bag.visible = ph !== 'look' }
      chef(p, dt, { armsUp: p.joy > .3 ? 1 : 0, cheeks: p.joy * .6 });
    }
    shot(F, demo);
  }
  const clock = () => ph === 'look' ? LOOK - T : ph === 'draw' ? DRAW[round] - T : 0;
  return { step, P, go, drawn, sloppy, get shape() { return shape }, set shape(v) { shape = v }, get clock() { return Math.max(0, clock()) }, get left() { return Math.max(0, clock()) + (ph === 'judge' ? JUDGE - T : JUDGE) + (ph === 'look' ? DRAW[round] : 0) + DRAW.slice(Math.max(0, round) + 1).reduce((a, d) => a + d + LOOK + JUDGE, 0) }, get over() { return done }, score: i => P[i].pts, text: i => `네 그림 합쳐 ${P[i].pts}점`, val: i => P[i].pts, hint: i => ({ t: ph === 'draw' ? `${shape[0]} 그리기` : ph === 'judge' ? '채점하는 중' : 'PC 화면의 그림을 외우세요', r: base + round, on: ph === 'draw' ? 1 : 0 }), stop: F.stop };
}
export const MAKE10 = { puzzle, icing };

// ---------- 시작 전 시범의 장면 ----------
export const SCENE10 = {
  puzzle([A, B, C], k, u, once, first, c, fresh) { if (!fresh) return; c.choc = k === 3; [B, C].forEach(p => p.wait = k === 2 ? 9 : rnd(.3, .9)); if (k === 0) c.serve(A, [2, 1, 3, 1]); if (k === 1) c.serve(A, [0, 0, 0, 2]); if (k === 2) { c.serve(A, [0, 1, 0, 0]); [B, C].forEach(p => c.serve(p, [0, 2, 0, 0, 1, 0, 0, 3, 0])) } if (k === 3) c.serve(A, [0, 0, 1, 0]) },
  icing([A, B, C], k, u, once, first, c, fresh) { if (!fresh) return; if (k === 0) c.go('look'); if (k === 1) { if (!c.shape) c.go('look'); c.go('draw') } if (k === 2) { if (!c.shape) c.go('look'); [A, B, C].forEach((p, i) => { c.drawn(p, i === 2 ? c.sloppy([[[-.8, -.2], [0, .5], [.8, -.2], [0, -.7], [-.8, -.2]]], .3) : c.sloppy(c.shape[1], i ? .3 : 1)); p.n = p.B.length; p.pts = 0 }); c.go('judge') } },
};
