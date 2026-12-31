// 곡 연습의 계산: 곡 읽기, 활 방향, 두 운지 견주기, 어려운 곳, 재생 계획, 다음 음 안내 문장, 박과 활의 시간.
// 화면과 소리를 모르는 순수한 함수만 둔다. 검사(tests/check.mjs)도 이 파일을 쓴다.
import { NOTES, FINGERS, byMidi, deeper, strName } from './notes.js';

const SOLFEGE = ['도', '도♯', '레', '레♯', '미', '파', '파♯', '솔', '솔♯', '라', '라♯', '시'];

// ── 값 ──
export const SPEEDS = [0.5, 0.7, 1];     // 빠르기
export const START = 0.2;                // 시작 여유(초): 준비가 끝난 뒤 첫 박까지
export const AHEAD = 0.25;               // 미리 예약하는 범위(초)
export const TICK = 25;                  // 살피는 간격(ms)
export const GUIDE = 0.45;               // 따라 켜기에서 길잡이 가락의 크기
export const STROKE = 1;                 // 낱음 클립에서 활이 움직이는 길이(초). 클립은 1.3초이고 뒤 0.3초는 멈춰 있다
export const HAND = 0.16;                // 왼손 모양이 바뀌는 데 쓰는 시간(초)
export const SPOT_BEATS = 2;             // 어려운 곳에서 한 음의 박 수

// ── 곡 읽기 ──
// 적힌 계이름 → 으뜸음에서의 반음 수 → 으뜸음 + 반음 수 → 해금 음 표의 음.
// 값: notes[{ note, midi, beat, dur, line, bar, index }], lines[[처음, 끝 다음]], bars[마디마다 박의 합], beats
export function readSong(song, tonic) {
  const notes = [], lines = [], bars = [];
  let beat = 0;
  song.lines.forEach((text, line) => {
    const from = notes.length;
    for (const barText of text.split('|')) {
      let sum = 0;
      for (const token of barText.trim().split(/\s+/)) {
        const [rawName, rawDur] = token.split(':');
        let name = rawName, octave = 0;
        while (name.startsWith('낮은')) { octave -= 12; name = name.slice(2); }
        while (name.startsWith('높은')) { octave += 12; name = name.slice(2); }
        const degree = SOLFEGE.indexOf(name), dur = rawDur === undefined ? 1 : Number(rawDur);
        if (degree < 0 || !(dur > 0)) throw new Error(`${song.title}: 읽을 수 없는 음입니다 (${token})`);
        const midi = tonic + degree + octave, note = byMidi(midi);
        if (!note) throw new Error(`${song.title}: 해금 음 표에 없는 높이입니다 (${token})`);
        notes.push({ note, midi, beat, dur, line, bar: bars.length, index: notes.length });
        beat += dur;
        sum += dur;
      }
      bars.push(sum);
    }
    lines.push([from, notes.length]);
  });
  return { notes, lines, bars, beats: beat };
}

// ── 음의 이름 ──
// 곡 연습에서 부르는 이름: 도4~시4는 계이름만, 도5부터는 '높은'을 붙인다
export const songName = n => (n.oct >= 5 ? '높은 ' : '') + n.sol;
// 계이름 줄의 칸: 글자와, 위에 점을 찍을지(도5부터)
export const cellLabel = n => ({ text: n.sol, high: n.oct >= 5 });

// ── 활 방향 ──
// 한 음에 한 활, 당김(Pull)부터 번갈아. 곡의 처음부터 센 차례로 정한다(첫 음 당김, 둘째 음 밀기 …)
export const BOW_KO = { Pull: '당김 활', Push: '미는 활' };
export const BOW_MARK = { Pull: '당', Push: '밀' };
export const bowAt = index => (index % 2 ? 'Push' : 'Pull');
// 재생 계획의 k째 음을 pass째 바퀴(0부터)에 켜는 방향. 되풀이할 때는 쉬지 않고 이어서 번갈아 켜므로,
// 음의 수가 홀수인 줄은 바퀴마다 방향이 뒤집힌다
export const bowOf = (plan, k, pass = 0) => ((plan.firstBow === 'Push' ? 1 : 0) + pass * plan.list.length + k) % 2 ? 'Push' : 'Pull';
// 그 음을 그 방향으로 켜는 클립과 소리의 이름
export const clipOf = (note, bow) => note.clip + '_' + bow;

// ── 두 운지 견주기 ──
// string: 줄이 바뀌는가, steps: 짚는 손가락이 몇 칸 바뀌는가(+는 손가락을 더 짚는 쪽),
// depth: 같은 손가락에서 당김이 달라지는가(+1 더 당김, -1 풀기), shift: 손자리가 바뀌는가, score: 어려움
export function change(a, b) {
  const string = a.str !== b.str, steps = FINGERS.indexOf(b.finger) - FINGERS.indexOf(a.finger);
  const depth = steps === 0 && Math.abs(b.depth - a.depth) > 1 ? Math.sign(b.depth - a.depth) : 0;
  const shift = a.pos !== b.pos;
  return { string, steps, depth, shift, score: (string ? 2 : 0) + Math.abs(steps) + Math.abs(depth) + (shift ? 4 : 0) };
}

