// 배경음악. 소리 파일 없이 브라우저가 연주한다
// 숫자 1~7 은 그 음계의 음, a~g 는 한 옥타브 위의 1~7, A~G 는 한 옥타브 아래. '-' 는 앞 음을 늘임, '.' 은 쉼. 한 마디는 여덟 칸(네 박)
// 대기실과 여행길 일곱 곳은 같은 주제 가락을 악기, 높이, 빠르기만 바꿔 쓴다. 다른 곳으로 걸어가면 다음 마디부터 그 자리의 악기로 이어진다. 미니게임은 막판에 빨라지고 반음 올라간다
import { sfx, tools } from './sfx.js';
const { tone, hiss, into, ctx } = tools, MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10], hz = n => 440 * 2 ** ((n - 69) / 12);
// ---------- 악기: (시각, 높이, 길이, 세기) ----------
const pluck = (t, f, d, v) => { tone(t, f, Math.max(.35, d * 1.3), v, 'triangle'); tone(t, f * 2, .22, v * .35); hiss(t, f * 3, .02, v * .4, 2) }, bell = (t, f, d, v) => { tone(t, f, 1.1, v * .8); tone(t, f * 2.76, .5, v * .22); tone(t, f * 5.4, .2, v * .1) }, whistle = (t, f, d, v) => { tone(t, f * .97, Math.max(.2, d * 1.15), v * .9, 'sine', f * 1.004); hiss(t, f * 2, Math.min(.12, d), v * .16, 6) },
  steel = (t, f, d, v) => { tone(t, f, .6, v); tone(t, f * 2.01, .35, v * .45); tone(t, f * 3.98, .12, v * .2, 'triangle') }, reed = (t, f, d, v) => { tone(t, f, d * 1.1, v * .34, 'sawtooth'); tone(t, f, d * 1.1, v * .5, 'triangle') }, brass = (t, f, d, v) => { tone(t, f * .985, d * 1.2, v * .3, 'sawtooth', f); tone(t, f, d * 1.2, v * .45, 'square'); tone(t, f / 2, d, v * .2, 'triangle') }, pizz = (t, f, d, v) => { tone(t, f, .16, v * 1.1, 'triangle', f * .99); hiss(t, f * 2, .015, v * .5, 1.5) }, chip = (t, f, d, v) => { tone(t, f, Math.max(.12, d * .9), v * .36, 'square'); tone(t, f * 2, .1, v * .2, 'triangle') };
