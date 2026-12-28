// 여행길의 칸과 규칙. 화면은 모른다. PC 화면(trip.js), node 시험(test/trip.js), 계산.js 가 같이 쓴다
// 칸 74개, 갈림길 3곳. 종류 S출발 B파랑 R빨강 G물건 E사건 L행운 V부엉이 D대결. 자리는 지도.svg 의 좌표
const PATH = {
  left:  ['BBGRBLBE', [[93, 537], [80, 472], [83, 407], [100, 343], [82, 280], [87, 215], [120, 159], [172, 118]]],
  snow:  ['BGBRBDBBGLB', [[231, 90], [293, 70], [357, 60], [422, 54], [487, 52], [552, 52], [617, 55], [682, 63], [746, 77], [803, 108], [818, 162]]],
  tunnel: ['ERBVRE', [[251, 160], [334, 192], [421, 210], [511, 214], [600, 208], [689, 205]]],
  mid:   ['BBDBGB', [[778, 214], [728, 263], [671, 303], [618, 348], [589, 409], [622, 470]]],
  beach:   ['BLBGBREBDGB', [[682, 418], [747, 386], [812, 376], [872, 399], [925, 439], [960, 496], [936, 567], [883, 620], [814, 654], [740, 668], [664, 660]]],
  burrow: ['BVREBV', [[690, 486], [746, 500], [778, 546], [744, 594], [684, 590], [632, 606]]],
  // 뒤에 붙인 길. 앞 칸들의 번호가 그대로 남는다. house 는 광장 앞에서 갈라지고, cape 는 바닷가 길로 이어진다
  low:   ['BDRBGVRB', [[590, 640], [528, 654], [466, 651], [405, 633], [346, 612], [288, 634], [226, 647], [165, 634]]],
  house: ['BGBELBGBDB', [[850, 238], [919, 217], [977, 198], [1042, 188], [1107, 188], [1171, 200], [1228, 232], [1256, 290], [1236, 352], [1184, 392]]],
  cape:  ['BRBGBLB', [[1212, 452], [1218, 518], [1178, 570], [1122, 604], [1060, 624], [998, 634], [937, 636]]],
};
export const N = [{ k: 'S', xy: [112, 600], next: [], p: 'start' }], at = {};
for (const [p, [ks, xy]] of Object.entries(PATH)) at[p] = [...ks].map((k, i) => N.push({ k, xy: xy[i], next: [], p }) - 1);
const link = (a, b) => N[a].next.push(b), run = ids => ids.slice(1).forEach((b, i) => link(ids[i], b)), end = a => a.at(-1);
link(0, at.left[0]); Object.values(at).forEach(run);
link(end(at.left), at.snow[0]); link(end(at.left), at.tunnel[0]); link(end(at.snow), at.mid[0]); link(end(at.tunnel), at.mid[0]);
link(at.mid[0], at.house[0]); link(end(at.house), at.cape[0]); link(end(at.cape), at.beach[7]); link(end(at.mid), at.beach[0]); link(end(at.mid), at.burrow[0]); link(end(at.beach), at.low[0]); link(end(at.burrow), at.low[0]); link(end(at.low), 0);
export const SPOT = [at.left[2], at.snow[8], at.tunnel[2], at.beach[5], at.burrow[0], at.low[3], at.house[4]], SPOTNAME = ['왕해바라기', '눈사람 쉼터', '증기 기관차', '모래성', '버섯 등불', '도토리 우체통', '쿠키 단지'], SHOP = [0, at.mid[2], at.house[6]], MAGPIE = at.mid[4];
const dist = (a, b) => { const d = { [a]: 0 }, q = [a]; for (const x of q) { if (x === b && x !== a) break; for (const y of N[x].next) if (!(y in d)) { d[y] = d[x] + 1; q.push(y) } } return d[b] };
export const D = N.map((_, a) => N.map((_, b) => dist(a, b))), LOOP = 1 + D[at.left[0]][0];   // LOOP 지름길로 한 바퀴
// 칸이 속한 곳. 라운드가 끝나면 햄스터가 선 곳들 가운데 게임이 가장 적게 열렸던 곳의 미니게임이 열린다. 같으면 많이 선 곳
export const AREA = { start: 'plaza', mid: 'plaza', low: 'plaza', left: 'field', snow: 'snow', tunnel: 'tunnel', beach: 'beach', burrow: 'burrow', house: 'house', cape: 'beach' }, AREANAME = { plaza: '그루터기 광장', field: '해바라기밭', snow: '눈 덮인 산등성이', tunnel: '기차 터널', beach: '바닷가', burrow: '땅굴', house: '사람 집' };
export const GAMEAT = { plaza: ['push', 'spin', 'hive', 'rope', 'hockey', 'pecker', 'mochi'], field: ['bowl', 'shower', 'honey', 'scare', 'rodeo', 'choir', 'flower', 'ufo'], snow: ['roll', 'sled', 'fort', 'tag', 'peak', 'climb', 'march'], tunnel: ['wheel', 'torch', 'cart', 'roof', 'pump', 'stack', 'rails'], beach: ['surf', 'cannon', 'clam', 'squid', 'soak', 'raft', 'wave'], burrow: ['dig', 'tug', 'hide', 'mole', 'nut', 'volley', 'toot'], house: ['chop', 'cat', 'sofa', 'fan', 'robot', 'puzzle', 'icing'] }, DUEL = ['push', 'spin', 'rope', 'wheel', 'dig', 'rodeo', 'climb'];
const ROUTE = { snow: '산등성이 길', tunnel: '기차 터널', beach: '바닷가 길', burrow: '땅굴', mid: '그루터기 길', house: '사람 집' };
// ---------- 규칙 숫자 ----------
export const RULE = { start: 20, key: 20, blue: 3, red: -3, die: 10, prize: { 2: [8, 3], 3: [8, 5, 2], 4: [8, 5, 3, 1], 5: [8, 6, 4, 2, 1], 6: [8, 7, 5, 3, 2, 1] }, team: [8, 2], solo: 10, rest: 6, left: 2, bonus: 2, night: 18, bag: 3, bet: 10, bump: 3, dust: 3, lap: 5, pipe: 3, aid: 8, aidEach: 2 };
// who 상대를 고르는 물건, bot 컴퓨터가 쓰고 싶은 정도
export const ITEMS = {
  wheel: { name: '쳇바퀴', cost: 8, say: '도토리 2개를 굴려 2~20칸 이동' }, gold: { name: '황금 쳇바퀴', cost: 15, say: '도토리 3개를 굴려 3~30칸 이동' }, exact: { name: '맞춤 도토리', cost: 8, say: '1~10칸 중 원하는 만큼 이동' }, gum: { name: '끈끈이 껌', cost: 3, say: '지금 선 칸에 붙임. 지나가던 상대가 거기서 멈춤' }, chili: { name: '고추씨', cost: 4, say: '고른 상대는 다음 차례에 1~3칸만 이동', who: true },
  rod: { name: '낚싯대', cost: 8, say: '고른 상대의 물건 하나를 가져옴', who: true }, straw: { name: '볼 빨대', cost: 5, say: '이번에 지나치는 상대마다 씨앗 5알을 빼앗음' }, shovel: { name: '땅굴 삽', cost: 5, say: '무작위 한 명과 자리를 바꿈. 돈 바퀴 수도 바뀜' }, owl: { name: '부엉이 피리', cost: 5, say: '고른 상대에게 부엉이를 보냄. 씨앗을 빼앗기 쉬움', who: true }, umbrella: { name: '민들레 우산', cost: 15, say: '명소 바로 앞 칸으로 날아감' },
};
const r = n => Math.random() * n | 0, any = l => l[r(l.length)], sum = l => l.reduce((a, b) => a + b, 0), shuffle = a => { for (let i = a.length; i--;) { const j = r(i + 1); [a[i], a[j]] = [a[j], a[i]] } return a };
export const rank = P => [...P].sort((a, b) => b.k - a.k || b.c - a.c), before = n => N.findIndex(m => m.next.includes(n));
export const newTrip = (laps, who) => ({ laps, over: false, round: 0, turn: null, key: any(SPOT.slice(1)), night: null, gum: {}, pipe: [], played: [], P: who.map((w, i) => ({ ...w, i, at: 0, lap: 0, c: RULE.start, k: 0, items: [], slow: false, won: 0, walk: 0, red: 0, got: 0, book: [] })) });   // book: 찍은 도장. SPOT 의 순서 번호, 보너스는 SPOT.length. 길이는 늘 k 와 같다
// 결승까지 남은 칸. 지름길로 잰다. 다 돌았으면 0
export const togo = (T, q) => (T.laps - q.lap) * LOOP - (q.at ? LOOP - D[q.at][0] : 0);
// 지금 칸에서 n칸 앞에 있을 수 있는 칸들. 갈림길 뒤로는 여럿이다. 마지막 바퀴에서는 결승(0번 칸)에서 멈춘다
export const reach = (T, q, n) => { let L = [q.at]; for (let k = 0; k < n; k++) L = [...new Set(L.flatMap(i => k && !i && q.lap + 1 >= T.laps ? 0 : N[i].next))]; return L };
// 파이프: RULE.pipe 라운드마다 무작위 칸 둘에 새로 솟는다. 한쪽은 아무 햄스터의 1~10칸 앞(그래야 가끔이라도 걸린다), 다른 쪽은 멀리 떨어진 칸이다. 한쪽에 멈추면 반대쪽으로 나오고, 지나가다 닿으면 탈지 고른다. 타면 남은 칸은 반대쪽에서 이어 걷는다. 파이프가 선 동안 그 칸의 원래 일은 없고, 타고 가도 바퀴 수는 그대로다
export const PIPEABLE = [...N.keys()].filter(i => i && N[i].p !== 'tunnel' && ![...SPOT, ...SHOP, MAGPIE].includes(i));
const newPipe = T => { const L = shuffle(PIPEABLE.filter(i => T.gum[i] === undefined && !T.P.some(q => q.at === i))), o = any(T.P), a = L.find(i => D[o.at][i] <= RULE.die) ?? L[0]; return [a, L.find(b => Math.hypot(N[b].xy[0] - N[a].xy[0], N[b].xy[1] - N[a].xy[1]) > 330)] };
export const price = T => T.night === 'half' ? RULE.key / 2 : RULE.key, areaOf = q => AREA[N[q.at].p];

