// PC 화면(index.html)과 휴대폰(phone.html)이 같이 쓰는 통신
// 1) 공용 중계 서버(MQTT): 방에 들어오기, 사진, 화면 바꾸기. 느리지만(150~300 ms) 어디서나 된다
// 2) 직접 연결(WebRTC): 조이스틱과 기울기. 중계로 서로를 찾은 뒤 휴대폰과 PC가 바로 잇는다
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', enc = s => new TextEncoder().encode(s);
const rand = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => ABC[b % 32]).join('');
const APP = 'hamster-trip', VER = new URL(document.currentScript.src).search;
// ---------- 중계: 공용 MQTT 서버 두 곳에 동시에 붙는다. 하나가 죽어도 게임은 이어진다 ----------
// 내용은 방 코드로 만든 키로 암호화한다. ponytail: 공용 무료 서버라 보장은 없다. 자주 쓰게 되면 여기 주소만 전용 서버로 교체.
const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
let key, base, nets = [];
async function useRoom(code) {
  const m = await crypto.subtle.importKey('raw', enc(code), 'PBKDF2', false, ['deriveBits']);
  const b = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc(APP), iterations: 100000 }, m, 384));
  base = APP + '/' + Array.from(b.slice(0, 16), x => x.toString(16).padStart(2, '0')).join('') + '/';
  key = await crypto.subtle.importKey('raw', b.slice(16), 'AES-GCM', false, ['encrypt', 'decrypt']);
}
function connect(url, topic, onReady, onMsg) {
  const str = s => { const b = enc(s); return [b.length >> 8, b.length & 255, ...b] };
  const pkt = (type, body) => { const len = []; let n = body.length; do { len.push(n % 128 | (n > 127 ? 128 : 0)); n >>= 7 } while (n); return Uint8Array.from([type, ...len, ...body]) };
  const net = { ready: false, heard: 0 };
  let ws, patience = 4000;
  function redo() { net.ready = false; const old = ws; ws = null; old.onopen = old.onmessage = old.onclose = null; old.close(); go() }
  function go() {
    let buf = new Uint8Array(0); net.heard = Date.now();
    const me = ws = new WebSocket(url, 'mqtt');
    ws.binaryType = 'arraybuffer';
    setTimeout(() => { if (me === ws && me.readyState === 0) { patience = Math.min(patience * 2, 20000); redo() } }, patience);   // 첫 연결이 가끔 10초쯤 멈춘다
    ws.onopen = () => me.send(pkt(0x10, [...str('MQTT'), 4, 2, 0, 30, ...str('ht' + rand(16))]));
    ws.onclose = () => { if (me === ws) { net.ready = false; setTimeout(() => me === ws && go(), 1000) } };   // 그사이 check 가 새로 이었으면 또 잇지 않는다
    ws.onmessage = e => {
      net.heard = Date.now();
      const add = new Uint8Array(e.data), all = new Uint8Array(buf.length + add.length); all.set(buf); all.set(add, buf.length); buf = all;
      for (;;) {
        let len = 0, i = 1, shift = 0, more = true;
        while (more && i < buf.length) { len |= (buf[i] & 127) << shift; shift += 7; more = buf[i++] > 127 }
        if (more || buf.length < i + len) return;
        const type = buf[0] >> 4, body = buf.slice(i, i + len); buf = buf.slice(i + len);
        if (type === 2) me.send(pkt(0x82, [0, 1, ...str(topic), 0]));
        else if (type === 9) { net.ready = true; patience = 4000; onReady() }
        else if (type === 3) onMsg(body.slice(2 + (body[0] << 8 | body[1])));
      }
    };
  }
  net.send = (tp, bytes) => { if (net.ready && ws.readyState === 1) ws.send(pkt(0x30, [...str(tp), ...bytes])) };
  net.check = limit => {                                            // 폰이 잠들었다 깨면 소켓이 죽은 채 열린 것처럼 보인다
    if (ws.readyState === 1) ws.send(pkt(0xC0, []));
    if (Date.now() - net.heard > limit) redo();
  };
  go(); return net;
}
async function post(to, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc(JSON.stringify(obj))));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
  for (const n of nets) n.send(base + to, out);
}
function listen(topic, onReady, onMsg) {
  nets = BROKERS.map(u => connect(u, base + topic, onReady, async b => {
    let m; try { m = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12)))) } catch { return }
    if (m && typeof m === 'object') onMsg(m);
  }));
}
setInterval(() => nets.forEach(n => n.check(25000)), 10000);

// ---------- 말 색과 기본 얼굴 ----------