const low = (t, f, d, v) => { tone(t, f, d, v, 'triangle'); tone(t, f * 2, d * .5, v * .25) }, tuba = (t, f, d, v) => { tone(t, f * .96, d, v, 'triangle', f); tone(t, f * 2, d * .4, v * .3, 'square') };
const DRUM = { k: (t, v) => tone(t, 135, .16, .34 * v, 'sine', 45), s: (t, v) => { hiss(t, 1900, .11, .17 * v, .7); tone(t, 210, .07, .1 * v, 'triangle', 150) }, h: (t, v) => hiss(t, 8200, .03, .05 * v, 1), H: (t, v) => hiss(t, 7000, .12, .05 * v, 1), c: (t, v) => { for (const d of [0, .012, .024]) hiss(t + d, 1500, .06, .1 * v, 1.2) }, w: (t, v) => tone(t, 920, .05, .1 * v, 'triangle', 760), W: (t, v) => tone(t, 1240, .05, .09 * v, 'triangle', 1100), j: (t, v) => { hiss(t, 9500, .09, .05 * v, 5); hiss(t + .02, 6800, .06, .03 * v, 5) }, t: (t, v) => tone(t, 160, .2, .24 * v, 'sine', 90) };
// ---------- 가락 ----------
const THEME = { A: ['5-3-5-a-', '6-4-6---', '5-3-1-3-', '2-5-2---', '5-3-5-a-', 'b-a-6-4-', '5-6-7-b-', 'a---a-..'], a: [1, 4, 1, 5, 1, 2, 5, 1], B: ['a-76a---', '7-657---', '6-546-a-', '5---5-6-', 'a-76a-c-', 'b-a76-4-', '5-4-3-2-', '1---..5-'], b: [6, 3, 4, 1, 6, 2, 5, 1] };
const JUMP = { A: ['1-35.5-6', '5-3-1-3-', '4-6a.a-6', '5---.567', 'a-75.3-5', '6-3a-6-3', '4-46.4-2', '5-5-5---'], a: [1, 1, 4, 5, 1, 6, 2, 5], B: ['a-a-6-4-', '5-5-3-1-', '2-34.5-7', 'a---5---', '6-6-a-6-', '7-5-3-5-', '5-6-7-b-', 'a-a-a---'], b: [4, 1, 5, 1, 4, 3, 5, 1] };
const SPIN = { A: ['3-3-5.a-', '7-6-5---', '6-6-a.d-', 'c-b-a---', '3-3-5.a-', '7-6-5-3-', '4-6-5-4-', '3-1-1---'], a: [1, 3, 4, 1, 1, 3, 5, 1], B: ['d-c-a-6-', 'c-a-5-3-', 'b-a-7-5-', 'a-5-3---', 'd-c-a-6-', 'c-a-5-3-', '2-4-7-b-', 'a---a-..'], b: [4, 1, 5, 1, 4, 1, 5, 1] };
const MARCH = { A: ['1--11-3-', '5--55---', '6-5-4-6-', '5---5---', '1--11-3-', '6--6a---', '7-6-5-7-', 'a---a---'], a: [1, 1, 4, 1, 1, 6, 5, 1], B: ['a--76-a-', '7---5---', '4-6-a-6-', '5---5---', '2-4-6-4-', '5-7-b-7-', 'b-a-7-6-', '5-5-5---'], b: [6, 3, 4, 1, 2, 5, 5, 5] };
const CHASE = { A: ['1.1.3.1.', '5-4-3-2-', '6.6.4.6.', '5-----..', '1.1.3.5.', '4-6-a-6-', '7-5-2-7-', 'a-5-1---'], a: [1, 1, 6, 5, 1, 4, 5, 1], B: ['a.a.7.6.', '5.5.4.3.', '4-6-5-4-', '5---5---', 'a.a.c.a.', '6-4-6-a-', '7-6-5-4-', '5-5-5---'], b: [6, 1, 4, 5, 6, 4, 5, 5] };
// ---------- 곡: bass 는 화음의 1(근음) 5(다섯째 음) 8(옥타브), chop 은 화음을 짚는 칸 ----------
const SONGS = {
  home: { of: THEME, bpm: 104, root: 60, lead: pluck, bass: '1...5...', chop: '..x...x.', chord: pluck, drum: { j: '..x...x.', w: '......x.' }, swing: .12 },
  plaza: { of: THEME, bpm: 114, root: 60, lead: pluck, bass: '1...5...', chop: '..x...x.', chord: pluck, drum: { k: 'x...x...', c: '..x...x.', h: 'xxxxxxxx' }, swing: .1 },
  field: { of: THEME, bpm: 120, root: 62, lead: whistle, up: 12, bass: '1..15...', chop: '..xx..x.', chord: pluck, drum: { k: 'x..x....', c: '....x...', j: 'x.xxx.xx' } },
  snow: { of: THEME, bpm: 94, root: 65, lead: bell, up: 12, bass: '1...5...', chop: 'x...x...', chord: bell, drum: { j: 'xxxxxxxx', t: 'x.......' }, swing: .16 },
  tunnel: { of: THEME, bpm: 126, root: 57, keys: MINOR, lead: reed, bass: '1.5.8.5.', chop: '..x...x.', chord: chip, drum: { k: 'x...x...', s: '..x...xx', h: 'xxxxxxxx' } },
  beach: { of: THEME, bpm: 108, root: 60, lead: steel, up: 12, bass: '1..5..8.', chop: '.xx..xx.', chord: steel, drum: { k: 'x..x..x.', W: 'x..x..x.', w: '..x.x...', j: 'xxxxxxxx' } },
  burrow: { of: THEME, bpm: 98, root: 57, keys: MINOR, lead: pizz, up: 0, bass: '1.....5.', chop: '...x...x', chord: pizz, drum: { w: 'x.....x.', W: '..x.....', t: '....x...' }, swing: .2 },
  house: { of: THEME, bpm: 102, root: 64, lead: pluck, up: 12, bass: '1...5.8.', chop: '..x..x.x', chord: bell, drum: { w: 'x.x.x.x.', W: '...x...x', c: '....x...' }, swing: .14 },
  jump: { of: JUMP, bpm: 152, root: 60, lead: chip, up: 12, bass: '1.1.5.5.', chop: '..x...x.', chord: pluck, drum: { k: 'x...x...', s: '..x...x.', h: 'xxxxxxxx' } },
  spin: { of: SPIN, bpm: 146, root: 58, lead: steel, up: 12, bass: '1..1.15.', chop: '.x.x.x.x', chord: chip, drum: { k: 'x..x..x.', c: '..x...x.', h: 'x.xxx.xx' } },
  team: { of: MARCH, bpm: 134, root: 60, lead: brass, bass: '1...5...', low: tuba, chop: '..x...x.', chord: brass, drum: { k: 'x...x...', s: '..xx..x.', H: 'x.......' } },
  chase: { of: CHASE, bpm: 156, root: 57, keys: MINOR, lead: reed, up: 12, bass: '1.11.11.', chop: '...x...x', chord: pizz, drum: { k: 'x..xx..x', s: '....x...', h: 'xxxxxxxx' } },
  final: { of: MARCH, bpm: 122, root: 62, lead: brass, bass: '1.5.1.5.', low: tuba, chop: '..x...x.', chord: bell, drum: { k: 'x...x...', s: '..x...x.', H: 'x...x...', j: 'xxxxxxxx' } },
};
// ---------- 한 칸 연주 ----------
const deg = c => '1234567'.includes(c) ? +c - 1 : 'abcdefg'.includes(c) ? c.charCodeAt(0) - 90 : 'ABCDEFG'.includes(c) ? c.charCodeAt(0) - 72 : null, FORM = 'AABA';
function beat(q, i, t, sec, key) {                                   // q: 곡, i: 처음부터 센 칸, sec: 한 칸의 길이, key: 올린 반음
  const bar = i >> 3, s = i % 8, part = FORM[(bar >> 3) % 4], m = q.of[part], ch = q.of[part.toLowerCase()][bar % 8] - 1, keys = q.keys || MAJOR, note = d => q.root + key + keys[(d % 7 + 7) % 7] + 12 * Math.floor(d / 7), row = m[bar % 8], at = t + (s % 2 ? sec * 2 * (q.swing || 0) : 0), loud = s % 4 ? .85 : 1;
  const sharp = (d, n) => q.keys && ch === 4 && (d % 7 + 7) % 7 === 6 ? n + 1 : n;                    // 단조의 다섯째 화음은 이끎음을 올린다
  const d = deg(row[s]); if (d !== null) { let n = 1; while (s + n < 8 && row[s + n] === '-') n++; q.lead(at, hz(sharp(d, note(d)) + (q.up || 0)), n * sec, .15 * loud) }
  const b = q.bass[s]; if (b !== '.') { const o = b === '1' ? 0 : b === '5' ? 4 : 7; (q.low || low)(at, hz(sharp(ch + o, note(ch + o)) - (note(ch) > 62 ? 24 : 12) - 12 * (o === 7)), sec * 1.8, .2) }
  if (q.chop[s] === 'x') for (const o of [0, 2, 4]) q.chord(at, hz(sharp(ch + o, note(ch + o))), sec * .8, .05);
  for (const k in q.drum) if (q.drum[k][s] === 'x') DRUM[k](at, loud * (part === 'B' ? 1 : .9)); if (bar % 8 === 7 && s > 4 && q.drum.k) DRUM.t(at, .5 + s * .06);
}
// ---------- 지휘: 0.35초 앞까지 미리 예약한다 ----------
const FULL = .55; let bus, want = null, cur = null, next = 0, i = 0, wait = 0, quiet = 1, fast = false, level = 50; try { level = +(localStorage.getItem('ht-music') ?? 50) } catch { }
const gain = () => sfx.off ? 0 : FULL * (level / 50) ** 1.5 * quiet, fade = (v, k) => bus.gain.setTargetAtTime(v, ctx().currentTime, k);
export const music = {
  SONGS, beat, get now() { return cur }, get level() { return level },
  // 화면마다 부른다. id 가 바뀌면 부르던 곡을 줄이고 새 곡을 처음부터 시작한다. soft 는 작게(0~1), hot 은 막판
  play(id, soft = 1, hot = false) { want = id; fast = hot; if (soft !== quiet) { quiet = soft; if (bus && cur) fade(gain(), .25) } },
  set(v) { level = v; if (bus && cur) fade(gain(), .05); try { localStorage.setItem('ht-music', v) } catch { } },
  mute() { if (bus) fade(cur ? gain() : 0, .05) },
};
setInterval(() => {
  const ac = ctx(); if (ac?.state !== 'running') return; if (!bus) { bus = ac.createGain(); bus.gain.value = 0; bus.connect(ac.destination) } const n = ac.currentTime, go = document.hidden ? null : want;
  if (cur && go && go !== cur && SONGS[go].of === SONGS[cur].of) { if (i % 8 === 0) cur = go } else if (go !== cur) { if (cur) { fade(0, .09); wait = n + .4 } cur = go; i = 0; next = 0 } if (!cur || n < wait) return; if (!next) { next = n + .08; fade(gain(), .04) } if (next < n) next = n + .05;
  const q = SONGS[cur]; while (next < n + .35) { const sec = 30 / (q.bpm * (fast ? 1.13 : 1)); if (!sfx.off) into(bus, () => beat(q, i, next, sec, fast ? 1 : 0)); next += sec; i++ }
}, 90);
