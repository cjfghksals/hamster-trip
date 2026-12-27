// 효과음. 소리 파일 없이 브라우저가 만든다
let ac, out, buf; const on = () => { if (ac) return ac.resume(); ac = new AudioContext(); out = ac.createDynamicsCompressor(); const g = ac.createGain(); g.gain.value = .7; out.connect(g).connect(ac.destination); buf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1 };
const env = (t, d, v) => { const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .005); g.gain.exponentialRampToValueAtTime(.0001, t + d); g.connect(out); return g };
const tone = (t, f, d, v = .2, type = 'sine', to = f) => { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + d); o.connect(env(t, d, v)); o.start(t); o.stop(t + d + .05) };
const hiss = (t, f, d, v = .2, q = 1, to = f) => { const s = ac.createBufferSource(), b = ac.createBiquadFilter(); s.buffer = buf; s.loop = true; b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + d); s.connect(b).connect(env(t, d, v)); s.start(t, Math.random()); s.stop(t + d + .05) };
const run = (t, l, gap, v = .2) => l.forEach((f, i) => { tone(t + i * gap, f, .35, v, 'triangle'); tone(t + i * gap, f * 2, .18, v * .35) });
const KIT = {
  join: t => run(t, [523, 784], .09), tick: t => tone(t, 660, .13, .3, 'triangle'), go: t => { run(t, [784, 1047], .06, .3); hiss(t, 900, .3, .2, 1, 4000) },
  squeak: (t, k = 1) => { const f = 1900 + Math.random() * 700; tone(t, f, .09, .1 * k, 'sine', f * 1.5); tone(t + .08, f * 1.4, .1, .08 * k, 'sine', f * .8) },
  dash: t => hiss(t, 500, .25, .35, 1.2, 2600), hit: (t, k = 1) => { tone(t, 150, .22, .6 * k, 'sine', 48); hiss(t, 700, .09, .5 * k, .8) }, bump: t => tone(t, 190, .1, .2, 'sine', 90),
  ko: t => { tone(t, 90, .5, .6, 'sine', 34); hiss(t, 1400, .5, .3, .7, 300); run(t + .1, [659, 988, 1319], .06, .2) }, acorn: t => { hiss(t, 2400, .07, .5, 2); tone(t, 240, .16, .5, 'triangle', 110) },
  spill: t => { for (let i = 0; i < 3; i++) hiss(t + i * .03, 4200 + Math.random() * 2000, .03, .16, 3) }, wind: t => hiss(t, 300, 2, .3, .6, 900), end: t => { hiss(t, 2800, .5, .25, 4, 2500); tone(t, 1480, .5, .16, 'square', 1460) }, win: t => run(t, [523, 659, 784, 1047, 784, 1047, 1319], .1, .26),
};
export const sfx = (k, a) => { if (ac?.state === 'running' && !sfx.off) KIT[k](ac.currentTime + .01, a) }; sfx.on = on; sfx.names = Object.keys(KIT);