// ---------- 직접 연결. 늦게 온 조종은 버리는 편이 나으므로 다시 보내지 않는다 ----------
const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
const settled = pc => new Promise(r => { if (pc.iceGatheringState === 'complete') return r(); pc.onicegatheringstatechange = () => pc.iceGatheringState === 'complete' && r(); setTimeout(r, 1500) });
const hook = (peer, dc, onData) => { dc.binaryType = 'arraybuffer'; dc.onopen = () => { peer.dc = dc; peer.openAt = Date.now() }; dc.onclose = () => { if (peer.dc === dc) peer.dc = null }; dc.onmessage = e => onData(e.data) };
async function offer(peer, to, onData) {                            // PC 가 먼저 말을 건다
  peer.pc?.close(); peer.dc = null; peer.asked = Date.now(); const pc = peer.pc = new RTCPeerConnection(ICE), tag = peer.tag = rand(6);
  hook(peer, pc.createDataChannel('s', { ordered: false, maxRetransmits: 0 }), onData); await pc.setLocalDescription(); await settled(pc); if (peer.pc === pc) post(to, { k: 'offer', sdp: pc.localDescription.sdp, tag });
}
async function answer(peer, m, me, onData) {                        // 휴대폰이 대답한다. 두 중계 서버로 같은 말이 두 번 온다
  if (peer.tag === m.tag) return; peer.tag = m.tag; peer.pc?.close(); peer.dc = null; const pc = peer.pc = new RTCPeerConnection(ICE); pc.ondatachannel = e => hook(peer, e.channel, onData);
  await pc.setRemoteDescription({ type: 'offer', sdp: m.sdp }); await pc.setLocalDescription(); await settled(pc); if (peer.pc === pc) post('pc', { k: 'answer', id: me, sdp: pc.localDescription.sdp, tag: m.tag });
}
async function accept(peer, m) { if (peer.tag === m.tag && peer.pc?.signalingState === 'have-local-offer') await peer.pc.setRemoteDescription({ type: 'answer', sdp: m.sdp }) }
// 같은 말이 중계 두 곳에서 따로 온다. 번호를 붙여, 늦게 도착한 옛 말이 새 말을 덮어쓰지 못하게 한다
let mark = Date.now(); const stamp = m => ({ ...m, q: ++mark }), stale = (box, m) => { const k = 'q' + m.k; if (m.q <= (box[k] || 0)) return true; box[k] = m.q; return false };
// 바깥에서 본 인터넷 주소가 겹치지 않으면 휴대폰과 PC가 서로 다른 망에 있다
const outside = sdp => new Set([...String(sdp).matchAll(/ (\S+) \d+ typ srflx/g)].map(m => m[1])), apart = (a, b) => { const A = outside(a), B = outside(b); return A.size > 0 && B.size > 0 && ![...A].some(x => B.has(x)) };
const live = peer => peer.dc?.readyState === 'open' && !/failed|closed/.test(peer.pc?.connectionState);   // 상대가 사라져도 통로는 한동안 열려 있다고 나온다
// ---------- 화면 조각: 이름은 늘 글자로만 넣는다 ----------
const h = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.flat().filter(k => k !== null && k !== undefined && k !== false)); return e };
const cleanName = s => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 8) || '손님';
const HAMS = [['골든', '#e23b3b'], ['정글리안', '#2f7fe0'], ['푸딩', '#8a4fd0'], ['화이트 펄', '#2fae6a'], ['로보로브스키', '#ff8420'], ['블랙', '#ffc52e']];
// 시범 대본. in(u) = 그 장면이 u초 지났을 때 시범 햄스터의 조종 { x, y 스틱, b 누름, p 볼 부푼 정도, t 기울기·흔들기·문지르기 세기 }. 파도 타기(surf)만 t 기울기, y 흔들기
const ease = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u), bump = (u, a, b, c, d) => ease((u - a) / b) - ease((u - c) / d);
const taps = (u, l) => ({ b: l.some(a => u > a - .05 && u < a + .11) }), flick = (u, l) => { const a = l.find(a => u > a - .14 && u < a + .16); return a === undefined ? {} : { b: 1, f: ease((u - a + .06) / .16) } };   // 박자 게임의 손: 톡, 튕기기
const cellAt = (u, l) => { const q = l.find(([a]) => u > a - .05 && u < a + .18); return q ? { b: 1, g: q[1] } : {} };                           // 칸 누르기: [시각, 칸]
const swipe = (u, l) => { for (const [t, a] of l) if (u > t && u < t + .34) { const k = ease((u - t) / .26) * 2 - 1, r = a * Math.PI / 180; return { b: 1, x: Math.cos(r) * k, y: Math.sin(r) * k, t: a / 360, g: u > t + .12 ? 10 + a / 10 : 0 } } return {} };   // 쓸기: [시각, 방향(도)]
const TEAM = [['딸기 편', '#ff4f8b'], ['민트 편', '#3fe0c5']];        // 편 게임의 두 편
// pad 조종 방식, alone 혼자인 사람의 조종 방식, mode team 편 게임 / solo 혼자 대 나머지, role [혼자, 나머지] 가 하는 일, slow 연결이 느려도 되는 게임, hand 시범에 그릴 손, cast 시범에 나오는 수
// tip 휴대폰 조종 화면의 안내, btn 단추 글, full 끝까지 누르는 시간(초)
// 혼자 대 나머지에서 조종이 다르면 btn, tip 은 [혼자, 나머지] 로 적는다 (mine 이 고른다)
// 시범 장면의 who 는 그 장면에서 조종을 보여 주는 햄스터의 번호. in 의 g 는 고른 굴 번호
const GAMES = {
  push: { name: '그루터기 밀어내기', pad: 'pad', sec: 45, demo: [
    { sec: 3.3, text: '왼쪽을 밀면 그쪽으로 달립니다', in: u => u < 3 ? { x: Math.cos(u * 2.0944), y: -Math.sin(u * 2.0944) } : {} },
    { sec: 2.2, text: '오른쪽을 꾹 누르면 볼이 부풉니다', in: u => ({ x: u > 1.8 ? 1 : 0, b: u > .4, p: (u - .4) / .8 }) },
    { sec: 3.6, text: '떼면 들이받고 2초 쉽니다\n떨어뜨리면 2점', in: u => ({ x: u < .4 ? 1 : 0 }) },
    { sec: 6.4, text: '떨어지면 1점을 잃고\n나뭇잎을 타고 돌아옵니다', in: () => ({}) },
    { sec: 3.8, text: '떨어지는 도토리를 피하세요\n마지막 15초는 돌풍, 점수 두 배', in: u => ({ x: u > .6 && u < 3 ? -.35 : 0 }) }] },
  bowl: { name: '공 위의 해바라기씨', pad: 'tilt', tip: '좌우로 기울여 균형 잡기', sec: 40, demo: [
    { sec: 5.4, text: '햄스터가 기울면\n휴대폰을 반대쪽으로 기울이세요', in: u => ({ t: (u < 2.7 ? -.9 : .9) * bump(u % 2.7, .7, .35, 1.7, .4) }) },
    { sec: 4, text: '많이 기울면 씨가 쏟아집니다\n가장 많이 남기면 이깁니다', in: u => ({ t: -.2 * Math.sin(u * 3) }) },
    { sec: 4.6, text: '나무뿌리와 옆바람을 조심하세요\n넘어지면 끝납니다', in: u => ({ t: -bump(u, 1, .35, 2.2, .5) }) }] },
  hive: { name: '벌집 돌리기', pad: 'stick', sec: 45, demo: [
    { sec: 3.4, text: '벌집을 든 햄스터를 피해 달아나세요', in: u => ({ x: Math.cos(u * 2.1), y: -Math.sin(u * 2.1) }) },
    { sec: 3.8, text: '벌집을 들면 남에게 부딪쳐 넘기세요', in: u => u < .7 ? {} : u < 1.6 ? { x: 1 } : { x: -.9, y: -.25 } },
    { sec: 4.8, text: '벌집이 터질 때 들고 있으면\n벌 떼에 쫓겨 날아갑니다', in: u => ({ x: u > .3 && u < 1 ? -.7 : 0 }) },
    { sec: 2.8, text: '마지막 15초에는 벌집이 두 개입니다', in: u => ({ x: Math.cos(u * 2.1), y: -Math.sin(u * 2.1) }) }] },
  hockey: { zoom: 1.2, name: '도토리 하키', pad: 'pad', mode: 'team', cast: 4, sec: 50, demo: [
    { sec: 3.2, text: '왼쪽을 밀어 달립니다\n바닥이 미끄럽습니다', in: u => ({ x: Math.cos(u * 2), y: -Math.sin(u * 2) }) },
    { sec: 5, text: '꾹 눌렀다 떼면 세게 들이받고 2초 쉽니다\n도토리를 상대 편 구멍에 넣으세요', in: u => ({ x: u > 1.5 && u < 2 ? 1 : 0, b: u > .6 && u < 1.6, p: (u - .6) / .8 }) },
    { sec: 3.6, text: '마지막 15초에는 도토리가 세 개입니다', in: u => ({ x: u > .8 ? .7 * Math.cos(u * 2) : 0, y: u > .8 ? .7 * Math.sin(u * 2) : 0 }) }] },
  pecker: { zoom: 1.2, name: '딱따구리', pad: 'stick', alone: 'pad', btn: '쪼기', mode: 'solo', role: ['딱따구리를 타고 바닥을 쫍니다', '딱따구리를 피해 달아납니다'], sec: 40, demo: [
    { sec: 4, text: '혼자: 왼쪽을 밀어 겨누고\n오른쪽을 눌러 쫍니다', in: u => ({ x: u > .3 && u < 1.1 ? .5 : 0, b: u > 1.5 && u < 1.8 }) },
    { sec: 4, who: 1, text: '나머지: 표시된 조각에서 달아나세요', in: u => ({ x: u > 1 && u < 1.55 ? -1 : 0 }) },
    { sec: 5.2, who: 1, text: '조각과 함께 떨어지면 딱따구리가 1점\n점수를 다 채우면 딱따구리가 이깁니다', in: () => ({}) },
    { sec: 2.6, text: '마지막 12초에는 두 배로 빨라집니다', in: u => ({ x: -.4, b: u > .4 && u < .8 || u > 1.3 && u < 1.7 }) }] },
  shower: { name: '씨앗 소나기', pad: 'pad', sec: 45, demo: [
    { sec: 3.6, text: '씨앗을 밟으면 볼에 담깁니다\n많이 담으면 느려집니다', in: u => ({ x: u > .4 && u < 2.1 ? .95 : 0 }) },
    { sec: 3.2, text: '내 색깔 굴에 들어가면 저절로 뱉습니다', in: u => u > .3 && u < 1.05 ? { x: -.776, y: -.63 } : {} },
    { sec: 4, text: '꾹 눌렀다 떼면 들이받고 2초 쉽니다\n맞은 햄스터는 씨앗을 쏟습니다', in: u => ({ x: u > 1.3 && u < 1.6 ? 1 : 0, b: u > .4 && u < 1.4, p: (u - .4) / .8 }) },
    { sec: 4.4, text: '마지막에 황금 씨앗이 떨어집니다\n굴에 넣으면 10알입니다', in: u => ({ x: u > 1.3 && u < 1.75 ? .8 : 0 }) }] },
  sled: { name: '나뭇잎 썰매', pad: 'tilt', tip: '좌우로 기울여 방향 바꾸기', sec: 45, demo: [
    { sec: 4.2, text: '휴대폰을 기울여 바위와 통나무를 피하세요', in: u => ({ t: -.5 * bump(u, .25, .2, .85, .25) + .5 * bump(u, 2, .2, 2.6, .25) }) },
    { sec: 3.4, text: '눈둑을 밟으면 날아올라 빨라집니다', in: () => ({}) },
    { sec: 3, text: '옆 사람을 밀칠 수 있습니다', in: u => ({ t: .95 * bump(u, .5, .15, 1, .2) - .5 * bump(u, 1.7, .2, 2.2, .3) }) },
    { sec: 4.4, text: '마지막에는 눈사태가 쫓아옵니다\n닿으면 10 m를 잃습니다', in: u => ({ t: .12 * Math.sin(u * 3) }) }] },
  wheel: { name: '쳇바퀴 발전소', pad: 'shake', slow: true, sec: 40, demo: [
    { sec: 4.2, text: '휴대폰을 흔들면 달립니다\n전구가 하나씩 켜집니다', in: u => ({ t: u > .4 ? 1 : 0 }) },
    { sec: 3.2, text: '빨간 불이 켜지면 바로 멈추세요', in: u => ({ t: u < 1.35 ? 1 : 0 }) },
    { sec: 4, text: '계속 달리면 튕겨 나가고\n전구 4개를 잃습니다', in: u => ({ t: u > 2.4 ? 1 : 0 }) },
    { sec: 3, text: '마지막에는 신호가 마구 바뀝니다', in: u => ({ t: u % 1.5 < .75 ? 1 : 0 }) }] },
  tug: { zoom: 1.14, name: '지렁이 줄다리기', pad: 'tap', tip: '고리가 겹치는 순간', btn: '톡', slow: true, mode: 'team', cast: 4, sec: 45, demo: [
    { sec: 6.2, text: '고리가 겹치는 순간 누르세요\n박자가 맞을수록 세게 당깁니다', in: u => ({ b: u > .4 && ((u - .468) / .775 + .1) % 1 < .28 }) },
    { sec: 4.4, text: '진흙에 먼저 끌려 들어간 편이 집니다', in: u => ({ b: u < 1.4 && u > .4 && ((u - .468) / .775 + .1) % 1 < .28 }) },
    { sec: 3.2, text: '마지막에는 지렁이가 간지럼을 타서\n박자가 빨라집니다', in: u => ({ b: u > .25 && ((u - .282) / .47 + .1) % 1 < .34 }) }] },
  hide: { zoom: 1.14, name: '땅굴 숨바꼭질', pad: 'pick', slow: true, mode: 'solo', cast: 4, role: ['굴에 물을 부어 찾습니다', '굴에 숨습니다'], sec: 60, demo: [
    { sec: 4, who: 1, text: '나머지: 숨을 굴을 휴대폰에서\n몰래 고르세요', in: u => ({ g: u > 1.6 ? 2 : 0 }) },
    { sec: 3.8, text: '혼자: 물을 부을 굴을 고르세요\n한 판에 세 번 붓습니다', in: u => ({ g: u > 2.6 ? 5 : 0 }) },
    { sec: 4.4, text: '물을 맞은 굴의 햄스터는 솟구칩니다', in: () => ({ g: 5 }) },
    { sec: 3.4, text: '두 판을 합쳐 정해진 수를 찾으면\n혼자가 이깁니다', in: () => ({}) }] },
  spin: { zoom: 1.1, name: '도토리 팽이', pad: 'rubpad', sec: 45, demo: [
    { sec: 3.6, text: '오른쪽을 빠르게 문지르면\n팽이가 세게 돕니다', in: u => ({ t: u > .5 ? .95 : 0 }) },
    { sec: 4, text: '왼쪽을 밀어 달려가 부딪치세요\n세게 돌수록 멀리 튕겨 냅니다', in: u => ({ x: u > .4 && u < 1.4 ? 1 : u > 1.5 && u < 2.3 ? -.5 : 0, t: u < 2 ? .6 : 0 }) },
    { sec: 3.8, text: '회전이 다 떨어지면\n비틀거리다 쓰러집니다', in: u => ({ x: u < 2.2 ? .4 * Math.cos(u * 3) : 0, y: u < 2.2 ? .4 * Math.sin(u * 3) : 0 }) },
    { sec: 4.4, text: '떨어뜨리면 2점, 떨어지면 1점을 잃습니다\n마지막 15초에는 바닥이 기웁니다', in: u => ({ t: .7, x: u < 1.6 ? .9 : -.3 }) }] },
  rope: { zoom: .98, name: '덩굴 줄넘기', pad: 'tap', tip: '덩굴이 발밑에 올 때', btn: '폴짝', slow: true, sec: 45, demo: [
    { sec: 5.4, text: '덩굴이 발밑에 오는 순간\n눌러서 뛰세요', in: u => ({ b: u > .3 && (u - .33) % 1.309 < .3 }) },
    { sec: 4.2, text: '걸리면 휘감겨 날아가고\n3점을 잃습니다', in: () => ({}) },
    { sec: 5, text: '마지막 15초에는 덩굴이 두 개\n가끔 거꾸로 돕니다', in: u => ({ b: u > .47 && (u - .47) % .757 < .25 }) }] },
  honey: { zoom: 1.1, name: '꿀통 나르기', pad: 'stick', mode: 'team', cast: 4, sec: 55, demo: [
    { sec: 4.4, text: '벌집 밑에서 꿀을 담아\n같은 편과 함께 나르세요', in: u => ({ x: u < .5 ? 0 : -.86, y: u < .5 ? 0 : .85 }) },
    { sec: 4, text: '우리 편 유리병에 붓습니다', in: u => ({ x: u < .7 ? -.8 : 0, y: u < .7 ? .4 : 0 }) },
    { sec: 4.2, text: '서로 다른 쪽으로 끌거나\n갑자기 멈추면 쏟습니다', in: u => ({ x: u > .5 && u < 3.4 ? -.95 : 0 }) },
    { sec: 4.4, text: '그림자가 보이면 피하세요\n곰이 앞발로 내려칩니다', in: u => ({ x: u > 2.15 && u < 3.5 ? -.95 : 0 }) }] },
  roll: { zoom: 1.08, name: '눈덩이 키우기', pad: 'stick', sec: 50, demo: [
    { sec: 4, text: '달리면 눈덩이가 커집니다', in: u => ({ x: -Math.sin(2 + u * 1.25), y: Math.cos(2 + u * 1.25) }) },
    { sec: 4.6, text: '더 큰 눈덩이로 남을 덮치면\n눈덩이에 붙어 같이 구릅니다', in: u => ({ x: u > .3 && u < 1.7 ? 1 : u > 2.2 ? -.6 : 0 }) },
    { sec: 4, text: '마지막 15초에는 얼음판이 녹습니다', in: u => ({ x: -Math.sin(2 + u * 1.25), y: Math.cos(2 + u * 1.25) }) },
    { sec: 3, text: '끝날 때 가장 큰 눈덩이가 이깁니다', in: u => ({ x: -Math.sin(2 + u * 1.25), y: Math.cos(2 + u * 1.25) }) }] },
  fort: { zoom: 1.14, name: '눈싸움 요새', pad: 'aim', tip: '기울여 달리고, 누른 채 기울여 겨누기', full: .83, mode: 'team', cast: 4, sec: 50, demo: [
    { sec: 3.4, text: '휴대폰을 기울이면\n눈담 뒤에서 달립니다', in: u => ({ t: .75 * Math.sin(u * 2.1) }) },
    { sec: 4.4, text: '꾹 누른 채 기울여 겨누고\n떼면 던집니다', in: u => ({ b: u > .5 && u < 1.7, p: (u - .5) / .85, t: u > .5 && u < 1.8 ? .4 : 0 }) },
    { sec: 4.6, text: '맞으면 눈사람이 됩니다\n마구 눌러 깨고 나오세요', in: u => ({ b: u > 1.5 && u % .3 < .15 }) },
    { sec: 4, text: '마지막에는 왕눈덩이를\n한 번씩 던집니다', in: u => ({ b: u > .4 && u < 1.6, p: (u - .4) / .85, t: u > .4 && u < 1.7 ? -.1 : 0 }) }] },
  tag: { zoom: 1.14, name: '얼음땡', pad: 'stick', mode: 'solo', cast: 4, role: ['술래입니다. 모두 얼리세요', '술래를 피하고 친구를 녹이세요'], sec: 45, demo: [
    { sec: 4, text: '혼자: 술래가 닿으면 얼어붙습니다\n바닥이 미끄럽습니다', in: u => ({ x: u > .4 && u < 1.9 ? 1 : 0 }) },
    { sec: 4.4, who: 1, text: '나머지: 언 친구에게 닿으면\n녹아서 다시 달립니다', in: u => ({ x: u > .5 && u < 2 ? 1 : u > 2.2 ? -.6 : 0 }) },
    { sec: 3.8, who: 1, text: '정해진 횟수를 얼리거나\n모두 얼리면 술래가 이깁니다', in: u => ({ x: Math.cos(u * 1.6) * .7, y: Math.sin(u * 1.6) * .7 }) },
    { sec: 3.6, who: 1, text: '마지막 12초에는 얼음이 깨집니다', in: u => ({ x: u > .6 && u < 1.5 ? .8 : 0 }) }] },
  surf: { zoom: 1.06, name: '파도 타기', pad: 'surf', tip: '기울여 방향, 파도 꼭대기에서 흔들기', sec: 50, demo: [
    { sec: 4.4, text: '휴대폰을 기울여\n파도의 가장 높은 곳으로 가세요', in: u => ({ t: .5 * bump(u, .6, .3, 1.8, .3) }) },
    { sec: 4.6, text: '꼭대기에서 흔들면 날아오릅니다\n계속 흔들면 빙글빙글 돕니다', in: u => ({ y: u > 1.25 && u < 2.6 ? .95 : 0 }) },
    { sec: 4.6, text: '물에 닿기 전에 멈추세요\n흔들고 있으면 빠집니다', in: u => ({ y: u > 1.25 && u < 2.3 ? .7 : 0 }) },
    { sec: 5, text: '마지막에 아주 큰 파도가 옵니다\n점수가 두 배입니다', in: u => ({ y: u > 2.05 && u < 3.6 ? .95 : 0 }) }] },
  cannon: { zoom: 1.12, name: '모래성 대포', pad: 'aim', tip: '기울여 각도, 꾹 눌러 세기', full: 1.18, mode: 'team', cast: 4, sec: 60, demo: [
    { sec: 3.4, text: '휴대폰을 기울이면\n대포가 같이 기웁니다', in: u => ({ t: .8 * Math.sin(u * 2.2) }) },
    { sec: 4.6, text: '꾹 누를수록 멀리 나갑니다\n점선을 보고 떼세요', in: u => ({ b: u > .5 && u < 1.2, p: (u - .5) / 1.18, t: 0 }) },
    { sec: 4.4, text: '성을 먼저 무너뜨린 편이 이깁니다', in: u => ({ b: u > .3 && u < 1.02, p: (u - .3) / 1.18 }) },
    { sec: 4.4, text: '마지막 14초에는\n조개가 세 발씩 나갑니다', in: u => ({ b: u > .5 && u < 1.2, p: (u - .5) / 1.18 }) }] },
  clam: { zoom: 1.14, name: '조개 징검다리', pad: 'pad', btn: '폴짝', sec: 60, demo: [
    { sec: 4.4, text: '왼쪽으로 방향을 잡고\n오른쪽을 눌러 옆 조개로 뛰세요', in: u => ({ x: u > .4 && u < 1.2 || u > 2 && u < 2.8 ? 1 : 0, b: u > .7 && u < .95 || u > 2.3 && u < 2.55 }) },
    { sec: 4.4, text: '밟은 조개는 곧 닫힙니다\n물리면 바다로 날아갑니다', in: () => ({}) },
    { sec: 4.2, text: '탈락하면 도토리를 떨어뜨려\n남은 사람을 방해합니다', in: u => ({ x: u > 1.4 && u < 1.7 ? 1 : 0, b: u > 1.55 && u < 1.8 }) },
    { sec: 3.4, text: '마지막 15초에는 조개가 가라앉습니다\n끝까지 남으면 이깁니다', in: u => ({ x: u > .9 && u < 1.6 ? -1 : 0, b: u > 1.1 && u < 1.35 }) }] },
  dig: { zoom: 1.12, name: '땅파기 경주', pad: 'rub', slow: true, sec: 45, demo: [
    { sec: 4, text: '화면을 빠르게 문지르면\n땅을 파고 나아갑니다', in: u => ({ t: u > .4 ? .95 : 0 }) },
    { sec: 4.4, text: '바위에 막히면\n톡톡 쳐서 깨세요', in: u => ({ t: u < .7 || u > 2.9 ? .9 : 0, b: u > 1 && u < 2.8 && u % .42 < .2 }) },
    { sec: 3.4, text: '깨진 돌은 위아래 굴로 튀어\n잠깐 멈추게 합니다', in: () => ({ t: .8 }) },
    { sec: 4.4, text: '마지막에는 뒤에서 물이 차오릅니다\n휩쓸리면 5 m를 잃습니다', in: () => ({ t: 1 }) }] },
  scare: { zoom: 1.12, name: '허수아비가 본다', pad: 'tap', btn: ['휙', '꾹'], tip: ['눌러서 갑자기 돌아보기', '누르는 동안만 달립니다'], mode: 'solo', cast: 4, role: ['허수아비입니다. 움직이는 햄스터를 잡으세요', '허수아비 몰래 다가갑니다'], sec: 50, demo: [
    { sec: 3.8, who: 1, text: '나머지: 누르는 동안만 달립니다', in: u => ({ b: u > .4 && u < 2.4 }) },
    { sec: 3.4, text: '혼자: 눌러서 갑자기 돌아봅니다\n아주 잠깐 떨린 뒤 바로 돌아봅니다', in: u => ({ b: u > .9 && u < 1.2 }) },
    { sec: 4.2, who: 1, text: '눈이 빨갈 때 움직이면\n까마귀가 처음 자리로 물어 갑니다', in: u => ({ b: u < 2.4 }) },
    { sec: 3.8, who: 1, text: '정해진 수만큼 도착하면\n나머지가 이깁니다', in: () => ({ b: 1 }) }] },
  cat: { zoom: 1.14, name: '씨앗 도둑과 고양이', pad: 'stick', alone: 'pad', flick: true, btn: '웅크렸다<br>덮치기', mode: 'solo', cast: 4, role: ['고양이입니다. 씨앗 도둑을 덮치고 할퀴세요', '씨앗을 물고 굴로 달아납니다'], sec: 55, demo: [
    { sec: 4.4, who: 1, text: '나머지: 가운데 씨앗을 볼에 담아\n굴로 나르세요', in: u => u > 1.5 ? { x: -.98, y: .17 } : {} },
    { sec: 4.2, text: '혼자: 꾹 눌러 웅크렸다가\n떼면 덮칩니다', in: u => ({ x: u > .3 && u < 2 ? 1 : 0, b: u > .8 && u < 1.9, p: (u - .8) / .9 }) },
    { sec: 3.6, text: '혼자: 단추를 튕기면 할퀴어 씨앗을 흘리게 합니다\n한 번 할퀴면 5초 쉽니다', in: u => u > .95 && u < 1.4 ? { b: 1, f: Math.max(0, (u - 1.1) / .3) } : {} },
    { sec: 3.8, who: 1, text: '많이 담을수록 느려집니다\n맞으면 모두 쏟습니다', in: u => ({ x: u > .3 ? -.9 : 0, y: u > .3 ? .1 : 0 }) },
    { sec: 3.4, who: 1, text: '마지막 13초에는 씨앗이 두 배\n고양이도 빨라집니다', in: () => ({ x: .98, y: .15 }) }] },
  peak: { zoom: 1.1, name: '산꼭대기 눈덩이', pad: 'pad', btn: ['꾹 눌러<br>굴리기', '폴짝'], mode: 'solo', cast: 4, role: ['꼭대기에서 눈덩이를 굴립니다', '눈덩이를 피해 깃발까지 오릅니다'], sec: 50, demo: [
    { sec: 4.2, who: 1, text: '나머지: 눈 비탈을 올라\n깃발까지 가세요', in: u => ({ y: u > .3 && u < 2.6 ? -1 : 0 }) },
    { sec: 4, text: '혼자: 꾹 누를수록 눈덩이가 커집니다\n떼면 굴러갑니다', in: u => ({ x: u > .2 && u < .8 ? -.6 : 0, b: u > .8 && u < 1.8, p: (u - .8) / .9 }) },
    { sec: 4.4, who: 1, text: '작은 눈덩이는 눌러서 뛰어넘고\n큰 눈덩이는 옆으로 피하세요', in: u => ({ b: u > 1.1 && u < 1.4, x: u > 2.2 && u < 3 ? -1 : 0 }) },
    { sec: 3.6, who: 1, text: '맞으면 눈덩이에 붙어\n바닥까지 굴러갑니다', in: u => ({ y: u < 1 ? -.7 : 0 }) }] },
  cart: { zoom: 1.12, name: '성난 광차', pad: 'stick', alone: 'pad', mode: 'solo', cast: 4, role: ['광차를 타고 들이받습니다', '광차를 피하고 나사를 뽑습니다'], sec: 50, demo: [
    { sec: 4.2, text: '혼자: 꾹 눌러 힘을 모으고\n떼면 달려듭니다', in: u => ({ x: u > .3 && u < 2 ? .99 : 0, y: u > .3 && u < 2 ? -.1 : 0, b: u > .8 && u < 1.8, p: (u - .8) / .8 }) },
    { sec: 4, who: 1, text: '나머지: 옆으로 피해\n광차가 벽에 박게 하세요', in: u => ({ y: u > 1.1 && u < 1.75 ? 1 : 0 }) },
    { sec: 4.2, who: 1, text: '어지러울 때 닿으면 나사가 빠집니다\n다 뽑으면 나머지가 이깁니다', in: u => ({ x: u > .3 && u < 1.6 ? .97 : 0, y: u > .3 && u < 1.6 ? -.2 : 0 }) },
    { sec: 3.2, text: '마지막 13초에는\n벽에 튕겨 한 번 더 달려듭니다', in: u => ({ x: u < 1.4 ? .95 : 0, y: u < 1.4 ? .2 : 0, b: u > .3 && u < 1.1, p: (u - .3) / .8 }) }] },
  torch: { zoom: 1.1, name: '터널 손전등', pad: 'stick', alone: 'tilt', tip: ['기울여 비추기', ''], mode: 'solo', cast: 4, role: ['손전등으로 도망자를 비춥니다', '어둠을 틈타 터널을 빠져나갑니다'], sec: 45, demo: [
    { sec: 3.8, text: '혼자: 휴대폰을 기울여\n손전등을 비춥니다', in: u => ({ t: .1 + .5 * Math.sin(u * 1.7) }) },
    { sec: 4.2, who: 1, text: '나머지: 어둠을 틈타\n초록 불빛까지 뛰세요', in: u => ({ x: u > .3 ? 1 : 0, y: u > .3 && u < .8 ? .15 : 0 }) },
    { sec: 4.2, who: 1, text: '상자 뒤 그늘에 있으면\n비춰도 들키지 않습니다', in: u => ({ x: u > 3 ? 1 : 0 }) },
    { sec: 3.8, who: 1, text: '들키면 처음 자리로 굴러갑니다\n마지막에는 손전등이 두 개입니다', in: u => ({ x: u < 1.6 ? .5 : 0 }) }] },
  squid: { zoom: 1.08, name: '문어의 저녁', pad: 'stick', alone: 'pad', btn: '내리치기', mode: 'solo', cast: 4, role: ['문어 다리로 내리칩니다', '다리를 피하고 깨뭅니다'], sec: 45, demo: [
    { sec: 4, text: '혼자: 왼쪽으로 겨누고\n눌러서 다리로 내리칩니다', in: u => ({ x: u > .3 && u < 1 ? .9 : 0, y: u > .3 && u < 1 ? -.2 : 0, b: u > 1.3 && u < 1.6 }) },
    { sec: 4, who: 1, text: '나머지: 붉은 자국에서 비키세요\n다리에 맞으면 바다에 빠집니다', in: u => ({ x: u > .7 && u < 1.2 ? 1 : 0 }) },
    { sec: 4.2, who: 1, text: '떨어진 다리에 닿으면 깨뭅니다\n많이 깨물면 문어가 달아납니다', in: u => ({ x: u > 1.1 && u < 1.7 || u > 2 && u < 2.4 ? -1 : 0 }) },
    { sec: 3.6, text: '마지막 13초에는\n다리가 두 개씩 떨어집니다', in: u => ({ b: u > .8 && u < 1.1 }) }] },
  mole: { zoom: 1.12, name: '두더지와 망치', pad: 'pad', alone: 'pick', btn: '꾹 눌러<br>먹기', mode: 'solo', cast: 4, role: ['망치로 굴을 때립니다', '굴에서 나와 씨앗을 먹습니다'], sec: 45, demo: [
    { sec: 4.2, who: 1, text: '나머지: 꾹 누르면 나와서 먹고\n떼면 숨습니다', in: u => ({ b: u > .5 && u < 2.4, p: 1 }) },
    { sec: 3.8, who: 1, text: '숨은 채 왼쪽을 밀면\n옆 굴로 옮겨 갑니다', in: u => ({ x: u > .5 && u < .8 || u > 1.4 && u < 1.7 ? 1 : 0, b: u > 2.2, p: 1 }) },
    { sec: 4.2, text: '혼자: 햄스터가 나온 굴의 번호를\n눌러 때립니다', in: u => ({ g: u > 1.4 ? 2 : 0 }) },
    { sec: 3.8, who: 1, text: '오래 먹을수록 빨리 먹습니다\n맞으면 잠시 납작해집니다', in: () => ({ b: 1, p: 1 }) }] },
  rodeo: { zoom: 1.1, name: '메뚜기 로데오', pad: 'tilt', tip: '화살표 쪽으로 기울여 버티기', sec: 45, demo: [
    { sec: 4.6, text: '메뚜기가 뛰면 몸이 쏠립니다\n화살표 쪽으로 기울여 버티세요', in: u => ({ t: -.8 * bump(u, .85, .2, 1.4, .25) + .8 * bump(u, 2.4, .2, 2.95, .25) }) },
    { sec: 3.4, text: '똑바로 앉은 채 내려오면 2점\n기울었으면 1점입니다', in: u => ({ t: .8 * bump(u, .85, .2, 1.4, .25) }) },
    { sec: 4.4, text: '많이 기울면 튕겨 나가 3점을 잃습니다\n다시 타면 잠깐 떨어지지 않습니다', in: () => ({}) },
    { sec: 3.4, text: '마지막 13초에는 공중제비\n점수가 두 배입니다', in: u => ({ t: -.8 * bump(u, .85, .2, 1.4, .25) }) }] },
  climb: { zoom: 1.08, name: '얼음벽 오르기', pad: 'two', tip: '왼쪽과 오른쪽을 번갈아 두드리기', slow: true, sec: 45, demo: [
    { sec: 4.2, text: '왼쪽과 오른쪽을 번갈아 두드려\n얼음벽을 오릅니다', in: u => u > .3 ? { b: (u - .3) % .34 < .17, g: ((u - .3) / .34 | 0) % 2 + 1 } : {} },
    { sec: 3.2, text: '같은 쪽을 두 번 두드리면\n미끄러집니다', in: u => ({ b: u > .3 && u % .4 < .2, g: u < .7 ? 1 : u < 1.9 ? 2 : (u / .4 | 0) % 2 + 1 }) },
    { sec: 4.4, text: '고드름이 떨어지는 동안 멈추세요\n움직이면 맞고 떨어집니다', in: u => u < 1.2 || u > 2.3 ? { b: u % .34 < .17, g: (u / .34 | 0) % 2 + 1 } : {} },
    { sec: 3.8, text: '마지막 13초에는 벽이 아래부터\n무너집니다. 닿으면 4 m를 잃습니다', in: u => ({ b: u % .28 < .14, g: (u / .28 | 0) % 2 + 1 }) }] },
  roof: { zoom: 1.08, name: '기차 지붕 달리기', pad: 'pad', btn: '폴짝', sec: 45, demo: [
    { sec: 4, text: '달리는 기차 지붕에서\n도토리를 주우세요', in: u => ({ x: u > .3 && u < 1.4 ? .95 : 0, y: u > .8 && u < 1.1 ? .5 : 0 }) },
    { sec: 3.8, text: '신호대가 오면\n눌러서 뛰어넘으세요', in: u => ({ b: u > .62 && u < .9 }) },
    { sec: 4, text: '칸 사이도 뛰어넘으세요\n떨어지면 1점을 잃습니다', in: u => ({ x: u > .2 && u < 1.6 ? 1 : 0, b: u > .72 && u < 1 }) },
    { sec: 4.2, text: '마지막 13초에는 뒤 칸부터\n떨어져 나갑니다', in: () => ({}) }] },
  pump: { zoom: 1.08, name: '손수레 펌프질', pad: 'shake', slow: true, mode: 'team', cast: 4, sec: 45, demo: [
    { sec: 4, text: '초록 불이 들어온 사람만\n휴대폰을 흔드세요', in: u => ({ t: u > .4 ? .95 : 0 }) },
    { sec: 4, text: '불이 바뀌면 바로 멈추고\n짝에게 넘깁니다', in: u => ({ t: u < 1.75 ? .95 : 0 }) },
    { sec: 3.6, text: '빨간 불에 흔들면 덜컹\n손수레가 멈칫합니다', in: u => ({ t: u > 1 && u < 2 ? .9 : 0 }) },
    { sec: 3.4, text: '더 멀리 간 편이 이깁니다\n마지막 12초는 오르막입니다', in: u => ({ t: u < 1.5 ? .95 : 0 }) }] },
  stack: { zoom: 1.08, name: '흔들리는 짐칸', pad: 'tap', btn: '놓기', slow: true, mode: 'team', cast: 4, sec: 50, demo: [
    { sec: 4, text: '내 차례에 짐이 가운데 오면\n눌러서 놓으세요', in: u => ({ b: u > 1.45 && u < 1.8 }) },
    { sec: 3.8, text: '차례로 하나씩 쌓습니다\n높이 쌓은 편이 이깁니다', in: () => ({}) },
    { sec: 4, text: '한쪽으로 치우치면\n와르르 무너집니다', in: u => ({ b: u > .95 && u < 1.3 }) },
    { sec: 3.4, text: '마지막 13초는 굽은 길이라\n짐이 크게 흔들립니다', in: u => ({ b: u > 1.45 && u < 1.8 }) }] },
  soak: { zoom: 1.14, name: '볼 물대포', pad: 'pad', btn: '꾹 눌러<br>쏘기', sec: 45, demo: [
    { sec: 4, text: '꾹 누르면 물을 뿜어\n상대를 밀어냅니다', in: u => ({ x: u > .5 && u < 2.4 ? .7 : 0, b: u > .6 && u < 2.4, p: 1 }) },
    { sec: 4, text: '물가로 가면\n볼에 물이 다시 찹니다', in: u => ({ x: u > .3 && u < 1.35 ? 1 : 0 }) },
    { sec: 3.8, text: '바다에 빠뜨리면 2점\n빠지면 1점을 잃습니다', in: u => ({ x: u > .3 && u < 1.6 ? .6 : 0, b: u > .4 && u < 1.6, p: 1 }) },
    { sec: 3.4, text: '마지막 14초에는 밀물로\n모래섬이 줄어듭니다', in: u => ({ x: .7, y: -.3, b: u > 1, p: 1 }) }] },
  raft: { zoom: 1.08, name: '뗏목 균형', pad: 'tilt', tip: '기울여 뗏목 위에서 움직이기', mode: 'team', cast: 4, sec: 50, demo: [
    { sec: 4, text: '휴대폰을 기울이면\n뗏목 위에서 움직입니다', in: u => ({ t: -.45 * bump(u, .4, .2, 1, .2) + .45 * bump(u, 1.4, .2, 2.4, .2) }) },
    { sec: 4.4, text: '수박이 구르는 반대쪽으로 가서\n뗏목을 바로 세우세요', in: u => ({ t: -.7 * bump(u, .2, .2, .9, .3) + .4 * bump(u, 1.4, .2, 1.8, .3) }) },
    { sec: 4, text: '수박을 오래 지킬수록 점수가 오릅니다\n파도가 오면 함께 버티세요', in: u => ({ t: -.6 * bump(u, 1, .2, 1.6, .2) + .6 * bump(u, 1.8, .2, 2.4, .2) }) },
    { sec: 4, text: '마지막 14초에는 갈매기가 앉습니다\n달려가 쫓으세요', in: u => ({ t: .8 * bump(u, 1.1, .2, 1.8, .2) }) }] },
  nut: { zoom: 1.1, name: '굴러오는 호두', pad: 'pad', btn: '폴짝', sec: 50, demo: [
    { sec: 3.6, text: '땅굴을 돌아다니며\n도토리를 주우세요', in: u => ({ x: u > .3 && u < 1.8 ? .95 : 0, y: u > .9 && u < 1.6 ? .35 : 0 }) },
    { sec: 4.4, text: '큰 호두가 오면 벽 틈으로 피하세요\n한 틈에 한 명만 들어갑니다', in: u => u > .5 && u < 1.05 ? { x: 1 } : u >= 1.05 && u < 3.6 ? { y: -1 } : {} },
    { sec: 4.4, text: '틈이 찼으면 앞에서 눌러\n밀어내고 차지하세요', in: u => u > .4 && u < .95 ? { x: 1 } : u >= .95 && u < 3.6 ? { y: -1, b: u > 1.5 && u < 1.8 } : {} },
    { sec: 3.6, text: '작은 호두는 눌러서\n뛰어넘으세요', in: u => ({ b: u > 1.95 && u < 2.25 }) },
    { sec: 4, text: '마지막 13초에는 호두가 튑니다\n빨간 자리만 피하세요', in: u => ({ x: u > .4 && u < .95 ? .9 : 0 }) }] },
  volley: { zoom: 1.08, name: '방귀 버섯 배구', pad: 'pad', btn: '꾹 눌렀다<br>방귀', mode: 'team', cast: 4, sec: 60, demo: [
    { sec: 4.2, text: '버섯 밑으로 가서 꾹 눌렀다 떼면\n방귀로 쳐서 넘깁니다', in: u => ({ x: u > .3 && u < .75 ? .8 : 0, b: u > 1 && u < 1.7, p: (u - 1) / .75 }) },
    { sec: 3.8, text: '왼쪽으로 방향을 잡고, 오래 모을수록 세집니다\n한 번 뀌면 1.5초 쉽니다', in: u => ({ x: u > 1.1 && u < 1.6 ? .6 : 0, b: u > .5 && u < 1.5, p: (u - .5) / .75 }) },
    { sec: 3.4, text: '바닥에 떨어지면 터지고\n상대 편이 1점을 얻습니다', in: () => ({}) },
    { sec: 3.4, text: '마지막 15초에는\n버섯이 두 개입니다', in: u => ({ b: u > .4 && u < 1.05, p: (u - .4) / .75 }) }] },
  sofa: { zoom: 1.06, name: '소파 방방', pad: 'pad', btn: '폴짝', sec: 50, demo: [
    { sec: 4.4, text: '소파에 닿는 순간 누르면\n점점 높이 뜁니다', in: u => ({ b: [.9, 2.05].some(a => u > a - .06 && u < a + .1) }) },
    { sec: 4, text: '왼쪽을 밀어 공중에서 움직여\n매달린 간식을 먹으세요', in: u => ({ x: u > .1 && u < 1.5 ? .5 : 0, b: u > .86 && u < 1.02 || u > 2.1 && u < 2.25 }) },
    { sec: 3.6, text: '남의 머리를 밟으면 높이 뛰고\n1점을 빼앗습니다', in: () => ({}) },
    { sec: 4, text: '마지막 15초에는 베개가 날아옵니다\n맞고 소파에서 떨어지면 1점을 잃습니다', in: u => ({ b: u > .96 && u < 1.1 }) }] },
  fan: { zoom: 1.08, name: '선풍기를 꺼라', pad: 'pad', btn: ['꾹 눌러<br>강풍', '꾹 눌러<br>엎드리기'], mode: 'solo', cast: 4, role: ['선풍기로 모두 날려 보냅니다', '바람을 뚫고 가서 빨간 단추를 누릅니다'], sec: 50, demo: [
    { sec: 4, text: '혼자: 왼쪽을 위아래로 밀어\n선풍기를 돌립니다', in: u => ({ y: u > .4 && u < 1 ? -.7 : u > 2 && u < 2.7 ? .6 : 0 }) },
    { sec: 4, who: 1, text: '나머지: 빨간 단추까지 가서\n선풍기를 끄세요', in: u => ({ x: u > .3 && u < 1.6 ? 1 : 0, y: u > .8 && u < 1.6 ? .25 : 0 }) },
    { sec: 4.4, who: 1, text: '강풍이 오면 꾹 눌러 엎드리세요\n서 있으면 설거지통까지 날아갑니다', in: u => ({ b: u > 1 && u < 2.7, p: 1, x: u < .8 || u > 2.9 ? .7 : 0 }) },
    { sec: 4, who: 1, text: '컵 뒤에는 바람이 오지 않습니다\n강풍은 오래 쓰면 과열됩니다', in: () => ({}) }] },
  robot: { zoom: 1.08, name: '로봇 청소기 운전', pad: 'tap', btn: '꾹', mode: 'team', cast: 4, sec: 55, demo: [
    { sec: 4, text: '한 명은 왼쪽 바퀴, 한 명은 오른쪽 바퀴\n꾹 누르는 동안 바퀴가 굴러갑니다', in: u => ({ b: u > .4 && u < 1.6 }) },
    { sec: 4, text: '둘이 같이 누르면 곧장 갑니다\n부스러기를 많이 빨아들이세요', in: u => ({ b: u > .4 && u < 3 }) },
    { sec: 4.4, text: '양말을 빨아들이면 막힙니다\n둘 다 마구 눌러 뱉으세요', in: u => ({ b: u < 1.1 || u > 1.4 && u < 3.2 && u % .28 < .14 }) },
    { sec: 3.6, text: '세게 들이받으면\n상대가 부스러기를 쏟습니다', in: u => ({ b: u > .4 && u < 2 }) }] },
  flower: { zoom: 1.08, name: '꽃길 땅따먹기', pad: 'pad', mode: 'team', cast: 4, sec: 50, demo: [
    { sec: 4, text: '달리는 길마다 우리 편 꽃이 핍니다\n상대의 꽃도 우리 꽃으로 바뀝니다', in: u => ({ x: u < 2 ? .9 : -.9 * Math.min(1, u - 2), y: u > 1.6 && u < 2.4 ? .7 : 0 }) },
    { sec: 3.8, text: '꾹 눌렀다 떼면 달려들면서 꽃길을 넓힙니다\n한 번 쓰면 2초 쉽니다', in: u => ({ x: u > 1.2 && u < 1.8 ? 1 : 0, b: u > .5 && u < 1.5, p: (u - .5) / .8 }) },
    { sec: 3.8, text: '상대 편을 들이받으면\n그 둘레가 모두 우리 꽃이 됩니다', in: u => ({ x: u > 1 && u < 1.7 ? 1 : 0, b: u > .4 && u < 1.4, p: (u - .4) / .8 }) },
    { sec: 4.4, text: '마지막 15초에는 염소가 꽃을 먹습니다\n꽃이 더 많은 편이 이깁니다', in: u => ({ x: u > 2 ? .8 : 0, y: u > 2.2 && u < 3 ? -.6 : 0 }) }] },
  ufo: { zoom: 1.08, name: '비행접시 소동', pad: 'stick', alone: 'pad', btn: '꾹 눌러<br>빛', mode: 'solo', cast: 4, role: ['비행접시로 납치해 별사탕을 지킵니다', '빛을 피해 별사탕을 모읍니다'], sec: 50, demo: [
    { sec: 4.2, text: '혼자: 왼쪽을 밀어 비행접시를 몰고\n꾹 누르면 둘까지 끌어 올립니다', in: u => ({ x: u > .2 && u < 1.3 ? .9 : 0, b: u > 1.5 && u < 3.8, p: 1 }) },
    { sec: 3.8, who: 1, text: '나머지: 별사탕을 모두 모으면 이깁니다\n동그라미가 다가오면 달아나세요', in: u => ({ x: u > .5 && u < 2.3 ? .85 : 0 }) },
    { sec: 4.4, who: 1, text: '친구가 끌려가면 빛 속으로 뛰어드세요\n셋이 매달리면 추락해 별사탕을 쏟습니다', in: u => u > .8 && u < 2 ? { x: .97, y: -.22 } : {} },
    { sec: 4, text: '혼자: 셋이 매달리면 바로 손을 떼세요\n마지막 13초에는 빛이 넓어집니다', in: u => ({ b: u > .3 && u < 1.5, p: 1 }) }] },
  puzzle: { name: '얼굴 쿠키 맞추기', pad: 'nine', tip: '조각을 눌러 돌리기', slow: true, sec: 50, demo: [
    { sec: 4.2, text: '얼굴 쿠키의 조각이 돌아가 있습니다\n휴대폰 칸은 쿠키 조각과 같은 자리입니다', in: u => cellAt(u, [[1, 2], [1.8, 4], [2.6, 1], [3.1, 1]]) },
    { sec: 3.6, text: '누를 때마다 조각이 오른쪽으로 돕니다\n모두 똑바로 세우면 1점입니다', in: u => cellAt(u, [[.9, 4], [1.6, 4]]) },
    { sec: 3.8, text: '하나를 완성하면 다른 사람 모두\n맞춰 둔 조각이 하나씩 돌아갑니다', in: u => cellAt(u, [[1.2, 2]]) },
    { sec: 3.4, text: '마지막 15초에는\n알아보기 어려운 초콜릿 얼굴이 나옵니다', in: u => cellAt(u, [[1.5, 3]]) }] },
  icing: { name: '아이싱 그리기', pad: 'ink', slow: true, sec: 64, demo: [
    { sec: 3.4, text: 'PC 화면에 나온 그림을 외우세요\n금방 사라집니다', in: () => ({}) },
    { sec: 4.4, text: '기억나는 대로 휴대폰에 그리세요\n내 쿠키에 똑같이 그려집니다', in: u => heartAt(u, .5, 3.4) },
    { sec: 3.6, text: '모양이 닮을수록 점수가 높습니다\n네 번째 그림은 점수가 두 배입니다', in: () => ({}) }] },
  // 박자 게임(beat): 시범은 100 빠르기라 한 칸이 0.3초, 한 마디가 2.4초다. taps, flick 의 숫자는 누르는 때(초)
  mochi: { zoom: 1.08, name: '떡방아', pad: 'beat', beat: true, slow: true, mode: 'team', cast: 4, sec: 46, demo: [
    { sec: 4.8, text: '찧는 사람: 주황 동그라미에 맞춰\n톡 누르세요', in: u => taps(u, [0, 1.2, 2.4, 3.6]) },
    { sec: 4.8, who: 2, text: '뒤집는 사람: 파란 화살표에 맞춰\n위로 튕기세요', in: u => flick(u, [.6, 1.8, 3, 3.9, 4.5]) },
    { sec: 4.8, text: '박자가 어긋나면 손을 찧습니다\n자리는 두 번 바뀌고 점점 빨라집니다', in: u => taps(u, [0, 1.6, 3.6]) }] },
  choir: { zoom: 1.08, name: '씨앗 퉤퉤 합창', pad: 'beat', beat: true, slow: true, sec: 47, demo: [
    { sec: 4.8, text: '해바라기가 뱉는 박자를 잘 듣고\n다음 마디에 똑같이 따라 하세요', in: u => taps(u, [2.4, 3, 3.6]) },
    { sec: 4.8, text: '짧은 소리는 톡 누르고\n긴 소리는 위로 튕기세요', in: u => u < 3.3 ? taps(u, [2.4, 3]) : flick(u, [3.6]) },
    { sec: 4.8, text: '정확하면 2점, 엇박이면 1점을 잃습니다\n마지막에는 박자판이 가려집니다', in: u => u < 3.45 ? taps(u, [2.4, 3, 3.3]) : flick(u, [3.6]) }] },
  toot: { zoom: 1.08, name: '방귀 지휘자', pad: 'beat', beat: true, mode: 'solo', cast: 4, role: ['박자를 만들어 모두를 날립니다', '지휘자의 박자를 똑같이 따라 뀝니다'], sec: 43, demo: [
    { sec: 4.8, text: '혼자: 한 마디 동안 톡톡 눌러\n박자를 만드세요. 다음 마디에 한 번 더', in: u => taps(u, [0, .6, .9, 1.5, 2.4, 3, 3.3, 3.9]) },
    { sec: 4.8, who: 1, text: '나머지: 잘 듣고 다음 마디에\n똑같이 따라 뀌세요', in: u => taps(u, [2.4, 3, 3.6, 3.9]) },
    { sec: 4.8, who: 1, text: '틀리면 날아갑니다\n지휘자가 틀리면 모두 무사합니다', in: u => taps(u, [2.4, 3, 3.3]) }] },
  march: { zoom: 1.08, name: '구령 행진', pad: 'beat', beat: true, slow: true, sec: 44, demo: [
    { sec: 4.8, text: '구령에 맞춰 걷습니다\n주황 동그라미마다 톡 누르세요', in: u => taps(u, [0, .6, 1.2, 1.8, 2.4, 3, 3.6, 4.2]) },
    { sec: 4.8, text: '"뒤로 돌아"에는 셋째 박에\n튕겨서 도세요', in: u => Math.abs(u % 2.4 - 1.2) < .3 ? flick(u, [1.2, 3.6]) : taps(u, [0, .6, 1.8, 2.4, 3, 4.2]) },
    { sec: 4.8, text: '"제자리 서"에는 셋째 박부터 멈추세요\n마지막에는 서와 돌아가 뒤바뀝니다', in: u => Math.abs(u - 3.6) < .3 ? flick(u, [3.6]) : taps(u, [0, .6, 2.4, 3, 4.2]) }] },
  rails: { zoom: 1.08, name: '선로 바꾸기', pad: 'beat', beat: true, slow: true, sec: 45, demo: [
    { sec: 4.8, text: '기적이 두 번 울리면\n셋째에 튕겨 옆 선로로 갈아타세요', in: u => flick(u, [1.2, 3.6]) },
    { sec: 4.8, text: '두 기적의 간격 그대로 셋째입니다\n간격은 계속 바뀝니다', in: u => flick(u, [.6, 1.8, 4.2]) },
    { sec: 4.8, text: '놓치면 바위에 부딪힙니다\n마지막에는 박자판이 꺼집니다', in: u => flick(u, [1.2, 3.6]) }] },
  wave: { zoom: 1.08, name: '파도 응원', pad: 'beat', beat: true, slow: true, mode: 'team', cast: 4, sec: 46, demo: [
    { sec: 4.8, text: '물결이 내 자리에 오는 순간\n위로 튕겨서 뛰세요', in: u => flick(u, [0, 2.4]) },
    { sec: 4.8, text: '물결은 양쪽에서 옵니다\n한 줄이 모두 이으면 점수가 더 붙습니다', in: u => flick(u, [1.8, 2.4]) },
    { sec: 4.8, text: '놓치면 물벼락을 맞고 끊깁니다\n마지막에는 물결이 되돌아옵니다', in: u => flick(u, [0, 1.8, 2.4, 4.2]) }] },
  chop: { name: '야채 썰기', pad: 'swipe', slow: true, sec: 40, demo: [
    { sec: 4.4, text: '내 칸에 나온 야채를\n화살표 방향으로 쓸어서 써세요', in: u => swipe(u, [[.7, 90], [1.4, 90], [2.1, 90], [3.1, 90], [3.7, 0]]) },
    { sec: 4.6, text: '야채마다 써는 방향이 다릅니다\n대파는 비스듬히, 감자는 좌우로', in: u => swipe(u, [[.6, 45], [1.2, 45], [1.8, 45], [2.8, 180], [3.4, 0], [4, 180]]) },
    { sec: 4, text: '방향이 틀리면 칼이 튕겨서\n잠깐 멈춥니다', in: u => swipe(u, [[.7, 0], [2, 270], [2.7, 270]]) },
    { sec: 4, text: '마지막 15초에는 화살표가 없습니다\n가장 많이 썬 사람이 이깁니다', in: u => swipe(u, [[.8, 45], [1.5, 135], [2.5, 90], [3.1, 0]]) }] },
};
// ---------- 야채 썰기: [이름, 칼질 방향(도. 0 오른쪽, 90 아래), 휴대폰 그림]. PC 와 휴대폰이 같은 차례표를 따로 계산해서 연결이 느려도 바로 다음 야채가 나온다 ----------
const VEG = [
  ['당근', [90, 90, 90], '<path d="M-50 0Q0 -17 34 -15Q44 0 34 15Q0 17 -50 0z" fill="#f28a2e"/><path d="M-22 -6l4 7M-2 6l4 7M14 -12l3 8" stroke="#b85a14" stroke-width="3" fill="none"/><path d="M36 -4q10 -18 20 -16M38 0q14 -4 20 0M36 4q8 16 18 15" stroke="#4f9a3c" stroke-width="6" fill="none" stroke-linecap="round"/>'],
  ['오이', [0, 90, 90], '<rect x="-52" y="-15" width="104" height="30" rx="15" fill="#3f8a3a"/><path d="M-40 -6h80M-40 5h80" stroke="#7fbf5a" stroke-width="3" stroke-dasharray="14 7"/>'],
  ['양파', [90, 0], '<circle r="38" fill="#a8447f"/><path d="M0 -38Q-34 0 0 38M0 -38Q34 0 0 38M0 -38V38" stroke="#d98ab8" stroke-width="3" fill="none"/><path d="M0 -36v-14" stroke="#d9b98a" stroke-width="7" stroke-linecap="round"/>'],
  ['대파', [45, 45, 45], '<rect x="-56" y="-9" width="62" height="18" rx="7" fill="#f6f6e2"/><path d="M4 -9h22l30 -9-14 14 16 4-16 4 14 12-30 -7H4z" fill="#5aa53c"/><path d="M-56 -5l-5 -5M-57 0h-5M-56 5l-5 5" stroke="#d9cfa8" stroke-width="3"/>'],
  ['감자', [180, 0, 180], '<path d="M-46 4Q-48 -30 -8 -29Q42 -32 47 0Q48 28 6 29Q-42 32 -46 4z" fill="#a9753f"/><g fill="#7a4f26"><circle cx="-22" cy="-8" r="3.5"/><circle cx="12" cy="8" r="3.5"/><circle cx="26" cy="-13" r="3"/></g>'],
  ['양배추', [45, 135], '<circle r="43" fill="#7fbf4a"/><path d="M0 40Q-6 0 -30 -26M0 40Q6 0 30 -26M0 40V-34M-6 8Q-24 6 -36 10M6 8Q24 6 36 10" stroke="#dff0b4" stroke-width="4" fill="none" stroke-linecap="round"/>'],
  ['옥수수', [270, 270], '<path d="M-17 34Q-24 -30 0 -54Q24 -30 17 34z" fill="#ffc62e"/><path d="M-14 -20h28M-18 -6h36M-18 8h36M-17 22h34M-6 -40V34M6 -40V34" stroke="#d98f12" stroke-width="2.5"/><path d="M-18 14Q-34 40 0 54Q34 40 18 14Q8 36 0 36Q-8 36 -18 14z" fill="#5aa53c"/>']];