// 한 판 전체. io 가 화면과 물음을 맡는다. 모두 기다렸다가(await) 다음으로 간다
// io: open() round() night(고른 것) turn(q) ask(q, { t 물음, opts [{ t 글, s 설명, off }], bot() 컴퓨터의 답 }) → 번호, roll(q, 숫자들) fly(q) near(q) step(q, 남은 칸) land(q) seeds(q, 증감) spin(q, 제목, 칸들, 번호) act(이름, q, 상대나 값. lap 한 바퀴, goal 결승, draw 씨앗 뽑기, pipes 파이프가 솟음, pipe 타고 감, grab 까치가 앞선 햄스터의 씨앗을 뭄, bring 꼴찌에게 가져다줌) game(번호, 선수들, 곳) → { place, team, win, solo } paid(증감들) bonus(제목, 사람들) final(순위)
export async function play(T, io) {
  const P = T.P, others = q => P.filter(o => o !== q);
  const give = async (q, v, quiet) => { v = Math.max(Math.round(v), -q.c); q.c += v; if (v > 0) q.got += v; if (!quiet && v) await io.seeds(q, v); return v }, take = async (q, o, v) => { v = Math.min(v, o.c); if (v) { await give(o, -v); await give(q, v) } return v };
  const addItem = async (q, id, by) => { if (q.items.length < RULE.bag) { q.items.push(id); await io.act('item', q, id, by) } else { await io.act('full', q); await give(q, 3) } };
  const target = async (q, t, list = others(q), cancel) => { const o = [...list.map(o => ({ t: o.name, s: `도장 ${o.k}, 씨앗 ${o.c}`, ham: o.ham })), ...(cancel ? [{ t: '그만두기' }] : [])], best = rank(list)[0], k = await io.ask(q, { t, opts: o, bot: () => r(3) ? list.indexOf(best) : r(list.length) }); return list[k] };
  const moveKey = async () => { T.key = any(SPOT.filter(s => s !== T.key && !P.some(q => q.at === s))) ?? any(SPOT.filter(s => s !== T.key)); await io.act('key') };
  const lap = async q => { q.lap++; if (q.lap >= T.laps) T.over = true; await io.act(q.lap < T.laps ? 'lap' : 'goal', q); await give(q, RULE.lap) }, running = q => q.lap < T.laps;
  async function owl(q) { const L = ['10알 빼앗김', '절반 빼앗김', '5알 빼앗김', '깃털과 함께 +10알'], i = r(4); await io.spin(q, '부엉이가 왔다', L, i); await io.act('owl', q, i); await give(q, [-10, -(q.c >> 1), -5, 10][i]) }
  async function stamp(q) {
    const p = price(T), name = SPOTNAME[SPOT.indexOf(T.key)]; await io.near(q); if (q.c < p) return io.act('poor', q, p);
    if (await io.ask(q, { t: `${name}. 도장을 찍을까요?`, opts: [{ t: '도장 찍기', s: `씨앗 ${p}알`, id: 'stamp' }, { t: '지나가기' }], bot: () => 0 })) return;
    await give(q, -p); q.k++; q.book.push(SPOT.indexOf(T.key)); await io.act('stamp', q); await moveKey();
  }
  async function shop(q) {
    if (q.items.length >= RULE.bag) return; const L = shuffle(Object.keys(ITEMS)).slice(0, 4).sort((a, b) => ITEMS[a].cost - ITEMS[b].cost); if (q.c < Math.min(...L.map(i => ITEMS[i].cost))) return; await io.near(q);
    const k = await io.ask(q, { t: '도토리 가게입니다', opts: [...L.map(i => ({ t: `${ITEMS[i].name} ${ITEMS[i].cost}알`, s: ITEMS[i].say, id: i, off: ITEMS[i].cost > q.c })), { t: '그냥 가기' }], bot: () => { const ok = L.filter(i => ITEMS[i].cost <= q.c - (q.c >= price(T) ? price(T) : 0)); return ok.length ? L.indexOf(any(ok)) : L.length } }); if (k < L.length) { await give(q, -ITEMS[L[k]].cost); await addItem(q, L[k]) }
  }
  async function magpie(q) {
    const rich = others(q).filter(o => o.c), marked = others(q).filter(o => o.k); if (q.c < 5 || !rich.length) return; await io.near(q);
    const k = await io.ask(q, { t: '까치가 훔쳐다 줍니다', opts: [{ t: '씨앗 훔치기', s: '5알. 5~12알을 물어 옴', id: 'seed' }, { t: '도장 훔치기', s: '40알', id: 'stamp', off: q.c < 40 || !marked.length }, { t: '그냥 가기' }], bot: () => q.c >= 40 && marked.length ? 1 : q.c < price(T) ? 0 : 2 }); if (k > 1) return;
    const o = await target(q, k ? '누구의 도장을 훔칠까요?' : '누구의 씨앗을 훔칠까요?', k ? marked : rich); await give(q, k ? -40 : -5); await io.act('magpie', q, o); if (k) { o.k--; q.k++; q.book.push(...o.book.splice(r(o.book.length), 1)); await io.act('steal', q, o) } else await take(q, o, 5 + r(8));
  }
  const ride = async (q, end) => { q.at = T.pipe[1 - end]; await io.act('pipe', q, T.pipe[end]) };
  async function item(q, id) {                                       // 쓴 결과를 { dice, fixed, suck } 로 돌려준다. 그만두면 null
    const I = ITEMS[id], drop = () => q.items.splice(q.items.indexOf(id), 1); let o = null, fixed = 0;
    if (I.who) { const L = id === 'rod' ? others(q).filter(o => o.items.length) : others(q); o = await target(q, `${I.name}: 누구에게 쓸까요?`, L, true); if (!o) return null }
    if (id === 'exact') { fixed = 1 + await io.ask(q, { t: '몇 칸 갈까요?', grid: true, opts: [...Array(10)].map((_, i) => ({ t: i + 1 + '' })), bot: () => { const d = D[q.at][T.key]; return (d > 0 && d <= 10 ? d : 10) - 1 } }) }
    drop(); if (id !== 'umbrella' && id !== 'shovel') await io.act('use', q, id);
    if (id === 'wheel') return { dice: 2 }; if (id === 'gold') return { dice: 3 }; if (id === 'exact') return { fixed }; if (id === 'straw') return { suck: true };
    if (id === 'gum') { T.gum[q.at] = q.i; await io.act('gum', q) } if (id === 'chili') { o.slow = true; await io.act('chili', q, o) } if (id === 'rod') { const x = o.items.splice(r(o.items.length), 1)[0]; await io.act('rod', q, o); await addItem(q, x) } if (id === 'owl') await owl(o);
    if (id === 'shovel') { const s = any(others(q).filter(running)); [q.at, s.at, q.lap, s.lap] = [s.at, q.at, s.lap, q.lap]; await io.act('swap', q, s) } if (id === 'umbrella') { const from = q.at, to = before(T.key); q.at = to; await io.act('jump', q, id); if (from && from !== to && D[from][0] + D[0][to] === D[from][to] && q.lap + 1 < T.laps) await lap(q) } return {};
  }
  const usable = q => q.items.map(id => ({ id, off: id === 'rod' && !others(q).some(o => o.items.length) || id === 'gum' && T.gum[q.at] !== undefined || id === 'shovel' && !others(q).some(running) }));
  const wants = q => { const d = D[q.at][T.key], rich = q.c >= price(T); for (const { id, off } of usable(q)) { if (off) continue; if (id === 'umbrella' && rich && d > 6 || id === 'exact' && rich && d <= 10 && d > 0 || (id === 'wheel' || id === 'gold') && rich && d > 5 || id === 'shovel' && q.i === rank(P).at(-1).i || ['gum', 'chili', 'rod', 'straw', 'owl'].includes(id) && r(2)) return id } };
  async function turn(q) {
    T.turn = q; await io.turn(q); let how = {}, used = false;
    for (;;) { const L = used ? [] : usable(q), k = await io.ask(q, { t: used ? '도토리를 굴리세요' : `${q.name} 차례`, roll: true, opts: [{ t: '도토리 굴리기', id: 'roll' }, ...L.map(({ id, off }) => ({ t: ITEMS[id].name, s: ITEMS[id].say, off, id }))], bot: () => 1 + L.findIndex(l => l.id === wants(q)) }); if (!k) break; const h = await item(q, L[k - 1].id); if (h) { how = h; used = true; if (h.fixed) break } }
    const roll = how.fixed ? [how.fixed] : [...Array(q.slow ? 1 : how.dice || 1)].map(() => 1 + r(q.slow ? 3 : RULE.die)); q.slow = false; await io.roll(q, roll, !!how.fixed); await io.fly(q);
    for (let left = sum(roll); left > 0;) {
      const nx = N[q.at].next; let to = nx[0]; if (nx.length > 1) { const d = nx.map(b => 1 + (b === T.key ? 0 : D[b][T.key])); to = nx[await io.ask(q, { t: '어느 길로 갈까요?', fork: nx, opts: nx.map((b, i) => ({ t: ROUTE[N[b].p], s: `명소까지 ${d[i]}칸` })), bot: () => q.c >= price(T) * .7 ? +(d[1] < d[0]) : +!r(3) })] }
      q.at = to; q.walk++; left--; await io.step(q, left); if (how.suck) for (const o of others(q)) if (o.at === to && o.c) { await io.act('suck', q, o); await take(q, o, 5) }
      if (!to) { await lap(q); if (!running(q)) break }
      const stop = to === T.key || SHOP.includes(to) || to === MAGPIE; if (to === T.key) await stamp(q); if (SHOP.includes(to)) await shop(q); if (to === MAGPIE) await magpie(q); if (T.gum[to] !== undefined && T.gum[to] !== q.i) { delete T.gum[to]; if (left) { left = 0; await io.act('stuck', q) } } const end = left ? T.pipe.indexOf(to) : -1; if (end >= 0) { const far = [T.pipe[1 - end], to].map(i => D[i][T.key]); if (!await io.ask(q, { t: '파이프를 탈까요?', opts: [{ t: '파이프 타기', s: `나가면 명소까지 ${far[0]}칸`, id: 'pipe' }, { t: '그냥 걷기', s: `여기서 명소까지 ${far[1]}칸` }], bot: () => +(far[0] > far[1]) })) await ride(q, end) } if (left && (stop || end >= 0)) await io.fly(q);
    }
    const end = T.pipe.indexOf(q.at), n = end < 0 ? N[q.at] : { k: 'P' }; if (end < 0) await io.land(q); else await ride(q, end);
    const x2 = T.night === 'double' ? 2 : 1, others0 = others(q).filter(o => o.at === q.at);
    if (n.k === 'B') await give(q, RULE.blue * x2); if (n.k === 'R') { q.red++; await give(q, RULE.red * x2) } if (n.k === 'G') await addItem(q, any(Object.keys(ITEMS))); if (n.k === 'L') { const v = any([5, 8, 10]); await io.act('draw', q, v); await give(q, v) } if (n.k === 'V') await owl(q);
    if (n.k === 'E') { if (n.p === 'left') { q.at = 0; await io.act('fling', q) } if (n.p === 'tunnel') { const L = P.filter(o => N[o.at].p === 'tunnel'); await io.act('train', q, L); L.forEach(o => o.at = at.mid[0]); await io.act('arrive', q, L) } if (n.p === 'beach') { const go = 3 + r(6); await io.act('wave', q, go); for (let i = 0; i < go; i++) q.at = N[q.at].next[0]; await io.act('washed', q) } if (n.p === 'house') { await io.act('vacuum', q); const L = P.map(() => 0); for (const o of others(q)) { const v = await give(o, -RULE.dust, true); L[o.i] = v; L[q.i] -= v } await give(q, L[q.i], true); await io.paid(L) } if (n.p === 'burrow') { await io.act('quake', q); await moveKey() } }
    if (n.k === 'D') { const o = await target(q, '누구와 겨룰까요?'), bet = Math.min(RULE.bet, q.c, o.c), id = any(io.games(DUEL)); await io.act('duel', q, o); const R = await io.game(id, [q, o], '대결'), w = R.place[0] === R.place[1] ? null : R.place[0] === 1 ? q : o, l = w === q ? o : q; if (w) { const v = bet >= 3 ? bet : 5; if (bet >= 3) await give(l, -v, true); await give(w, v, true); await io.paid([q, o].map(p => p === w ? v : bet >= 3 ? -v : 0)) } else await io.paid([0, 0]) }
    else if (others0.length && q.at !== 0 && n.k !== 'E') { const o = any(others0), w = await io.bump(q, o); if (w) await take(w, w === q ? o : q, RULE.bump) }
  }
  // 뒤처진 쪽 돕기: RULE.aidEach 라운드마다 까치가 가장 앞선 햄스터의 씨앗을 꼴찌에게 물어다 준다. 앞선 쪽이 빈털터리면 그다음 햄스터의 것을 문다. 모두 똑같으면 오지 않는다. 해가 질 때는 꼴찌가 민들레 우산을 받는다
  async function aid() { const L = rank(P), q = L.at(-1), o = L.find(o => o.c); if (!o || o.k === q.k && o.c === q.c) return; const v = Math.min(RULE.aid, o.c); await io.act('grab', q, o); await give(o, -v); await io.act('bring', q, v); await give(q, v) }
  async function round() {
    const seen = {}; P.forEach(q => { const a = areaOf(q); seen[a] = (seen[a] || 0) + 1 }); const all = io.games(Object.values(GAMEAT).flat()); if (all.every(g => T.played.includes(g))) T.played.length = 0;
    const fresh = all.filter(g => !T.played.includes(g)), free = a => fresh.filter(g => GAMEAT[a].includes(g)), done = a => T.played.filter(g => GAMEAT[a].includes(g)).length, area = shuffle(Object.keys(seen)).filter(a => free(a).length).sort((a, b) => done(a) - done(b) || seen[b] - seen[a])[0], id = any(area ? free(area) : fresh), where = Object.keys(GAMEAT).find(a => GAMEAT[a].includes(id)); T.played.push(id); T.turn = null; await io.act('game', null, where);
    const R = await io.game(id, P, AREANAME[where]), n = P.length, pay = P.map((q, i) => R.solo !== undefined ? (R.solo === i ? (R.win ? RULE.solo : RULE.left) : R.win ? RULE.left : RULE.rest) : R.team ? (R.win < 0 ? 5 : RULE.team[R.team[i] === R.win ? 0 : 1]) : RULE.prize[n][R.place[i] - 1]);
    P.forEach((q, i) => { if (R.solo !== undefined ? R.solo === i && R.win : R.team ? R.team[i] === R.win : R.place[i] === 1) q.won++ }); for (const q of P) await give(q, pay[q.i], true); await io.paid(pay);
  }
  await io.open();
  for (T.round = 1; !T.over; T.round++) {
    if (!T.night && Math.min(...P.map(q => togo(T, q))) <= RULE.night) { const L = ['파랑·빨강 두 배', '도장 반값', '파랑·빨강 두 배'], i = r(3), q = rank(P).at(-1); await io.night(); await io.spin(q, '해가 집니다. 결승이 가깝습니다', L, i); T.night = i === 1 ? 'half' : 'double'; await addItem(q, 'umbrella', '꼴찌에게 주는 선물') }
    await io.round(); if (T.round % RULE.pipe === 0) { T.pipe = newPipe(T); await io.act('pipes') } if (T.round % RULE.aidEach === 0) await aid(); for (const q of P) await turn(q); await round();
  }
  T.turn = null; const B = [['won', '미니게임 왕', '번 이김'], ['walk', '가장 많이 걸은 햄스터', '칸'], ['red', '빨간 칸 단골', '번 섬'], ['got', '씨앗 부자', '알 모음']];
  for (const [f, t, u] of shuffle(B).slice(0, RULE.bonus)) { const m = Math.max(...P.map(q => q[f])), w = P.filter(q => q[f] === m); if (!m) continue; w.forEach(q => { q.k++; q.book.push(SPOT.length) }); await io.bonus(t, w, m + u) }
  await io.final(rank(P));
}