// ── 어려운 곳 ──
// 어려움이 2 이상인 짝을 어려운 순, 자주 나오는 순, 먼저 나오는 순으로 많아야 most개 고른다.
// 방향만 다른 짝(파→솔, 솔→파)은 하나로 친다
export const pairKey = (a, b) => [a.midi, b.midi].sort((x, y) => x - y).join('-');
export function hardSpots(read, most = 3) {
  const found = new Map();
  for (let i = 1; i < read.notes.length; i++) {
    const a = read.notes[i - 1].note, b = read.notes[i].note;
    if (a === b) continue;
    const key = pairKey(a, b), seen = found.get(key);
    if (seen) { seen.times++; continue; }
    const c = change(a, b);
    if (c.score >= 2) found.set(key, { a, b, key, ...c, times: 1, at: i });
  }
  return [...found.values()].sort((x, y) => y.score - x.score || y.times - x.times || x.at - y.at).slice(0, most);
}
// 짝 아래에 적는 글: '줄 바꿈, 손가락 2칸'
export function spotText(s) {
  const parts = [];
  if (s.shift) parts.push('손자리');
  if (s.string) parts.push('줄 바꿈');
  if (s.steps) parts.push('손가락 ' + Math.abs(s.steps) + '칸');
  if (s.depth) parts.push('당김');
  return parts.join(', ');
}

// ── 재생 계획 ──
// 어려운 곳이면 두 음을 2박씩(멈출 때까지), 줄 반복이면 지금 줄(멈출 때까지), 아니면 지금 음부터 끝까지(한 번).
// 값: list[{ note, at(이 재생의 처음부터의 박), dur, index? }], beats(한 바퀴의 박), cycle, first(화면이 가 있을 음), firstBow
export function playPlan(read, { index, loopLine = false, spot = null }) {
  const { notes, lines } = read;
  if (spot) {
    return { list: [spot.a, spot.b].map((note, k) => ({ note, at: k * SPOT_BEATS, dur: SPOT_BEATS })), beats: 2 * SPOT_BEATS, cycle: true, first: index, firstBow: 'Pull' };
  }
  let from = index, to = notes.length;
  if (loopLine) [from, to] = lines[notes[index].line];
  else if (from >= notes.length - 1) from = 0;
  const start = notes[from].beat, last = notes[to - 1];
  return {
    list: notes.slice(from, to).map(n => ({ note: n.note, at: n.beat - start, dur: n.dur, index: n.index })),
    beats: last.beat + last.dur - start, cycle: loopLine, first: from, firstBow: bowAt(from),
  };
}
// 이 재생에 쓰는 소리의 이름들(미리 받아 풀어 둘 것). 되풀이하면 두 방향이 다 나올 수 있다
export function soundsOf(plan) {
  const names = new Set();
  plan.list.forEach((x, k) => {
    names.add(clipOf(x.note, bowOf(plan, k, 0)));
    if (plan.cycle && plan.list.length % 2) names.add(clipOf(x.note, bowOf(plan, k, 1)));
  });
  return [...names];
}

// ── 박과 시간 ──
export const secondsPerBeat = (bpm, speed) => 60 / (bpm * speed);
// 음 끝에서 소리를 줄이는 틈(초): 활을 바꾸는 자리가 들리게. 음 길이의 18%와 0.08초 가운데 작은 쪽
export const gapSeconds = noteSeconds => Math.min(0.08, noteSeconds * 0.18);
// 활: 음이 시작한 뒤 elapsed초일 때 낱음 클립의 어느 시각을 보여 줄지. 한 음 = 한 활이므로 음 길이에 맞춰 늘이거나 줄인다
export const strokeTime = (elapsed, noteSeconds) => STROKE * Math.min(1, Math.max(0, elapsed / noteSeconds));
// 왼손: 다음 음이 나기 얼마 전부터 손 모양을 바꾸기 시작할지(초). 앞 음 길이의 절반을 넘지 않는다
export const handLead = prevSeconds => Math.min(HAND, prevSeconds * 0.5);

// ── 다음 음 안내 문장 ──
const hasBatchim = word => { const c = word.charCodeAt(word.length - 1); return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 !== 0; };
// '예요'와 '이에요'. '♯'은 '샤프'로 읽으므로 받침이 없다
const copula = word => (hasBatchim(word) ? '이에요' : '예요');
// 값: { head: 굵은 첫 줄, body: 둘째 줄 }. next가 없으면 마지막 음이다
export function preview(note, next) {
  if (!next) return { head: '마지막 음이에요.', body: '끝까지 왔어요.' };
  const name = songName(next), head = `${note === next ? '다음도' : '다음은'} ${name}${copula(name)}.`;
  if (note === next) return { head, body: '손은 그대로, 활만 바꿔요.' };
  const c = change(note, next), to = strName(next.str), deep = deeper(next);
  let hand;
  if (c.steps > 0) hand = deep ? `${next.finger}까지 짚고 더 당겨요` : `${next.finger}까지 짚어요`;
  else if (c.steps < 0) hand = (next.finger === '식지' ? '식지만 남겨요' : `${next.finger}까지만 남겨요`).replace(/남겨요$/, deep ? '남기고 더 당겨요' : '남겨요');
  else if (c.depth > 0) hand = `${next.finger}를 더 당겨요`;
  else if (c.depth < 0) hand = `${next.finger}를 조금 풀어요`;
  else hand = '';
  const move = c.shift ? `손을 ${next.pos === 'G' ? '1번 자리' : next.pos === 'A' ? '반음 자리' : '높은음 자리'}로 옮기고 ` : '';
  if (c.string && !hand) return { head, body: `${move}${to}으로 바꿔요. 손 모양은 그대로예요.` };
  if (c.string) return { head, body: `${move}${to}으로 바꾸고 ${hand}.` };
  return { head, body: `${move}${hand || '손 모양은 그대로예요'}.` };
}
// 예비 박을 세는 동안의 글
export function countIn(first, bow) {
  const name = songName(first);
  return { head: '곧 시작해요.', body: `첫 음은 ${name}${copula(name)}. ${BOW_KO[bow]}로 시작해요.` };
}

// 곡이 쓰는 음들(낮은 음부터)
export const notesOf = read => [...new Set(read.notes.map(n => n.note))].sort((a, b) => a.midi - b.midi);
export { NOTES };
