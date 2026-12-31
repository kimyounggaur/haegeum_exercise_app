// 소리와 시각: 오디오 시계가 기준이고 그림은 그 시각을 따라간다. 소리를 쓸 수 없으면 화면 시계로 움직인다
let info = {};
try {
  const res = await fetch("./data/sound.json");
  if (!res.ok) throw new Error("sound.json " + res.status);
  info = await res.json();
} catch (e) {
  console.warn("소리 정보(sound.json)를 불러오지 못했습니다", e.message || e);
}
const raw = new Map(), ready = new Map();
// 곡 연습: 길게 늘일 때 되풀이할 구간(초, 소리 파일의 시각). 없으면 늘이지 않고 낸다
let sustain = {};
try {
  const res = await fetch("./data/sustain.json");
  if (res.ok) sustain = await res.json();
} catch (e) {
  console.warn("되풀이 구간(sustain.json)을 불러오지 못했습니다", e.message || e);
}
// 되풀이 구간의 끝 30ms를 구간 바로 앞의 소리로 겹쳐 넘긴다. 끝에서 처음으로 돌아갈 때 파형이 끊기지 않는다(원래 소리는 그대로 두고 따로 만든다)
const SEAM = 0.03;
function seam(b, skip, loop) {
  const r = b.sampleRate, n = Math.round(SEAM * r), from = Math.round((skip + loop[0]) * r), to = Math.round((skip + loop[1]) * r);
  if (from < n || to > b.length || to - from < 2 * n) return null;
  const out = ac.createBuffer(b.numberOfChannels, b.length, r);
  for (let c = 0; c < b.numberOfChannels; c++) {
    const x = b.getChannelData(c), y = out.getChannelData(c);
    y.set(x);
    for (let i = 0; i < n; i++) { const w = (i + 0.5) / n; y[to - n + i] = x[to - n + i] * (1 - w) + x[from - n + i] * w; }
  }
  return { b: out, from: from / r, to: to / r };
}
const done = new Map(), booked = new Set();   // done: 다 풀어 둔 소리. booked: 때를 정해 예약해 둔 소리
let ac = null, gain = null, src = null, run = 0, loud = true;
const withTimeout = (promise, ms, msg) => {
  let id = 0;
  return Promise.race([
    promise,
    new Promise((_, no) => { id = setTimeout(() => no(new Error(msg)), ms); }),
  ]).finally(() => clearTimeout(id));
};
const get = (n) => {
  if (ready.has(n)) return Promise.resolve(null);
  if (!raw.has(n)) raw.set(n, fetch(`./snd/${n}.mp3`).then((r) => { if (!r.ok) throw new Error(n + " " + r.status); return r.arrayBuffer(); }).catch((e) => { raw.delete(n); throw e; }));
  return raw.get(n);
};
function open() { const A = window.AudioContext || window.webkitAudioContext; if (!ac && A) { ac = new A({ latencyHint: "interactive" }); gain = ac.createGain(); gain.gain.value = loud ? 1 : 0; gain.connect(ac.destination); try { navigator.audioSession.type = "playback"; } catch {} } ac?.resume?.().catch(() => {}); return ac; }
// 푼 소리의 첫머리에 빈 자리가 덧붙는 브라우저가 있어, 소리가 시작하는 자리를 재서 맞춘다
async function buffer(n) {
  if (!ready.has(n)) ready.set(n, (async () => {
    const ab = await get(n);
    const b = await ac.decodeAudioData(ab.slice(0)), x = b.getChannelData(0);
    let p = 0, i = 0;
    for (const v of x) p = Math.max(p, Math.abs(v));
    while (i < x.length && Math.abs(x[i]) <= 0.05 * p) i++;
    const skip = info[n] ? Math.min(0.08, Math.max(0, i / b.sampleRate - info[n].on)) : 0;
    raw.delete(n);
    const looped = sustain[n] ? seam(b, skip, sustain[n]) : null;
    done.set(n, { b: looped?.b || b, skip, loop: looped && [looped.from, looped.to] });
    return { b, skip };
  })().catch((e) => { ready.delete(n); throw e; }));
  return ready.get(n);
}
export const player = {
  info, load: (n) => (ready.has(n) ? Promise.resolve() : get(n).catch(() => {})), open,
  sound(on) { loud = on; if (gain) gain.gain.setTargetAtTime(on ? 1 : 0, ac.currentTime, 0.015); },
  stop() { run++; if (src) { try { src.onended = null; gain && src.g.gain.setTargetAtTime(0, ac.currentTime, 0.02); src.stop(ac.currentTime + 0.12); } catch {} src = null; } },
  // ── 곡 연습: 때를 정해 내는 소리 ──
  // 소리판의 지금 시각(초). 소리를 쓸 수 없으면 null
  get time() { return ac && ac.state === "running" ? ac.currentTime : null; },
  // 예약한 소리가 귀에 닿기까지 늦는 시간(초). 많아야 0.25
  get lag() { return ac ? Math.min(0.25, ac.outputLatency || ac.baseLatency || 0) : 0; },
  // 이름들의 소리를 받아 풀어 둔다. 값: 모두 준비됐고 소리를 낼 수 있으면 true
  async ready(names) {
    open();
    if (!ac) return false;
    const resume = ac.state !== "running" ? withTimeout(ac.resume(), 500, "resume").catch(() => {}) : Promise.resolve();
    try { await Promise.all([withTimeout(Promise.all(names.map(buffer)), 6000, "late"), resume]); }
    catch (e) { console.warn("소리 없이 움직입니다", e.message); await resume; return false; }
    return ac.state === "running";
  },
  // name 소리를 at(소리판 시각)부터 end까지 낸다. 길면 가운데 구간을 되풀이해 늘이고, 끝의 fade초 동안 줄인다. level은 크기
  note({ name, at, end, fade = 0.06, level = 1 }) {
    const s = done.get(name);
    if (!ac || !s || !(end > at)) return false;
    const n = ac.createBufferSource(), g = ac.createGain(), loop = s.loop, f = Math.min(fade, (end - at) / 2);
    n.buffer = s.b;
    if (loop) { n.loop = true; n.loopStart = loop[0]; n.loopEnd = loop[1]; }
    g.gain.setValueAtTime(level, at);
    g.gain.setValueAtTime(level, end - f);
    g.gain.linearRampToValueAtTime(0, end);
    n.connect(g).connect(gain);
    n.start(at, s.skip);
    n.stop(end + 0.02);
    n.g = g; booked.add(n); n.onended = () => booked.delete(n);
    return true;
  },
  // 예비 박의 딱 소리. strong: 첫 박
  click(at, strong) {
    if (!ac) return false;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = "triangle"; o.frequency.value = strong ? 1800 : 1300;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.5, at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.08);
    o.connect(g).connect(gain);
    o.start(at); o.stop(at + 0.1);
    o.g = g; booked.add(o); o.onended = () => booked.delete(o);
    return true;
  },
  // 예약한 소리를 모두 멈춘다(아직 나지 않은 것도 나지 않게)
  hush() {
    for (const n of booked) { try { n.onended = null; n.g.gain.cancelScheduledValues(0); n.g.gain.setValueAtTime(n.g.gain.value, ac.currentTime); n.g.gain.setTargetAtTime(0, ac.currentTime, 0.02); n.stop(ac.currentTime + 0.12); } catch {} }
    booked.clear();
  },
  // 그림이 따라갈 시계를 만든다. now(): 소리판의 시각을 화면 시계로 고르게 편 값(초). 소리를 쓸 수 없거나 끊기면 화면 시계로 이어 간다
  ticker() {
    let audio = Boolean(ac && ac.state === "running"), p0 = performance.now() / 1000, a0 = audio ? ac.currentTime : p0, d = 0, last = a0;
    return {
      get audio() { return audio; },
      now() {
        const p = performance.now() / 1000 - p0;
        if (audio && ac.state !== "running") { audio = false; a0 = last - p; d = 0; }
        if (!audio) return (last = a0 + p);
        const e = ac.currentTime - a0 - p;
        d = Math.abs(e - d) > 0.06 ? e : d + (e - d) * 0.08;
        return (last = a0 + p + d);
      },
    };
  },
  // name 소리를 from초(클립 시각)부터 낸다. slow: 클립보다 몇 배 느린 소리인가. frame(t)를 화면마다 부르고, end초에 done()
  async play({ name, slow = 1, from = 0, end, frame, done }) {
    this.stop(); const me = ++run; let s = null; open();
    if (ac) {
      const resume = ac.state !== "running" ? withTimeout(ac.resume(), 500, "resume").catch(() => {}) : Promise.resolve();
      try { [s] = await Promise.all([withTimeout(buffer(name), 4000, "late"), resume]); }
      catch (e) { console.warn("소리 없이 움직입니다", e.message); await resume; }
    }
    if (me !== run) return;
    let useAudio = Boolean(s && ac.state === "running"), clock;
    const startWall = (baseT) => {
      const p0 = performance.now();
      clock = () => (performance.now() - p0) / 1000 / slow + baseT;
      this.gap = clock;
    };
    if (useAudio) {
      src = ac.createBufferSource(); src.buffer = s.b; src.g = ac.createGain(); src.connect(src.g).connect(gain);
      const at = ac.currentTime + 0.05, lag = Math.min(0.25, ac.outputLatency || ac.baseLatency || 0);
      src.start(at, s.skip + from * slow);
      const p0 = performance.now() / 1000, a0 = ac.currentTime; let d = 0;
      clock = () => { const p = performance.now() / 1000 - p0, e = ac.currentTime - a0 - p; d = Math.abs(e - d) > 0.06 ? e : d + (e - d) * 0.08; return (p + d - 0.05 - lag) / slow + from; };
      this.gap = () => (ac.currentTime - at - lag) / slow + from; // 검사용: 소리가 지금 내고 있는 클립 시각
    } else {
      startWall(from);
    }
    let lastT = from;
    const step = () => {
      if (me !== run) return;
      if (useAudio && ac.state !== "running") { useAudio = false; startWall(lastT); }
      const t = clock();
      lastT = Math.max(from, t);
      if (t >= end) { frame(end); this.stop(); done?.(); return; }
      frame(lastT);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  },
};