const cutOk = (a, want) => Math.abs(((a - want) % 360 + 540) % 360 - 180) <= 40;   // 40도까지 맞은 것으로 본다
// larder(씨앗)(지금까지 맞힌 칼질 수) → { n 몇 번째 야채, k 종류, i 그 야채의 몇 번째 칼질, from 그 야채가 시작된 칼질 수 }
function larder(seed, first = []) {
  let s = seed % 2147483646 + 1, sum = 0; const list = [], from = [], rnd = () => (s = s * 16807 % 2147483647) / 2147483647, add = k => { list.push(k); from.push(sum); sum += VEG[k][1].length }; first.forEach(add);
  return step => { while (sum <= step) { const bag = VEG.map((_, k) => [rnd(), k]).sort((a, b) => a[0] - b[0]).map(x => x[1]); if (bag[0] === list.at(-1)) bag.push(bag.shift()); bag.forEach(add) } let n = list.length - 1; while (from[n] > step) n--; return { n, k: list[n], i: step - from[n], from: from[n] } };
}
// ---------- 아이싱 그리기: 판마다 하나씩 고르는 본보기 [이름, 획들]. 점은 -1~1 이고 y 는 아래쪽이 +. 뒤로 갈수록 어렵다 ----------
const ICING = (() => {
  const arc = (x, y, a, b = a, p = 0, q = 360, n = 36) => [...Array(n + 1)].map((_, i) => { const r = (p + (q - p) * i / n) * Math.PI / 180; return [x + Math.cos(r) * a, y + Math.sin(r) * b] }), heart = [...Array(41)].map((_, i) => { const r = i / 40 * 2 * Math.PI; return [Math.sin(r) ** 3 * .95, -(13 * Math.cos(r) - 5 * Math.cos(2 * r) - 2 * Math.cos(3 * r) - Math.cos(4 * r)) / 17] }), both = l => [...l, ...l.map(s => s.map(([x, y]) => [-x, y]))];
  return [
    [['하트', [heart]], ['초승달', [[...arc(0, 0, .95, .95, 50, 310), ...arc(.58, 0, .73, .73, 272, 88)]]], ['물방울', [[[0, -.95], ...arc(0, .3, .62, .62, -28, 208), [0, -.95]]]], ['번개', [[[.25, -.95], [-.55, .12], [-.05, .12], [-.25, .95], [.55, -.22], [.05, -.22], [.25, -.95]]]]],
    [['별', [[...Array(11)].map((_, i) => { const r = i * Math.PI / 5, k = i % 2 ? .4 : .98; return [Math.sin(r) * k, -Math.cos(r) * k] })]], ['물고기', [[...arc(-.2, 0, .72, .46, 28, 332), [.92, -.5], [.75, 0], [.92, .5], [.436, .216]], arc(-.55, -.1, .06)]], ['버섯', [[...arc(0, 0, .92, .85, 180, 360), [-.92, 0]], [[-.3, 0], [-.26, .85], [.26, .85], [.3, 0]]]], ['우산', [[...arc(0, 0, .92, .85, 180, 360), ...arc(.61, 0, .31, .18, 0, -180, 12), ...arc(0, 0, .31, .18, 0, -180, 12), ...arc(-.61, 0, .31, .18, 0, -180, 12)], [[0, 0], [0, .72], ...arc(.17, .72, .17, .2, 180, 0, 12)]]]],
    [['집', [[[-.7, -.1], [-.7, .9], [.7, .9], [.7, -.1]], [[-.95, -.1], [0, -.92], [.95, -.1], [-.95, -.1]], [[-.2, .9], [-.2, .3], [.2, .3], [.2, .9]]]], ['고양이', [[...arc(0, .12, .8, .74, -48, 228), [-.72, -.9], [-.22, -.6], [.22, -.6], [.72, -.9], [.535, -.43]], ...both([arc(.3, 0, .08, .13), [[.25, .3], [.98, .2]], [[.25, .4], [.98, .5]]]), [[-.08, .24], [.08, .24], [0, .34], [-.08, .24]]]], ['꽃', [[...Array(61)].map((_, i) => { const r = i / 60 * 2 * Math.PI, k = .27 + .26 * Math.abs(Math.cos(r * 2.5)); return [Math.sin(r) * k, -.42 - Math.cos(r) * k] }), arc(0, -.42, .13), [[0, .02], [0, .95]], [[0, .7], [.25, .4], [.5, .4], [.35, .65], [0, .7]]]], ['눈사람', [arc(0, .42, .53), arc(0, -.45, .36), arc(-.13, -.52, .035), arc(.13, -.52, .035), arc(0, .25, .04), arc(0, .5, .04)]]],
    [['햄스터', [arc(0, .1, .9, .8), ...both([arc(.62, -.62, .27, .27, -150, 60), arc(.33, -.05, .09, .11), arc(.4, .38, .22, .2)]), [[-.09, .16], [.09, .16], [0, .26], [-.09, .16]]]], ['나비', [...both([[[.05, -.15], [.35, -.75], [.8, -.85], [.95, -.45], [.7, -.05], [.05, .05]], [[.05, .1], [.6, .15], [.75, .5], [.5, .85], [.2, .6], [.05, .25]], [[0, -.35], [.12, -.7], [.25, -.9]]]), arc(0, 0, .06, .4)]], ['달팽이', [[...Array(61)].map((_, i) => { const r = i / 60 * 5 * Math.PI, k = .06 + .56 * i / 60; return [.22 + Math.cos(r + Math.PI) * k, .02 + Math.sin(r + Math.PI) * k] }), [[.95, .68], [-.6, .68], [-.92, .4], [-.9, 0], [-.62, .02], [-.5, .3], [-.3, .5]], [[-.88, 0], [-.98, -.45]], [[-.68, 0], [-.62, -.45]]]]]];
})();
// 그림 점수. d 는 휴대폰이 보낸 수들(x * 128 + y, 획이 끊기는 곳은 -1). 자리와 크기는 맞춰 주고, 본보기를 얼마나 덮었는지와 엉뚱한 곳에 얼마나 그렸는지를 같이 본다. at(본보기의 점) → 그림판(0~127)의 자리
function inkScore(d, want) {
  const S = []; let c = null; for (const v of d) if (v < 0) c = null; else { if (!c) S.push(c = []); c.push([v >> 7, v & 127]) }
  const box = l => { const q = l.flat(), [a, b, e, f] = [0, 1].flatMap(k => { const z = q.map(p => p[k]); return [Math.min(...z), Math.max(...z)] }); return { x: (a + b) / 2, y: (e + f) / 2, s: Math.max(b - a, f - e) / 2 } }; if (!S.length) return { s: 0 }; const A = box(S), B = box(want); if (A.s < 6) return { s: 0 };
  const walk = (l, o) => l.flatMap(s => { const q = s.map(([x, y]) => [(x - o.x) / o.s, (y - o.y) / o.s]), r = [q[0]]; for (let i = 1; i < q.length; i++) { const [x, y] = q[i - 1], X = q[i][0] - x, Y = q[i][1] - y, n = Math.ceil(Math.hypot(X, Y) / .05); for (let j = 1; j <= n; j++) r.push([x + X * j / n, y + Y * j / n]) } return r }), a = walk(S, A), b = walk(want, B);
  const near = (p, q) => p.reduce((sum, [x, y]) => { let m = 9; for (const [X, Y] of q) m = Math.min(m, Math.hypot(x - X, y - Y)); return sum + Math.max(0, Math.min(1, 1 - (m - .05) / .2)) }, 0) / p.length; return { s: Math.round(100 * Math.sqrt(near(a, b) * near(b, a)) * Math.min(1, b.length * 1.5 / a.length)), at: ([x, y]) => [(x - B.x) / B.s * A.s + A.x, (y - B.y) / B.s * A.s + A.y] };
}
const heartAt = (u, a, b) => u < a ? {} : u > b ? { t: 1 } : (([x, y]) => ({ x: x * .8, y: y * .8, b: 1 }))(ICING[0][0][1][0][Math.round((u - a) / (b - a) * 40)]);   // 시범에서 하트를 그리는 손
const mine = (q, solo) => Array.isArray(q) ? q[solo ? 0 : 1] : q;
const padOf = (id, solo) => solo && GAMES[id].alone || GAMES[id].pad, lying = pad => !['tap', 'two', 'beat', 'shake', 'rub', 'pick', 'swipe', 'nine', 'ink'].includes(pad);   // lying: 두 손으로 잡아 휴대폰을 눕혀서 하는 조종
const cut = (q, T) => { T %= q.reduce((a, c) => a + c.sec, 0); let k = 0; while (T >= q[k].sec) T -= q[k++].sec; return [k, T] };   // 시범이 T초 지났을 때의 장면 번호와 그 장면에서 지난 시간
function hand(pad) {                                               // 휴대폰을 쥔 손. show(조종) 으로 움직인다
  const d = h('div', 'hand'), thumb = c => `<g class="${c}"><path d="M-10 0a10 11 0 0 1 20 0q0 14 6 24l9 110h-50l9-110q6-10 6-24z" fill="#fff6df" stroke="#0c1f12" stroke-width="2.5"/><path d="M-5.5 -2a5.5 6 0 0 1 11 0v4a5.5 4 0 0 1-11 0z" fill="#f1cfae"/></g>`, hole = k => [(k % 3 - 1) * 54, k < 3 ? -20 : 22];
  const knob = '<circle cx="-52" cy="4" r="29" fill="#ffffff14" stroke="#ffffff66" stroke-width="2.5"/><circle class="k" cx="-52" cy="4" r="17" fill="var(--c)"/>', face = {
    stick: knob, pad: knob + '<circle cx="54" cy="4" r="24" fill="var(--c)"/><circle class="p" cx="54" cy="4" r="29" fill="none" stroke="#fff6df" stroke-width="6" pathLength="100" stroke-dasharray="0 100" transform="rotate(-90 54 4)"/>',
    tilt: '<path class="l" d="M-40 -14l-24 14 24 14z" fill="var(--c)"/><path class="r" d="M40 -14l24 14-24 14z" fill="var(--c)"/><rect x="-26" y="-4" width="52" height="8" rx="4" fill="#fff6df"/>',
    shake: '<circle r="30" fill="none" stroke="var(--c)" stroke-width="7"/><path d="M-30 0h60M0 -30v60M-21 -21l42 42M21 -21l-42 42" stroke="var(--c)" stroke-width="3"/>', tap: '<circle class="k" r="36" fill="var(--c)"/><circle class="p" r="41" fill="none" stroke="#fff6df" stroke-width="5" opacity="0"/>',
    rubpad: knob + '<rect x="14" y="-34" width="76" height="72" rx="12" fill="var(--c)" opacity=".85"/><path d="M26 -14l50 8-50 8 50 8-50 8" fill="none" stroke="#201500" stroke-width="4" opacity=".45"/>', rub: '<rect x="-78" y="-38" width="156" height="76" rx="12" fill="var(--c)" opacity=".85"/><path d="M-56 -18l112 12-112 12 112 12" fill="none" stroke="#201500" stroke-width="4" opacity=".45"/><circle class="p" r="30" fill="none" stroke="#fff6df" stroke-width="6" opacity="0"/>',
    pick: [0, 1, 2, 3, 4, 5].map(k => `<rect class="g${k + 1}" x="${hole(k)[0] - 23}" y="${hole(k)[1] - 17}" width="46" height="34" rx="6" fill="#ffffff22"/><text x="${hole(k)[0]}" y="${hole(k)[1] + 9}" font-size="26" text-anchor="middle" fill="#fff6df">${k + 1}</text>`).join('') };
  face.two = [[-46, 1, '왼쪽'], [46, 2, '오른쪽']].map(([x, k, t]) => `<circle class="g${k}" cx="${x}" cy="0" r="36" fill="#ffffff22"/><text x="${x}" y="7" font-size="21" text-anchor="middle" fill="#fff6df">${t}</text>`).join('');
  face.swipe = '<g class="up" opacity="0"><path d="M-58 -7H26V-24L58 0 26 24V7H-58z" fill="var(--c)"/></g>';
  face.nine = [0, 1, 2, 3].map(k => `<g transform="translate(${(k % 2 - .5) * 46},${(k >> 1) * 46 - 23})"><rect class="g${k + 1}" x="-20" y="-20" width="40" height="40" rx="6" fill="#ffffff22"/><path d="M9 -4a10 10 0 1 0 1 6M11 -10v7h-7" fill="none" stroke="#fff6df" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></g>`).join('');
  face.ink = '<rect x="-46" y="-46" width="92" height="92" rx="9" fill="#5a3018" stroke="#dfa85f" stroke-width="4"/><path class="ln" fill="none" stroke="var(--c)" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>'; let trail = '';
  face.beat = '<path class="up" d="M0 -44l24 26h-13v26h-22v-26h-13z" fill="#fff6df" opacity="0"/><circle class="k" cy="6" r="34" fill="var(--c)"/>';
  face.aim = face.tilt.replace(/<rect.*$/, '') + '<circle cx="0" cy="0" r="22" fill="var(--c)"/><circle class="p" r="27" fill="none" stroke="#fff6df" stroke-width="6" pathLength="100" stroke-dasharray="0 100" transform="rotate(-90)"/>'; face.surf = face.tilt;
  d.innerHTML = `<svg viewBox="-130 -78 260 158" aria-hidden="true"><path class="s" d="M-122 -26q-10 26 0 52M122 -26q10 26 0 52" fill="none" stroke="#fff6df" stroke-width="5" stroke-linecap="round" opacity="0"/><g class="ph"><rect x="-106" y="-56" width="212" height="112" rx="15" fill="#050a06" stroke="#8a9a80" stroke-width="3"/><rect x="-97" y="-48" width="194" height="96" rx="8" fill="#1d4228"/>${face[pad]}${thumb('tl')}${thumb('tr')}</g></svg>`;
  const at = (c, k, v) => d.querySelector('.' + c)?.setAttribute(k, v), sides = () => { at('tl', 'transform', 'translate(-88,14) rotate(24)'); at('tr', 'transform', 'translate(88,14) rotate(-24)') }; let gx = 60, gy = 40; d.show = ({ x = 0, y = 0, b = 0, p = 0, t = 0, g = 0, f = 0 }) => {
    if (pad === 'pad' || pad === 'stick') { const X = x * 17, Y = y * 17, u = b ? 0 : 1; at('k', 'transform', `translate(${X},${Y})`); at('p', 'stroke-dasharray', `${b ? Math.min(1, Math.max(0, p)) * 100 : 0} 100`); at('tl', 'transform', `translate(${-52 + X},${11 + Y}) rotate(28)`); at('tr', 'transform', pad === 'pad' ? `translate(${54 + u * 14},${10 + u * 18 - f * 40}) rotate(-28) scale(${b ? .94 : 1.04})` : 'translate(88,14) rotate(-24)') }
    else if (pad === 'rubpad' || pad === 'rub') { const n = performance.now() / 1000, z = Math.sin(n * 24) * t; if (pad === 'rubpad') { const X = x * 17, Y = y * 17; at('k', 'transform', `translate(${X},${Y})`); at('tl', 'transform', `translate(${-52 + X},${11 + Y}) rotate(28)`); at('tr', 'transform', t ? `translate(${54 + z * 24},${12 + z * 8}) rotate(-28)` : 'translate(74,26) rotate(-28)') } else { at('tl', 'transform', 'translate(-88,14) rotate(24)'); at('p', 'opacity', b ? 1 : 0); at('tr', 'transform', t ? `translate(${10 + z * 44},${10 + z * 6}) rotate(-34)` : b ? 'translate(6,4) rotate(-34) scale(.94)' : 'translate(24,22) rotate(-34) scale(1.04)') } }
    else if (pad === 'aim') { at('ph', 'transform', `rotate(${t * 26}) scale(.82)`); at('l', 'opacity', t < -.08 ? 1 : .2); at('r', 'opacity', t > .08 ? 1 : .2); at('p', 'stroke-dasharray', `${b ? Math.min(1, Math.max(0, p)) * 100 : 0} 100`); at('tl', 'transform', 'translate(-88,14) rotate(24)'); at('tr', 'transform', b ? 'translate(5,7) rotate(-34) scale(.94)' : 'translate(24,24) rotate(-34) scale(1.04)') }
    else if (pad === 'surf') { const n = performance.now() / 1000, k = Math.abs(y); at('ph', 'transform', `translate(${Math.sin(n * 34) * 9 * k},${Math.sin(n * 34 + .6) * 4 * k}) rotate(${t * 26 + Math.sin(n * 34) * 7 * k}) scale(.8)`); at('s', 'opacity', k * .9); at('l', 'opacity', t < -.08 ? 1 : .2); at('r', 'opacity', t > .08 ? 1 : .2); sides() }
    else if (pad === 'tilt') { at('ph', 'transform', `rotate(${t * 26}) scale(.82)`); at('l', 'opacity', t < -.08 ? 1 : .2); at('r', 'opacity', t > .08 ? 1 : .2); sides() }
    else if (pad === 'shake') { const n = performance.now() / 1000; at('ph', 'transform', `translate(${Math.sin(n * 34) * 9 * t},${Math.sin(n * 34 + .6) * 4 * t}) rotate(${Math.sin(n * 34) * 7 * t}) scale(.8)`); at('s', 'opacity', t * .9); sides() }
    else if (pad === 'two') for (const k of [1, 2]) { const on = b && g === k, s = k < 2 ? -1 : 1; at('g' + k, 'fill', on ? 'var(--c)' : '#ffffff22'); at(k < 2 ? 'tl' : 'tr', 'transform', `translate(${s * (on ? 46 : 58)},${on ? 12 : 28}) rotate(${-s * 26}) scale(${on ? .94 : 1.04})`) }
    else if (pad === 'beat') { at('k', 'r', b ? 30 : 34); at('k', 'opacity', 1 - f * .5); at('up', 'opacity', Math.min(1, f * 3)); at('tl', 'transform', 'translate(-88,14) rotate(24)'); at('tr', 'transform', b ? `translate(6,${12 - f * 46}) rotate(-34) scale(.94)` : 'translate(26,28) rotate(-34) scale(1.04)') }
    else if (pad === 'nine') { for (let k = 1; k < 5; k++) at('g' + k, 'fill', b && g === k ? 'var(--c)' : '#ffffff22'); const [X, Y] = g ? [((g - 1) % 2 - .5) * 46, (g > 2 ? 23 : -23)] : [40, 44]; gx += (X - gx) * .3; gy += (Y - gy) * .3; at('tl', 'transform', 'translate(-88,14) rotate(24)'); at('tr', 'transform', `translate(${gx + 6},${gy + 6}) rotate(-30) scale(${b ? .94 : 1.04})`) }
    else if (pad === 'ink') { if (!b) { if (!t) trail = '' } else trail += `${trail ? 'L' : 'M'}${(x * 42).toFixed(1)} ${(y * 42).toFixed(1)}`; at('ln', 'd', trail || 'M0 0'); at('ln', 'opacity', trail ? 1 : 0); at('tl', 'transform', 'translate(-88,14) rotate(24)'); at('tr', 'transform', b ? `translate(${x * 42 + 4},${y * 42 + 6}) rotate(-34) scale(.94)` : 'translate(56,34) rotate(-34) scale(1.04)') }
    else if (pad === 'swipe') { at('up', 'transform', `rotate(${t * 360}) scale(.8)`); at('up', 'opacity', b ? 1 : 0); at('tl', 'transform', 'translate(-88,14) rotate(24)'); at('tr', 'transform', b ? `translate(${x * 40 + 4},${y * 30 + 8}) rotate(-34) scale(.94)` : 'translate(26,28) rotate(-34) scale(1.04)') }
    else if (pad === 'tap') { at('k', 'r', b ? 32 : 36); at('p', 'opacity', b ? 1 : 0); at('tl', 'transform', 'translate(-88,14) rotate(24)'); at('tr', 'transform', b ? 'translate(6,4) rotate(-34) scale(.94)' : 'translate(26,24) rotate(-34) scale(1.04)') }
    else { const [X, Y] = g ? hole(g - 1) : [66, 46]; gx += (X - gx) * .2; gy += (Y - gy) * .2; for (let k = 1; k < 7; k++) at('g' + k, 'fill', k === g && Math.abs(gx - X) < 9 ? 'var(--c)' : '#ffffff22'); at('tl', 'transform', 'translate(-88,14) rotate(24)'); at('tr', 'transform', `translate(${gx + 8},${gy + 6}) rotate(-30)`) }
  }; d.show({}); return d;
}
// 시범에 맞춰 움직이는 손. 혼자와 나머지의 조종이 다르면 장면에 따라 손도 바뀐다
function guide(id) { const G = GAMES[id], box = h('div', 'hand'); let was, now; box.play = (k, u) => { const pad = padOf(id, G.mode === 'solo' && !G.demo[k].who); if (pad !== was) { was = pad; now = hand(pad); now.className = ''; box.replaceChildren(now) } now.show(G.demo[k].in(u)) }; box.play(0, 0); return box }
