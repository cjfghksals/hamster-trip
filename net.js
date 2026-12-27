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
const GAMES = {
  push: { name: '그루터기 밀어내기', rule: '상대를 그루터기 밖으로 떨어뜨리면 2점, 떨어지면 1점 빠집니다', tip: '왼쪽은 달리기. 단추를 꾹 눌러 볼을 부풀렸다가 떼면 들이받기', sec: 45 },
  bowl: { name: '공 위의 해바라기씨', rule: '공 위에서 균형을 잡고 그릇의 해바라기씨를 지킵니다', tip: '휴대폰을 좌우로 기울여 균형 잡기', sec: 40 },
};
