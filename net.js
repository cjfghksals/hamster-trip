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
// 시범 대본. in(u) = 그 장면이 u초 지났을 때 시범 햄스터의 조종 { x, y 스틱, b 누름, p 볼 부푼 정도, t 기울기 }
const ease = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u), bump = (u, a, b, c, d) => ease((u - a) / b) - ease((u - c) / d);
const GAMES = {
  push: { name: '그루터기 밀어내기', pad: 'pad', sec: 45, demo: [
    { sec: 3.3, text: '왼쪽을 밀면 그쪽으로 달립니다', in: u => u < 3 ? { x: Math.cos(u * 2.0944), y: -Math.sin(u * 2.0944) } : {} },
    { sec: 2.2, text: '오른쪽을 꾹 누르면 볼이 부풉니다', in: u => ({ x: u > 1.8 ? 1 : 0, b: u > .4, p: (u - .4) / .8 }) },
    { sec: 3.6, text: '떼면 들이받습니다\n떨어뜨리면 2점', in: u => ({ x: u < .4 ? 1 : 0 }) },
    { sec: 6.4, text: '떨어지면 1점을 잃고\n나뭇잎을 타고 돌아옵니다', in: () => ({}) },
    { sec: 3.8, text: '떨어지는 도토리를 피하세요\n마지막 15초는 돌풍, 점수 두 배', in: u => ({ x: u > .6 && u < 3 ? -.35 : 0 }) }] },
  bowl: { name: '공 위의 해바라기씨', pad: 'tilt', sec: 40, demo: [
    { sec: 5.4, text: '햄스터가 기울면\n휴대폰을 반대쪽으로 기울이세요', in: u => ({ t: (u < 2.7 ? -.9 : .9) * bump(u % 2.7, .7, .35, 1.7, .4) }) },
    { sec: 4, text: '많이 기울면 씨가 쏟아집니다\n가장 많이 남기면 이깁니다', in: u => ({ t: -.2 * Math.sin(u * 3) }) },
    { sec: 4.6, text: '나무뿌리와 옆바람을 조심하세요\n넘어지면 끝납니다', in: u => ({ t: -bump(u, 1, .35, 2.2, .5) }) }] },
};
const cut = (q, T) => { T %= q.reduce((a, c) => a + c.sec, 0); let k = 0; while (T >= q[k].sec) T -= q[k++].sec; return [k, T] };   // 시범이 T초 지났을 때의 장면 번호와 그 장면에서 지난 시간
function hand(pad) {                                               // 휴대폰을 쥔 손. show(조종) 으로 움직인다
  const d = h('div', 'hand'), thumb = c => `<g class="${c}"><path d="M-10 0a10 11 0 0 1 20 0q0 14 6 24l9 110h-50l9-110q6-10 6-24z" fill="#fff6df" stroke="#0c1f12" stroke-width="2.5"/><path d="M-5.5 -2a5.5 6 0 0 1 11 0v4a5.5 4 0 0 1-11 0z" fill="#f1cfae"/></g>`;
  d.innerHTML = `<svg viewBox="-130 -78 260 158" aria-hidden="true"><g class="ph"><rect x="-106" y="-56" width="212" height="112" rx="15" fill="#050a06" stroke="#8a9a80" stroke-width="3"/><rect x="-97" y="-48" width="194" height="96" rx="8" fill="#1d4228"/>${pad === 'pad'
    ? '<circle cx="-52" cy="4" r="29" fill="#ffffff14" stroke="#ffffff66" stroke-width="2.5"/><circle class="k" cx="-52" cy="4" r="17" fill="var(--c)"/><circle cx="54" cy="4" r="24" fill="var(--c)"/><circle class="p" cx="54" cy="4" r="29" fill="none" stroke="#fff6df" stroke-width="6" pathLength="100" stroke-dasharray="0 100" transform="rotate(-90 54 4)"/>'
    : '<path class="l" d="M-40 -14l-24 14 24 14z" fill="var(--c)"/><path class="r" d="M40 -14l24 14-24 14z" fill="var(--c)"/><rect x="-26" y="-4" width="52" height="8" rx="4" fill="#fff6df"/>'}${thumb('tl')}${thumb('tr')}</g></svg>`;
  const at = (c, k, v) => d.querySelector('.' + c)?.setAttribute(k, v); d.show = ({ x = 0, y = 0, b = 0, p = 0, t = 0 }) => {
    if (pad === 'pad') { const X = x * 17, Y = y * 17, u = b ? 0 : 1; at('k', 'transform', `translate(${X},${Y})`); at('p', 'stroke-dasharray', `${b ? Math.min(1, Math.max(0, p)) * 100 : 0} 100`); at('tl', 'transform', `translate(${-52 + X},${11 + Y}) rotate(28)`); at('tr', 'transform', `translate(${54 + u * 14},${10 + u * 18}) rotate(-28) scale(${b ? .94 : 1.04})`) }
    else { at('ph', 'transform', `rotate(${t * 26}) scale(.82)`); at('l', 'opacity', t < -.08 ? 1 : .2); at('r', 'opacity', t > .08 ? 1 : .2); at('tl', 'transform', 'translate(-88,14) rotate(24)'); at('tr', 'transform', 'translate(88,14) rotate(-24)') }
  }; d.show({}); return d;
}
