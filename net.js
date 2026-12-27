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
const live = peer => peer.dc?.readyState === 'open';
// ---------- 화면 조각: 이름은 늘 글자로만 넣는다 ----------
const h = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.flat().filter(k => k !== null && k !== undefined && k !== false)); return e };
const cleanName = s => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 8) || '손님';
const HAMS = [['골든', '#e23b3b'], ['정글리안', '#2f7fe0'], ['푸딩', '#8a4fd0'], ['화이트 펄', '#2fae6a'], ['로보로브스키', '#ff8420'], ['블랙', '#ffc52e']];
// 시범 대본. in(u) = 그 장면이 u초 지났을 때 시범 햄스터의 조종 { x, y 스틱, b 누름, p 볼 부푼 정도, t 기울기·흔들기·문지르기 세기 }. 파도 타기(surf)만 t 기울기, y 흔들기
const ease = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u), bump = (u, a, b, c, d) => ease((u - a) / b) - ease((u - c) / d);
const TEAM = [['딸기 편', '#ff4f8b'], ['민트 편', '#3fe0c5']];        // 편 게임의 두 편
// pad 조종 방식, alone 혼자인 사람의 조종 방식, mode team 편 게임 / solo 혼자 대 나머지, role [혼자, 나머지] 가 하는 일, slow 연결이 느려도 되는 게임, hand 시범에 그릴 손, cast 시범에 나오는 수
// tip 휴대폰 조종 화면의 안내, btn 단추 글, full 끝까지 누르는 시간(초)
// 시범 장면의 who 는 그 장면에서 조종을 보여 주는 햄스터의 번호. in 의 g 는 고른 굴 번호
const GAMES = {
  push: { name: '그루터기 밀어내기', pad: 'pad', sec: 45, demo: [
    { sec: 3.3, text: '왼쪽을 밀면 그쪽으로 달립니다', in: u => u < 3 ? { x: Math.cos(u * 2.0944), y: -Math.sin(u * 2.0944) } : {} },
    { sec: 2.2, text: '오른쪽을 꾹 누르면 볼이 부풉니다', in: u => ({ x: u > 1.8 ? 1 : 0, b: u > .4, p: (u - .4) / .8 }) },
    { sec: 3.6, text: '떼면 들이받습니다\n떨어뜨리면 2점', in: u => ({ x: u < .4 ? 1 : 0 }) },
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
    { sec: 5, text: '꾹 눌렀다 떼면 세게 들이받습니다\n도토리를 상대 편 구멍에 넣으세요', in: u => ({ x: u > 1.5 && u < 2 ? 1 : 0, b: u > .6 && u < 1.6, p: (u - .6) / .8 }) },
    { sec: 3.6, text: '마지막 15초에는 도토리가 세 개입니다', in: u => ({ x: u > .8 ? .7 * Math.cos(u * 2) : 0, y: u > .8 ? .7 * Math.sin(u * 2) : 0 }) }] },
  pecker: { zoom: 1.2, name: '딱따구리', pad: 'stick', alone: 'pad', btn: '쪼기', hand: 'pad', mode: 'solo', role: ['딱따구리를 타고 바닥을 쫍니다', '딱따구리를 피해 달아납니다'], sec: 40, demo: [
    { sec: 4, text: '혼자: 왼쪽을 밀어 겨누고\n오른쪽을 눌러 쫍니다', in: u => ({ x: u > .3 && u < 1.1 ? .5 : 0, b: u > 1.5 && u < 1.8 }) },
    { sec: 4, who: 1, text: '나머지: 표시된 조각에서 달아나세요', in: u => ({ x: u > 1 && u < 1.55 ? -1 : 0 }) },
    { sec: 5.2, who: 1, text: '조각과 함께 떨어지면 딱따구리가 1점\n점수를 다 채우면 딱따구리가 이깁니다', in: () => ({}) },
    { sec: 2.6, text: '마지막 12초에는 두 배로 빨라집니다', in: u => ({ x: -.4, b: u > .4 && u < .8 || u > 1.3 && u < 1.7 }) }] },
  shower: { name: '씨앗 소나기', pad: 'pad', sec: 45, demo: [
    { sec: 3.6, text: '씨앗을 밟으면 볼에 담깁니다\n많이 담으면 느려집니다', in: u => ({ x: u > .4 && u < 2.1 ? .95 : 0 }) },
    { sec: 3.2, text: '내 색깔 굴에 들어가면 저절로 뱉습니다', in: u => u > .3 && u < 1.05 ? { x: -.776, y: -.63 } : {} },
    { sec: 4, text: '꾹 눌렀다 떼면 들이받습니다\n맞은 햄스터는 씨앗을 쏟습니다', in: u => ({ x: u > 1.3 && u < 1.6 ? 1 : 0, b: u > .4 && u < 1.4, p: (u - .4) / .8 }) },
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
};
const padOf = (id, solo) => solo && GAMES[id].alone || GAMES[id].pad, lying = pad => !['tap', 'shake', 'rub', 'pick'].includes(pad);   // lying: 두 손으로 잡아 휴대폰을 눕혀서 하는 조종
const cut = (q, T) => { T %= q.reduce((a, c) => a + c.sec, 0); let k = 0; while (T >= q[k].sec) T -= q[k++].sec; return [k, T] };   // 시범이 T초 지났을 때의 장면 번호와 그 장면에서 지난 시간
function hand(pad) {                                               // 휴대폰을 쥔 손. show(조종) 으로 움직인다
  const d = h('div', 'hand'), thumb = c => `<g class="${c}"><path d="M-10 0a10 11 0 0 1 20 0q0 14 6 24l9 110h-50l9-110q6-10 6-24z" fill="#fff6df" stroke="#0c1f12" stroke-width="2.5"/><path d="M-5.5 -2a5.5 6 0 0 1 11 0v4a5.5 4 0 0 1-11 0z" fill="#f1cfae"/></g>`, hole = k => [(k % 3 - 1) * 54, k < 3 ? -20 : 22];
  const knob = '<circle cx="-52" cy="4" r="29" fill="#ffffff14" stroke="#ffffff66" stroke-width="2.5"/><circle class="k" cx="-52" cy="4" r="17" fill="var(--c)"/>', face = {
    stick: knob, pad: knob + '<circle cx="54" cy="4" r="24" fill="var(--c)"/><circle class="p" cx="54" cy="4" r="29" fill="none" stroke="#fff6df" stroke-width="6" pathLength="100" stroke-dasharray="0 100" transform="rotate(-90 54 4)"/>',
    tilt: '<path class="l" d="M-40 -14l-24 14 24 14z" fill="var(--c)"/><path class="r" d="M40 -14l24 14-24 14z" fill="var(--c)"/><rect x="-26" y="-4" width="52" height="8" rx="4" fill="#fff6df"/>',
    shake: '<circle r="30" fill="none" stroke="var(--c)" stroke-width="7"/><path d="M-30 0h60M0 -30v60M-21 -21l42 42M21 -21l-42 42" stroke="var(--c)" stroke-width="3"/>', tap: '<circle class="k" r="36" fill="var(--c)"/><circle class="p" r="41" fill="none" stroke="#fff6df" stroke-width="5" opacity="0"/>',
    rubpad: knob + '<rect x="14" y="-34" width="76" height="72" rx="12" fill="var(--c)" opacity=".85"/><path d="M26 -14l50 8-50 8 50 8-50 8" fill="none" stroke="#201500" stroke-width="4" opacity=".45"/>', rub: '<rect x="-78" y="-38" width="156" height="76" rx="12" fill="var(--c)" opacity=".85"/><path d="M-56 -18l112 12-112 12 112 12" fill="none" stroke="#201500" stroke-width="4" opacity=".45"/><circle class="p" r="30" fill="none" stroke="#fff6df" stroke-width="6" opacity="0"/>',
    pick: [0, 1, 2, 3, 4, 5].map(k => `<rect class="g${k + 1}" x="${hole(k)[0] - 23}" y="${hole(k)[1] - 17}" width="46" height="34" rx="6" fill="#ffffff22"/><text x="${hole(k)[0]}" y="${hole(k)[1] + 9}" font-size="26" text-anchor="middle" fill="#fff6df">${k + 1}</text>`).join('') };
  face.aim = face.tilt.replace(/<rect.*$/, '') + '<circle cx="0" cy="0" r="22" fill="var(--c)"/><circle class="p" r="27" fill="none" stroke="#fff6df" stroke-width="6" pathLength="100" stroke-dasharray="0 100" transform="rotate(-90)"/>'; face.surf = face.tilt;
  d.innerHTML = `<svg viewBox="-130 -78 260 158" aria-hidden="true"><path class="s" d="M-122 -26q-10 26 0 52M122 -26q10 26 0 52" fill="none" stroke="#fff6df" stroke-width="5" stroke-linecap="round" opacity="0"/><g class="ph"><rect x="-106" y="-56" width="212" height="112" rx="15" fill="#050a06" stroke="#8a9a80" stroke-width="3"/><rect x="-97" y="-48" width="194" height="96" rx="8" fill="#1d4228"/>${face[pad]}${thumb('tl')}${thumb('tr')}</g></svg>`;
  const at = (c, k, v) => d.querySelector('.' + c)?.setAttribute(k, v), sides = () => { at('tl', 'transform', 'translate(-88,14) rotate(24)'); at('tr', 'transform', 'translate(88,14) rotate(-24)') }; let gx = 60, gy = 40; d.show = ({ x = 0, y = 0, b = 0, p = 0, t = 0, g = 0 }) => {
    if (pad === 'pad' || pad === 'stick') { const X = x * 17, Y = y * 17, u = b ? 0 : 1; at('k', 'transform', `translate(${X},${Y})`); at('p', 'stroke-dasharray', `${b ? Math.min(1, Math.max(0, p)) * 100 : 0} 100`); at('tl', 'transform', `translate(${-52 + X},${11 + Y}) rotate(28)`); at('tr', 'transform', pad === 'pad' ? `translate(${54 + u * 14},${10 + u * 18}) rotate(-28) scale(${b ? .94 : 1.04})` : 'translate(88,14) rotate(-24)') }
    else if (pad === 'rubpad' || pad === 'rub') { const n = performance.now() / 1000, z = Math.sin(n * 24) * t; if (pad === 'rubpad') { const X = x * 17, Y = y * 17; at('k', 'transform', `translate(${X},${Y})`); at('tl', 'transform', `translate(${-52 + X},${11 + Y}) rotate(28)`); at('tr', 'transform', t ? `translate(${54 + z * 24},${12 + z * 8}) rotate(-28)` : 'translate(74,26) rotate(-28)') } else { at('tl', 'transform', 'translate(-88,14) rotate(24)'); at('p', 'opacity', b ? 1 : 0); at('tr', 'transform', t ? `translate(${10 + z * 44},${10 + z * 6}) rotate(-34)` : b ? 'translate(6,4) rotate(-34) scale(.94)' : 'translate(24,22) rotate(-34) scale(1.04)') } }
    else if (pad === 'aim') { at('ph', 'transform', `rotate(${t * 26}) scale(.82)`); at('l', 'opacity', t < -.08 ? 1 : .2); at('r', 'opacity', t > .08 ? 1 : .2); at('p', 'stroke-dasharray', `${b ? Math.min(1, Math.max(0, p)) * 100 : 0} 100`); at('tl', 'transform', 'translate(-88,14) rotate(24)'); at('tr', 'transform', b ? 'translate(5,7) rotate(-34) scale(.94)' : 'translate(24,24) rotate(-34) scale(1.04)') }
    else if (pad === 'surf') { const n = performance.now() / 1000, k = Math.abs(y); at('ph', 'transform', `translate(${Math.sin(n * 34) * 9 * k},${Math.sin(n * 34 + .6) * 4 * k}) rotate(${t * 26 + Math.sin(n * 34) * 7 * k}) scale(.8)`); at('s', 'opacity', k * .9); at('l', 'opacity', t < -.08 ? 1 : .2); at('r', 'opacity', t > .08 ? 1 : .2); sides() }
    else if (pad === 'tilt') { at('ph', 'transform', `rotate(${t * 26}) scale(.82)`); at('l', 'opacity', t < -.08 ? 1 : .2); at('r', 'opacity', t > .08 ? 1 : .2); sides() }
    else if (pad === 'shake') { const n = performance.now() / 1000; at('ph', 'transform', `translate(${Math.sin(n * 34) * 9 * t},${Math.sin(n * 34 + .6) * 4 * t}) rotate(${Math.sin(n * 34) * 7 * t}) scale(.8)`); at('s', 'opacity', t * .9); sides() }
    else if (pad === 'tap') { at('k', 'r', b ? 32 : 36); at('p', 'opacity', b ? 1 : 0); at('tl', 'transform', 'translate(-88,14) rotate(24)'); at('tr', 'transform', b ? 'translate(6,4) rotate(-34) scale(.94)' : 'translate(26,24) rotate(-34) scale(1.04)') }
    else { const [X, Y] = g ? hole(g - 1) : [66, 46]; gx += (X - gx) * .2; gy += (Y - gy) * .2; for (let k = 1; k < 7; k++) at('g' + k, 'fill', k === g && Math.abs(gx - X) < 9 ? 'var(--c)' : '#ffffff22'); at('tl', 'transform', 'translate(-88,14) rotate(24)'); at('tr', 'transform', `translate(${gx + 8},${gy + 6}) rotate(-30)`) }
  }; d.show({}); return d;
}
