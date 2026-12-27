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
    return { b, skip };
  })().catch((e) => { ready.delete(n); throw e; }));
  return ready.get(n);
}
export const player = {
  info, load: (n) => (ready.has(n) ? Promise.resolve() : get(n).catch(() => {})), open,
  sound(on) { loud = on; if (gain) gain.gain.setTargetAtTime(on ? 1 : 0, ac.currentTime, 0.015); },
  stop() { run++; if (src) { try { src.onended = null; gain && src.g.gain.setTargetAtTime(0, ac.currentTime, 0.02); src.stop(ac.currentTime + 0.12); } catch {} src = null; } },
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
