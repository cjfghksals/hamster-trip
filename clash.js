// 깜짝 대결: 같은 칸에서 만난 두 햄스터가 겨루는 8가지. PC(시범, 결과)와 휴대폰(시범, 실제 판)이 같이 쓴다.
// 판은 그림 하나(300x340)에 그린다. 시간과 횟수는 각자 휴대폰이 스스로 재서 결과만 보내므로 연결이 느려도 공평하다.
// arg 두 사람에게 똑같이 줄 값, sec 판 길이(초), rank 결과의 순위 값(작을수록 이김, 무효는 Infinity), say 결과를 적는 말, bot 컴퓨터의 결과, when 컴퓨터가 끝내는 때(초), flow 진행 정도, demo 시범 손놀림 [초, 누를 곳, 떼는 초]
const rnd = (a, b) => a + Math.random() * (b - a), mix = l => { l = [...l]; for (let i = l.length; i--;) { const j = Math.random() * (i + 1) | 0;[l[i], l[j]] = [l[j], l[i]] } return l };
const PAPER = '#fff6df', INK = '#201500', SEED = '#ffc52e', MINE = 'var(--c,#ffc52e)', valid = v => v === null || v === undefined || v < 0 ? Infinity : v;
const word = (x, y, size, t, fill = PAPER, cls = '') => `<text class="${cls}" x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="middle">${t}</text>`, disc = (x, y, r, fill, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`;
const key = (i, x, y, w, t, inner) => `<g data-i="${i}" class="key" data-x="${x + w / 2}" data-y="${y + t / 2}"><rect x="${x}" y="${y}" width="${w}" height="${t}" rx="16" fill="${PAPER}"/>${inner}</g>`;
// 손 모양: 0 가위, 1 바위, 2 보
const LINE = (d, w = 15) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w + 6}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#f1b98a" stroke-width="${w}" stroke-linecap="round"/>`, PALM = `<rect x="-24" y="-8" width="48" height="46" rx="18" fill="#f1b98a" stroke="${INK}" stroke-width="3"/>`;
const HAND = [LINE('M-8 0L-24 -46') + LINE('M8 0L24 -46') + PALM + LINE('M-14 14h26', 11), PALM.replace('-8', '-22').replace('46', '58') + `<path d="M-10 -20v20M4 -21v21M16 -16v14" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>` + LINE('M-18 10h22', 11), LINE('M-17 0L-28 -34', 12) + LINE('M-6 0L-9 -46', 12) + LINE('M7 0L10 -46', 12) + LINE('M18 0L29 -34', 12) + LINE('M20 22L40 2', 12) + PALM], HANDNAME = ['가위', '바위', '보'];
export const fist = i => { const e = h('span', 'ic'); e.innerHTML = `<svg viewBox="-46 -56 92 100" aria-hidden="true">${HAND[i]}</svg>`; return e };
const kernel = (x, y, r) => `<path d="M0 -15C10 -8 10 8 0 15C-10 8 -10 -8 0 -15z" fill="#2b2620" stroke="#8a7a5a" stroke-width="1.5" transform="translate(${x} ${y}) rotate(${r})"/><path d="M0 -10V10" stroke="${PAPER}" stroke-width="2.5" transform="translate(${x} ${y}) rotate(${r})"/>`;
// 씨앗 n알을 4x5 자리에 흩어 놓는다. 같은 s 면 두 휴대폰에 똑같이 놓인다
const heap = (n, s, x0) => { let q = s; const r = () => (q = (q * 16807 + 11) % 2147483647) / 2147483647, L = [...Array(20).keys()]; for (let i = 20; i--;) { const j = r() * (i + 1) | 0;[L[i], L[j]] = [L[j], L[i]] } return L.slice(0, n).map(k => kernel(x0 + 22 + k % 4 * 31 + r() * 6, 92 + (k / 4 | 0) * 46 + r() * 10, r() * 180)).join('') };

export const CLASH = {
  ring: {
    name: '박치기', how: '고리가 가운데 원과 겹치는 순간에 누르세요', arg: () => rnd(1.9, 2.8), sec: q => q + 1, rank: valid, say: v => v === null ? '못 누름' : `${Math.round(v * 1000)} ms 차이`, bot: () => rnd(.04, .3), when: (v, q) => q + v, demo: q => [[q, '', q + .3]],
    make(q, e, end) { e.innerHTML = disc(150, 170, 46, MINE) + `<circle cx="150" cy="170" r="50" fill="none" stroke="${PAPER}" stroke-width="8"/><circle class="r" cx="150" cy="170" r="140" fill="none" stroke="${SEED}" stroke-width="8"/>` + word(150, 183, 36, '쿵', INK); const r = e.querySelector('.r'); return { draw: t => r.setAttribute('r', Math.max(10, 140 - 90 * t / q)), down: t => end(Math.abs(t - q)) } },
  },
  push: {
    name: '밀어내기', how: '5초 동안 빠르게 여러 번 누르세요', arg: () => 0, sec: () => 5, rank: v => v === null ? Infinity : -v, say: v => `${v || 0}번`, bot: () => Math.round(rnd(20, 34)), when: () => 5, flow: (v, t) => v * t / 5, demo: () => [...Array(9)].map((_, i) => [.4 + i * .32, '', .55 + i * .32]),
    make(q, e, end, live) { let n = 0; e.innerHTML = `<rect x="20" y="14" width="260" height="16" rx="8" fill="#ffffff2e"/><rect class="b" x="20" y="14" width="260" height="16" rx="8" fill="${SEED}"/><g class="g">${disc(150, 190, 118, INK)}${disc(150, 180, 116, MINE)}${word(150, 210, 92, 0, INK, 'n')}</g>`; const b = e.querySelector('.b'), g = e.querySelector('.g'), c = e.querySelector('.n'); return { draw: t => b.setAttribute('width', 260 * Math.max(0, 1 - t / 5)), down() { c.textContent = ++n; g.setAttribute('transform', 'translate(0 9)'); live(n) }, up: () => g.removeAttribute('transform'), late: () => n } },
  },
  draw: {
    name: '번쩍 누르기', how: '빨강이 초록으로 바뀌면 바로 누르세요. 먼저 누르면 집니다', arg: () => rnd(1.6, 4.4), sec: q => q + 1.6, rank: valid, say: v => v === null ? '못 누름' : v < 0 ? '먼저 누름' : `${Math.round(v * 1000)} ms`, bot: () => Math.random() < .08 ? -1 : rnd(.26, .6), when: (v, q) => v < 0 ? q - .5 : q + v, demo: q => [[q + .25, '', q + .5]],
    make(q, e, end) { let on = false; e.innerHTML = disc(150, 170, 140, '#a8281c') + word(150, 186, 46, '기다리세요'); const c = e.querySelector('circle'), w = e.querySelector('text'); return { draw(t) { if (!on && t >= q) { on = true; c.setAttribute('fill', '#3ddc6a'); w.setAttribute('fill', INK); w.setAttribute('font-size', 84); w.textContent = '지금' } }, down: t => end(t < q ? -1 : t - q) } },
  },
  rps: {
    name: '가위바위보', how: '셋 중 하나를 고르세요. 상대에게는 보이지 않습니다', arg: () => 0, sec: () => 7, say: v => v === null ? '못 고름' : HANDNAME[v], bot: () => Math.random() * 3 | 0, when: () => rnd(.8, 2), demo: () => [[1.2, 1, 1.5]],
    make(q, e, end) { e.innerHTML = [0, 1, 2].map(i => key(i, 6 + i * 98, 78, 92, 176, `<g transform="translate(${50 + i * 98} 160) scale(.9)">${HAND[i]}</g>` + word(52 + i * 98, 238, 26, HANDNAME[i], INK))).join(''); return { draw() {}, down: (t, i) => i >= 0 && end(i) } },
  },
  count: {
    name: '속으로 세기', how: '숫자가 사라져도 속으로 세다가 정한 시간에 누르세요', arg: () => 3 + (Math.random() * 3 | 0), sec: q => q + 3, rank: (v, q) => v === null ? Infinity : Math.abs(v - q), say: v => v === null ? '못 누름' : `${v.toFixed(2)}초`, bot: q => q + rnd(-.7, .7), when: v => v, demo: q => [[q, '', q + .3]],
    make(q, e, end) { e.innerHTML = word(150, 44, 40, `${q}초에 누르기`, SEED) + disc(150, 200, 122, MINE) + word(150, 224, 76, '0.0', INK, 'n'); const n = e.querySelector('.n'); return { draw: t => n.textContent = t < 1.3 ? t.toFixed(1) : '?', down: t => end(t) } },
  },
  puff: {
    name: '볼 부풀리기', how: '꾹 눌러 볼을 부풀리고 떼세요. 너무 크면 터집니다', arg: () => rnd(1.8, 4), sec: () => 7, rank: v => v === null || v < 0 ? Infinity : -v, say: v => v === null ? '못 누름' : v < 0 ? '터짐' : `크기 ${Math.round(v * 25)}`, bot: q => { const v = rnd(1, 3.4); return v > q ? -1 : v }, when: (v, q) => .5 + (v < 0 ? q : v), flow: (v, t, q) => Math.min(Math.max(0, t - .5), v < 0 ? q : v) / 4, demo: () => [[.5, '', 2.1]],
    make(q, e, end, live) { let s = null, done = false; const face = (u, pop) => { const r = 34 + u * 52; e.innerHTML = disc(92, 82, 24, '#c98a52') + disc(208, 82, 24, '#c98a52') + `<ellipse cx="150" cy="170" rx="92" ry="96" fill="#e0a468"/>` + disc(150 - 52 - u * 22, 206, r, '#fff1da', `stroke="#c98a52" stroke-width="4"`) + disc(150 + 52 + u * 22, 206, r, '#fff1da', `stroke="#c98a52" stroke-width="4"`) + (pop ? word(116, 158, 44, '×', INK) + word(184, 158, 44, '×', INK) : disc(116, 146, 11, INK) + disc(184, 146, 11, INK)) + disc(150, 178, 10, '#d8766a') + (pop ? word(150, 330, 60, '펑', '#ff8a7a') : word(150, 328, 30, s === null ? '꾹 누르기' : done ? '' : '떼면 멈춤')) }; face(0);
      return { draw(t) { if (s === null || done) return; const u = (t - s) / 4; live(u); if (t - s > q) { done = true; face(u, true); end(-1) } else face(u) }, down(t) { s ??= t }, up(t) { if (s === null || done) return; done = true; face((t - s) / 4); end(t - s) }, late: t => s === null || done ? null : t - s } },
  },
  more: {
    name: '많은 쪽 고르기', how: '씨앗이 더 많은 쪽을 빨리 누르세요. 세 번 합니다. 틀리면 1초가 늘어납니다', arg: () => [0, 1, 2].map(() => { const a = 6 + Math.random() * 9 | 0, b = a + (Math.random() < .5 ? 2 : 3); return [...mix([a, b]), 1 + Math.random() * 9999 | 0] }), sec: () => 12, rank: valid, say: v => v === null ? '못 끝냄' : `${v.toFixed(1)}초`, bot: () => rnd(2.6, 5.5), when: v => v, demo: q => q.map(([a, b], i) => [.9 + i * .9, a > b ? 0 : 1, 1.1 + i * .9]),
    make(q, e, end) { let k = 0, bad = 0; const show = () => { e.innerHTML = [0, 1, 2].map(i => disc(126 + i * 24, 24, 8, i < k ? SEED : '#ffffff3a')).join('') + [0, 1].map(i => key(i, 4 + i * 150, 56, 142, 270, heap(q[k][i], q[k][2] + i * 77, 8 + i * 150))).join('') }; show(); return { draw() {}, down(t, i) { if (!(i >= 0)) return; if (q[k][i] < q[k][1 - i]) { bad++; navigator.vibrate?.(120) } if (++k > 2) end(t + bad); else show() } } },
  },
  order: {
    name: '순서대로 누르기', how: '1부터 9까지 차례대로 빨리 누르세요', arg: () => mix([1, 2, 3, 4, 5, 6, 7, 8, 9]), sec: () => 14, rank: valid, say: v => v === null ? '못 끝냄' : `${v.toFixed(1)}초`, bot: () => rnd(4, 8), when: v => v, demo: q => [1, 2, 3, 4, 5].map((n, i) => [.6 + i * .55, q.indexOf(n), .8 + i * .55]),
    make(q, e, end) { let n = 1; e.innerHTML = q.map((v, i) => key(i, 6 + i % 3 * 98, 24 + (i / 3 | 0) * 98, 92, 92, word(52 + i % 3 * 98, 87 + (i / 3 | 0) * 98, 48, v, INK))).join(''); return { draw() {}, down(t, i) { if (q[i] !== n) return; e.querySelector(`[data-i="${i}"]`).style.opacity = .16; if (++n > 9) end(t) } } },
  },
};
export const KINDS = Object.keys(CLASH), pack = mix;
// 이긴 쪽: 1 이면 a, -1 이면 b, 0 이면 비김
export function winner(kind, a, b, q) { if (kind === 'rps') return a === b ? 0 : a === null ? -1 : b === null ? 1 : (a - b + 3) % 3 === 1 ? 1 : -1; const x = CLASH[kind].rank(a, q), y = CLASH[kind].rank(b, q); return x === y ? 0 : x < y ? 1 : -1 }

const board = () => { const e = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); e.setAttribute('viewBox', '0 0 300 340'); e.setAttribute('class', 'arena'); return e };
// 실제 판. end(결과) 는 한 번만 부르고, live(진행) 는 누르는 동안 여러 번 부른다
export function arena(kind, q, end, live = () => {}) {
  const e = board(), K = CLASH[kind], t0 = performance.now(), now = () => (performance.now() - t0) / 1000; let over = false; const done = v => { if (over) return; over = true; e.classList.add('over'); end(v) }, A = K.make(q, e, done, live);
  e.addEventListener('pointerdown', x => { x.preventDefault(); if (!over) A.down(now(), +(x.target.closest('[data-i]')?.dataset.i ?? NaN)) }); const up = () => { if (!over) A.up?.(now()) }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
  (function loop() { if (over || now() > 1 && !e.isConnected) { removeEventListener('pointerup', up); removeEventListener('pointercancel', up); return } requestAnimationFrame(loop); const t = now(); if (t > K.sec(q)) done(A.late?.(t) ?? null); else A.draw(t) })(); return e;
}
// 시범: 손가락이 눌러 보이는 것을 되풀이한다
export function show(kind) {
  const K = CLASH[kind], e = board(), pad = document.createElementNS('http://www.w3.org/2000/svg', 'g'), tip = document.createElementNS('http://www.w3.org/2000/svg', 'g'); e.append(pad, tip); e.style.pointerEvents = 'none'; tip.innerHTML = `<path d="M-15 0a15 16 0 0 1 30 0q0 18 8 32l12 130h-70l12-130q8-14 8-32z" fill="${PAPER}" stroke="#0c1f12" stroke-width="4"/><path d="M-8 -3a8 9 0 0 1 16 0v6a8 6 0 0 1-16 0z" fill="#f1cfae"/>`;
  let q, L, A, t0, over, x = 200, y = 250; const start = () => { q = kind === 'draw' ? 1.5 : kind === 'ring' ? 1.9 : kind === 'puff' ? 9 : kind === 'count' ? 3 : K.arg(); L = K.demo(q).map(s => [...s, 0]); over = false; A = K.make(q, pad, () => over = true, () => {}); t0 = performance.now() }; start();
  (function loop() { if (performance.now() - t0 > 900 && !e.isConnected) return; requestAnimationFrame(loop); const t = (performance.now() - t0) / 1000, last = L.at(-1); if (t > last[2] + 1.3) return start(); if (!over) A.draw(t);
    const s = L.find(s => t < s[2]) || last, at = e.querySelector(`.key[data-i="${s[1]}"]`), gx = at ? +at.dataset.x + 12 : 172, gy = at ? +at.dataset.y + 16 : 214; x += (gx - x) * .25; y += (gy - y) * .25; const on = t >= s[0] && t < s[2]; if (on && !s[3]) { s[3] = 1; if (!over) A.down(t, s[1] === '' ? NaN : s[1]) } L.forEach(w => { if (w[3] === 1 && t >= w[2]) { w[3] = 2; if (!over) A.up?.(t) } }); tip.setAttribute('transform', `translate(${x} ${y + (on ? 0 : 26)}) rotate(-14) scale(${on ? .92 : 1})`) })(); return e;
}
