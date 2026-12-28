// 게임 설명과 그림: 칸 그림, 물건과 씨앗 아이콘, 명소마다 다른 도장, 설명 다섯 쪽. PC 화면(trip.js, map.js)과 휴대폰(phone.html)이 같이 쓴다
// 숫자는 board.js 의 규칙에서 가져온다. h() 는 net.js 에 있다
import { ITEMS, RULE, SPOTNAME } from './board.js';
// ---------- 칸 ----------
export const KIND = { S: ['#fff6df', '#c9352b'], B: ['#2f7fe0', '#fff'], R: ['#e23b3b', '#fff'], G: ['#2fae6a', '#fff'], E: ['#8a4fd0', '#fff'], L: ['#ffc52e', '#7a3d00'], V: ['#24324f', '#ffd35a'], D: ['#ff8420', '#3a1600'] };
export const TILE = {
  B: ['파랑 칸', `씨앗 ${RULE.blue}알을 받습니다`], R: ['빨강 칸', `씨앗 ${-RULE.red}알을 잃습니다`], G: ['물건 칸', '물건 하나를 받습니다'], L: ['행운 칸', '해바라기씨 다발에서 하나를 뽑습니다. 5알, 8알, 10알 중 하나입니다'], V: ['부엉이 칸', '부엉이가 씨앗을 빼앗아 갑니다. 가끔은 10알을 줍니다'], D: ['대결 칸', `한 명을 골라 씨앗 ${RULE.bet}알을 걸고 1대1로 겨룹니다`], E: ['사건 칸', '있는 곳마다 다른 일이 일어납니다'], S: ['출발 칸', `지날 때마다 한 바퀴를 돈 것으로 치고 씨앗 ${RULE.lap}알을 줍니다`],
};
export const EVENT = { left: '꽃대가 튕겨 출발 칸으로 날아갑니다', tunnel: '기차가 터널 안의 모두를 다음 역으로 태워 갑니다', beach: '파도를 타고 3~8칸 앞으로 갑니다', burrow: '땅이 무너져 명소가 다른 곳으로 옮겨 갑니다', house: `로봇 청소기가 다른 햄스터 모두의 씨앗을 ${RULE.dust}알씩 빨아다 줍니다` };
export const tileSay = n => n.k === 'E' ? `사건 칸: ${EVENT[n.p] || EVENT.beach}` : `${TILE[n.k][0]}: ${TILE[n.k][1]}`;
export function tile(k) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), [bg, ink] = KIND[k]; c.width = c.height = 256; g.translate(128, 128); g.fillStyle = '#e9d3a6'; g.beginPath(); g.arc(0, 0, 128, 0, 7); g.fill(); for (let r = 124; r > 100; r -= 5) { g.strokeStyle = r % 2 ? '#a98452' : '#c6a272'; g.lineWidth = 1.6; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke() }
  g.fillStyle = bg; g.beginPath(); g.arc(0, 0, 103, 0, 7); g.fill(); g.fillStyle = ink; g.strokeStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineCap = g.lineJoin = 'round'; const T = (t, s, y = 6) => { g.font = `${s}px 'Do Hyeon','Malgun Gothic',sans-serif`; g.fillText(t, 0, y) }, dot = (x, y, r, f = ink) => { g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill() };
  if (k === 'S') T('출발', 88); if (k === 'B') T('+3', 124); if (k === 'R') T('−3', 124); if (k === 'E') T('!', 170, 10); if (k === 'D') T('대결', 88);
  if (k === 'L') { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 32 : 78; g.lineTo(Math.cos(a) * r, Math.sin(a) * r + 4) } g.closePath(); g.fill() }
  if (k === 'G') { g.fillRect(-56, -14, 112, 72); g.fillRect(-66, -42, 132, 28); g.fillStyle = bg; g.fillRect(-9, -42, 18, 100); g.lineWidth = 13; for (const s of [1, -1]) { g.beginPath(); g.ellipse(s * 26, -58, 24, 14, s * .5, 0, 7); g.stroke() } }
  if (k === 'V') { g.beginPath(); g.moveTo(-62, -62); g.quadraticCurveTo(0, -26, 62, -62); g.quadraticCurveTo(74, 70, 0, 74); g.quadraticCurveTo(-74, 70, -62, -62); g.fill(); for (const s of [1, -1]) { dot(s * 27, -8, 25, '#fff'); dot(s * 27, -8, 12, '#1a1a1a') } g.fillStyle = '#ff8420'; g.beginPath(); g.moveTo(-11, 14); g.lineTo(11, 14); g.lineTo(0, 36); g.fill() }
  return c;
}
// ---------- 아이콘: 가로세로 64 ----------
const L = (d, c, w, more = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`, A = (d, c, more = '') => `<path d="${d}" fill="${c}" ${more}/>`, O = (x, y, r, c, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" ${more}/>`, E = (x, y, a, b, c, t = 0) => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${c}" transform="rotate(${t} ${x} ${y})"/>`, ray = (n, f) => [...Array(n)].map((_, i) => f(i * 6.2832 / n, i)).join(''), at = (x, y, a, r) => `${(x + Math.sin(a) * r).toFixed(1)} ${(y - Math.cos(a) * r).toFixed(1)}`;
const badge = t => O(50, 50, 13, '#c9352b') + `<text x="50" y="57" text-anchor="middle" font-size="20" fill="#fff" font-family="'Do Hyeon','Malgun Gothic',sans-serif">${t}</text>`;
const acorn = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})">${A('M-17 -3h34c0 17-9 26-17 31-8-5-17-14-17-31z', '#cf8a3f')}${A('M-11 2c0 11 4 18 8 22', 'none', 'stroke="#f0bf7a" stroke-width="4" stroke-linecap="round"')}${A('M-21 -2c0-14 9-20 21-20s21 6 21 20c0 3-42 3-42 0z', '#6e4a26')}${L('M0 -22v-7', '#6e4a26', 5)}${L('M-12 -8l5 -5M0 -8l5 -5M11 -7l4 -5M-3 -15l4 -3', '#a47a48', 3)}</g>`;
const wheel = c => L('M14 60l18 -28 18 28', '#8a6238', 6) + `<circle cx="32" cy="28" r="22" fill="#fff" stroke="${c}" stroke-width="7"/>` + L('M32 8v40M12 28h40M18 14l28 28M46 14l-28 28', c, 3) + O(32, 28, 6, '#8a6238');
const seed = (x, y, s, t = 0) => `<g transform="translate(${x} ${y}) rotate(${t}) scale(${s})">${A('M0 -28C15 -13 20 3 16 16 12 28 -12 28 -16 16 -20 3 -15 -13 0 -28z', '#2a2622', 'stroke="#f3ead6" stroke-width="3.5"')}${L('M0 -19v40M-8 -9c-4 9-4 17-1 25M8 -9c4 9 4 17 1 25', '#f3ead6', 4)}</g>`;
const owl = A('M12 13q20 11 40 0 7 47-20 47T12 13z', '#7a5636') + O(23, 29, 10, '#fff') + O(41, 29, 10, '#fff') + O(24, 29, 5, '#1a1a1a') + O(40, 29, 5, '#1a1a1a') + A('M27 37h10l-5 9z', '#ff8420') + L('M24 51l3 3M31 51l3 3M38 51l3 3', '#e8d3ae', 3);
const paw = c => E(32, 40, 12, 10, c) + E(17, 28, 5, 6.5, c, -20) + E(26, 20, 5, 7, c) + E(38, 20, 5, 7, c) + E(47, 28, 5, 6.5, c, 20);
// 햄스터 얼굴
const pet = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})">${O(-13, -14, 6, '#e8a050') + O(13, -14, 6, '#e8a050') + O(-13, -14, 3, '#f2b8a8') + O(13, -14, 3, '#f2b8a8') + E(0, 0, 20, 17, '#e8a050') + E(0, 6, 15, 10, '#fff2dc') + O(-8, -2, 3, '#1a1210') + O(8, -2, 3, '#1a1210') + E(0, 4, 2.4, 1.8, '#d9707a') + L('M-4 8q4 4 8 0', '#7a4a34', 2)}</g>`;
const ICON = {
  map: A('M4 14l18 -7 20 7 18 -7v43l-18 7 -20 -7 -18 7z', '#fff2dc') + A('M22 7l20 7v43l-20 -7z', '#cfe3a0') + L('M10 44c8 -4 6 -14 15 -15s10 8 18 4 4 -10 9 -13', '#e23b3b', 4, 'stroke-dasharray="1 8"') + O(10, 44, 4.5, '#2f7fe0') + A('M52 8a8 8 0 0 1 8 8c0 6 -8 13 -8 13s-8 -7 -8 -13a8 8 0 0 1 8 -8z', '#ffc52e', 'stroke="#a35a00" stroke-width="2"'),
  seed: seed(32, 32, 1.05), roll: acorn(32, 34, 1.05), stamp: O(32, 32, 30, '#a35a00') + O(32, 32, 26, '#ffc52e') + paw('#a35a00'),
  wheel: wheel('#2f7fe0') + badge(2), gold: wheel('#e8a21e') + badge(3), exact: O(32, 32, 27, '#fff', 'stroke="#c9352b" stroke-width="5"') + L('M32 1v12M32 51v12M1 32h12M51 32h12', '#c9352b', 5) + acorn(32, 33, .72),
  gum: A('M5 43c0-9 10-8 12-15s1-19 12-19 8 11 13 14 17-1 18 9-6 9-4 15-7 12-16 9-13 5-20 3S5 52 5 43z', '#ff7ab0') + E(27, 22, 4, 8, '#ffc9de', 18) + O(24, 40, 4, '#e0508c') + O(38, 42, 3, '#e0508c'),
  chili: A('M17 21c10 -10 29 -3 34 14 3 11 0 20 -7 25 1 -13 -7 -19 -18 -21 -10 -2 -16 -9 -9 -18z', '#e2341d') + L('M26 24c9 0 16 6 18 14', '#ff9a7a', 4) + L('M20 20c-4 -3 -6 -8 -5 -14', '#3f8f3a', 6) + A('M12 18q8 -6 14 2 -6 6 -12 4z', '#3f8f3a') + A('M12 60c-9 -7 -3 -13 0 -19 2 5 10 11 0 19z', '#ff9d2e'),
  rod: L('M7 58L43 9', '#8a5a2c', 5) + L('M43 9c13 3 13 16 11 30', '#8d9aa5', 2.5) + L('M54 39v9a6 6 0 0 1 -12 0', '#4a545e', 4.5) + O(19, 44, 7, '#c9352b') + O(19, 44, 2.5, '#fff'),
  straw: L('M12 47L34 21 53 13', '#fff', 11) + L('M12 47L34 21 53 13', '#e23b3b', 11, 'stroke-dasharray="1 15" style="stroke-linecap:butt" stroke-dashoffset="-3"') + L('M12 47L34 21 53 13', '#e23b3b', 11, 'stroke-dasharray="6 9" style="stroke-linecap:butt"') + seed(12, 51, .42, 20) + seed(29, 55, .34, -30) + seed(41, 46, .3, 60),
  shovel: L('M46 18L30 34', '#8a5a2c', 6) + L('M41 9l14 14', '#8a5a2c', 7) + A('M33 25l9 9c-3 15 -13 24 -33 27C11 41 19 28 33 25z', '#8d9aa5') + L('M32 33c-8 4 -13 10 -15 19', '#dfe6ea', 4),
  owl: `<g transform="translate(-4 7) scale(.86)">${owl}</g>` + L('M49 32V7l10 5', '#e8a21e', 5) + O(45, 32, 6, '#e8a21e'),
  umbrella: ray(9, (_, i) => { const a = (i - 4) * .33; return L(`M32 34L${at(32, 34, a, 27)}`, '#b9c7b0', 2.5) + O(...at(32, 34, a, 27).split(' '), 4.5, '#fff', 'stroke="#b9c7b0" stroke-width="1.5"') }) + L('M32 34v17', '#8a9a6a', 4) + E(32, 54, 5, 8, '#7a5636'),
  spot: A('M20 58L24 6h16l4 52z', '#ffc52e', 'opacity=".55"') + E(32, 57, 22, 6, '#a9783f') + E(32, 55, 22, 6, '#ffe39a') + `<g transform="translate(14 14) scale(.56)">${O(32, 32, 30, '#a35a00') + O(32, 32, 25, '#ffc52e') + paw('#a35a00')}</g>`,
  shop: A('M8 30h48v28H8z', '#a9783f') + A('M14 36h36v13H14z', '#4a3018') + [14, 26, 38].map((x, i) => O(x + 6, 46, 5, ['#e23b3b', '#ffc52e', '#2fae6a'][i])).join('') + A('M8 49h48v9H8z', '#e0bb7f') + A('M4 30C4 12 20 7 32 7s28 5 28 23z', '#6e4a26') + L('M32 7V2M16 22l6 -6M30 22l6 -6M43 23l5 -6', '#a47a48', 4),
  pipe: L('M17 40V24a15 15 0 0 1 30 0v16', '#8fe9df', 13, 'opacity=".75"') + L('M17 26v-2a15 15 0 0 1 30 0v2', '#fff', 3, 'stroke-dasharray="5 7"') + [17, 47].map(x => A(`M${x - 10} 42h20v18h-20z`, '#12a99c') + A(`M${x - 13} 34h26v10h-26z`, '#ffc52e')).join(''),
  magpie: A('M4 58L26 34l9 8z', '#1c3a5c') + E(35, 34, 17, 13, '#15161c', -25) + E(39, 39, 11, 7, '#fff', -25) + O(46, 20, 10, '#15161c') + A('M54 16l9 5 -9 4z', '#ff9d2e') + O(48, 18, 2.6, '#fff') + L('M36 47v11M42 45v13', '#ff9d2e', 3) + seed(58, 33, .26, 30),
  bump: O(15, 38, 13, '#2f7fe0') + O(49, 38, 13, '#e23b3b') + A('M32 4l4 13 11 -7 -5 12 -10 -3 -10 3 -5 -12 11 7z', '#ffc52e') + O(13, 36, 2.5, '#fff') + O(51, 36, 2.5, '#fff'),
  cheer: A('M8 26L42 9v40L8 38z', '#ff8420') + A('M42 9q9 20 0 40 -7 -20 0 -40z', '#ffc52e') + L('M16 40l5 15h7l-3 -13', '#c9352b', 6) + L('M52 18l8 -5M54 29h9M52 40l8 5', '#2f7fe0', 4),
  ...Object.fromEntries([
    ['spin', pet(32, 38, 1) + L('M8 34a25 9 0 0 1 48 0', '#2f7fe0', 4.5) + A('M60 26l-1 13 -11 -7z', '#2f7fe0')],
    ['hips', E(32, 34, 21, 19, '#e8a050') + E(32, 40, 13, 11, '#fff2dc') + E(32, 27, 4, 5, '#d98a8a') + E(22, 55, 6, 4, '#d98a8a') + E(42, 55, 6, 4, '#d98a8a') + L('M7 26q-5 9 0 18M57 26q5 9 0 18', '#e23b3b', 4.5)],
    ['hop', pet(32, 26, .95) + E(32, 58, 16, 4, '#0000003a') + L('M8 50V34M3 39l5 -6 5 6M56 50V34M51 39l5 -6 5 6', '#2fae6a', 4.5)],
    ['horse', pet(30, 41, .92) + L('M44 24C40 8 60 2 58 14S38 20 36 10', '#8a5a2c', 4) + L('M5 58h10M20 60h9', '#c98f56', 4)],
    ['flip', `<g transform="rotate(180 32 32)">${pet(32, 32, .82)}</g>` + L('M10 50A29 29 0 0 1 14 12', '#8b46d8', 4.5) + A('M20 5l-1 13 -11 -7z', '#8b46d8') + L('M54 14A29 29 0 0 1 50 52', '#8b46d8', 4.5) + A('M44 59l1 -13 11 7z', '#8b46d8')],
    ['dance', pet(26, 38, .95) + L('M46 30V8l12 -4v20', '#8b46d8', 4) + E(42, 31, 5, 4, '#8b46d8') + E(54, 25, 5, 4, '#8b46d8')],
  ]),
  game: A('M24 58h16V22H24z', '#ffc52e') + A('M6 58h18V34H6z', '#c9d3d8') + A('M40 58h18V42H40z', '#d59a5a') + A('M32 2l4 7 8 1 -6 6 2 8 -8 -4 -8 4 2 -8 -6 -6 8 -1z', '#e23b3b'),
  night: A('M42 6A27 27 0 1 0 58 42 22 22 0 0 1 42 6z', '#ffd35a') + O(47, 18, 2.6, '#fff6df') + O(56, 28, 2, '#fff6df') + O(52, 8, 1.8, '#fff6df'),
  bonus: A('M6 50L4 18l15 12L32 8l13 22 15 -12 -2 32z', '#ffc52e') + A('M6 50h52v8H6z', '#e8a21e') + O(32, 42, 5, '#c9352b') + O(17, 43, 3.5, '#2f7fe0') + O(47, 43, 3.5, '#2f7fe0'),
};
export const svg = (s, box = 64) => { const e = document.createElement('span'); e.className = 'ic'; e.innerHTML = `<svg viewBox="0 0 ${box} ${box}" aria-hidden="true">${s}</svg>`; return e }, icon = id => svg(ICON[id]);
// 춤: 그림 이름과 이름. trip.js 의 STEP 과 같은 차례
export const JIG = [['spin', '빙글빙글'], ['hips', '엉덩이춤'], ['hop', '콩콩춤'], ['horse', '말춤'], ['flip', '공중제비']];
// ---------- 도장: 명소와 보너스. 가로세로 100, 잉크 한 색. 비어 있으면 흐린 자리만 ----------
const P = '#fff6df', INK = ['#d07c00', '#2a78bd', '#2f6b46', '#b0601c', '#7546bd', '#bf3b28', '#c2477f', '#b98a00'], ART = [
  c => ray(14, a => E(50 + Math.sin(a) * 21, 45 - Math.cos(a) * 21, 5, 11, c, a * 57.3)) + O(50, 45, 14, c, `stroke="${P}" stroke-width="2.5"`) + ray(6, a => O(50 + Math.sin(a) * 7, 45 - Math.cos(a) * 7, 1.9, P)) + O(50, 45, 1.9, P),
  c => O(50, 59, 15, c) + O(50, 36, 11, c, `stroke="${P}" stroke-width="2.5"`) + A('M36 27h28v-4H58V11H42v12H36z', c) + O(46, 34, 1.8, P) + O(54, 34, 1.8, P) + A('M50 37l9 2 -9 2z', P) + O(50, 54, 1.9, P) + O(50, 61, 1.9, P) + L('M35 52L23 43M65 52l12 -9', c, 3.5),
  c => A('M22 28h20v30H22z', c) + A('M42 38h30v20H42z', c) + A('M60 38V24h8v14zM57 20h14v5H57z', c) + A('M27 33h10v10H27z', P) + A('M72 58l9 7H22v-7z', c) + O(31, 66, 8, c, `stroke="${P}" stroke-width="2.5"`) + O(52, 68, 6, c, `stroke="${P}" stroke-width="2.5"`) + O(68, 68, 6, c, `stroke="${P}" stroke-width="2.5"`) + O(74, 17, 3.5, c) + O(80, 23, 2.5, c),
  c => A('M24 70V42h10v8h8V34h16v16h8v-8h10v28z', c) + A('M21 42l8 -13 8 13zM63 42l8 -13 8 13zM39 34l11 -15 11 15z', c) + L('M50 20V9', c, 2.5) + A('M50 9l11 4 -11 4z', c) + A('M44 70V60a6 6 0 0 1 12 0v10z', P) + O(29, 48, 2, P) + O(71, 48, 2, P) + O(50, 42, 2.5, P),
  c => A('M24 46C24 28 36 19 50 19s26 9 26 27c0 4 -52 4 -52 0z', c) + A('M43 50h14l4 20H39z', c) + O(39, 37, 4, P) + O(52, 30, 4.5, P) + O(63, 39, 3.5, P) + L('M50 14V7M31 19l-5 -6M69 19l5 -6M18 34l-7 -3M82 34l7 -3', c, 3) + A('M64 58c0 -7 14 -7 14 0zM69 59h4v11h-4z', c),
  c => A('M46 58h8v14h-8z', c) + A('M30 36h40c0 16 -10 24 -20 28 -10 -4 -20 -12 -20 -28z', c) + A('M26 34c0 -13 11 -19 24 -19s24 6 24 19z', c) + L('M50 15V8', c, 4) + L('M28 35.5h44', P, 2.5) + A('M39 43h22v5H39z', P) + L('M73 50V36M74 36h9v7h-9', c, 3.5),
  c => A('M30 30h40v5c7 6 8 12 8 20 0 12 -3 17 -9 17H31c-6 0 -9 -5 -9 -17 0 -8 1 -14 8 -20z', c) + A('M27 17h46v10H27z', c) + O(50, 13, 4.5, c) + O(41, 58, 9.5, P) + O(60, 53, 9.5, P) + [[38, 55], [44, 58], [40, 62], [57, 50], [63, 52], [59, 57]].map(([x, y]) => O(x, y, 1.8, c)).join('') + L('M34 38h32', P, 2),
  c => A('M26 62L22 30l14 12L50 18l14 24 14 -12 -4 32z', c) + A('M26 65h48v6H26z', c) + O(50, 52, 4, P) + O(37, 54, 2.5, P) + O(63, 54, 2.5, P),
]; export const STAMPNAME = [...SPOTNAME, '보너스'];
export function stamp(i, empty) {
  const c = empty ? '#b9ab88' : INK[i], n = STAMPNAME[i], e = svg(`<g ${empty ? 'opacity=".55"' : ''}><circle cx="50" cy="50" r="46.5" fill="none" stroke="${c}" stroke-width="${empty ? 2.5 : 4}" ${empty ? 'stroke-dasharray="7 6"' : ''}/>${empty ? '' : `<circle cx="50" cy="50" r="41.5" fill="none" stroke="${c}" stroke-width="1.5"/>`}<g transform="translate(50 42) scale(.84) translate(-50 -42)">${ART[i](c)}</g><text x="50" y="82" text-anchor="middle" font-size="${n.length > 5 ? 10.5 : 12}" fill="${c}" font-family="'Do Hyeon','Malgun Gothic',sans-serif">${n}</text></g>`, 100); e.classList.add('seal'); if (!empty) e.style.transform = `rotate(${[-9, 7, -5, 10, -7, 6, 8, -4][i]}deg)`; return e;
}
// 스탬프북: 명소마다 한 칸. 같은 곳에서 여러 번 찍으면 몇 번인지 붙고, 보너스 도장은 받았을 때만 나온다
export const stampbook = list => h('div', 'book', STAMPNAME.map((_, i) => { const n = list.filter(x => x === i).length; return n || i < SPOTNAME.length ? h('div', n ? 'got' : '', stamp(i, !n), n > 1 && h('b', 'times', '×' + n)) : null }).filter(Boolean));
// ---------- 설명 다섯 쪽: 줄마다 [그림, 이름, 말] ----------
export const pages = (laps = 2, price = RULE.key) => [
  { t: '이기는 법', sub: '도장이 가장 많은 햄스터가 우승합니다. 같으면 씨앗이 많은 쪽이 이깁니다.', rows: [
    [icon('seed'), '해바라기씨', `돈입니다. ${RULE.start}알로 시작합니다. 파랑 칸과 미니게임에서 모읍니다.`], [icon('spot'), '명소', '금빛 기둥이 선 곳입니다. 일곱 곳 중 한 곳만 열립니다.'], [stamp(1), '도장', `명소에 닿으면 씨앗 ${price}알로 도장 하나를 찍습니다. 그러면 명소가 다른 곳으로 옮겨 갑니다.`],
    [icon('magpie'), '꼴찌 돕기', `${RULE.aidEach}라운드마다 까치가 가장 앞선 햄스터의 씨앗 ${RULE.aid}알을 꼴찌에게 물어다 줍니다. 해가 지면 꼴찌는 민들레 우산도 받습니다.`]] },
  { t: '여행 순서', sub: `누군가 섬을 ${laps}바퀴 돌면, 남은 차례와 미니게임까지 하고 끝납니다.`, rows: [
    [icon('roll'), '도토리 굴리기', `내 차례에 굴려 1~${RULE.die}칸 갑니다. 전체 맵 보기로 섬을 먼저 봐도 됩니다.`], [tile('B'), '칸', '멈춘 칸에 따라 씨앗이나 물건을 얻거나 잃습니다.'], [icon('game'), '미니게임', `모두 한 번씩 움직이면 다 같이 합니다. 1등은 씨앗 ${RULE.prize[4][0]}알을 받습니다.`],
    [tile('S'), '출발 칸이자 결승', `지날 때마다 한 바퀴입니다. 씨앗 ${RULE.lap}알을 받고 가게에 들릅니다.`], [icon('night'), '해가 지면', `앞선 햄스터가 결승 ${RULE.night}칸 앞에 오면 밤이 됩니다. 파랑과 빨강이 두 배가 되거나 도장이 반값이 됩니다.`], [icon('bonus'), '보너스 도장', `다 끝나면 ${RULE.bonus}개를 더 줍니다. 미니게임을 많이 이기거나 많이 걸은 햄스터 등이 받습니다.`]] },
  { t: '칸', sub: '멈춘 칸에서 이런 일이 일어납니다.', rows: [...'BRGLVD'].map(k => [tile(k), ...TILE[k]]).concat([[tile('E'), '사건 칸', '해바라기밭은 출발 칸으로 튕기고, 터널은 기차를 타고, 바닷가는 파도에 밀려 앞으로 가고, 땅굴은 명소를 옮기고, 사람 집은 로봇 청소기가 남의 씨앗을 빨아다 줍니다']]) },
  { t: '길에서 만나는 것', sub: '가게, 까치, 파이프는 지나가기만 해도 들릅니다. 칸 수는 줄지 않습니다.', rows: [
    [icon('shop'), '도토리 가게', '씨앗으로 물건을 삽니다. 세 곳에 있습니다.'], [icon('magpie'), '까치', '씨앗 5알을 주면 남의 씨앗 5~12알을, 40알을 주면 남의 도장 하나를 훔쳐다 줍니다.'], [icon('pipe'), '파이프', `${RULE.pipe}라운드마다 아무 칸 두 곳에 솟습니다. 한쪽에 멈추면 반대쪽으로 나옵니다. 지나갈 때는 탈지 고릅니다.`], [icon('bump'), '깜짝 대결', `다른 햄스터가 있는 칸에 멈추면 8가지 중 하나로 겨룹니다. 방법은 그때 보여 줍니다. 이긴 쪽이 씨앗 ${RULE.bump}알을 가져갑니다.`], [icon('dance'), '감정표현과 응원', '휴대폰에서 춤 다섯 가지를 고릅니다. 남의 차례에는 응원도 합니다.']] },
  { t: '물건', sub: `내 차례에 굴리기 전 하나만 씁니다. ${RULE.bag}개까지 가집니다.`, many: true, rows: Object.entries(ITEMS).map(([id, I]) => [icon(id), I.name, I.say, I.cost]) },
];
export const leaf = q => h('div', 'leaf' + (q.many ? ' many' : q.rows.length > 5 ? ' tight' : ''), h('h2', '', q.t), h('p', 'sub', q.sub), h('ul', '', q.rows.map(([pic, name, say, cost]) => h('li', '', pic, h('div', '', h('b', '', name, cost && h('i', 'cost', icon('seed'), cost + '')), h('p', '', say))))));
