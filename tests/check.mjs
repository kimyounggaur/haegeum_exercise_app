// 곡 자료와 계산이 음 표, 소리, 3D 자료와 서로 맞는지 본다. 실행: node tests/check.mjs (저장소의 맨 위 폴더에서)
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { NOTES, byMidi, find } from '../js/notes.js';
import { SONGS, SONG_SETUP } from '../js/songs.js';
import {
  HAND, STROKE, bowAt, bowOf, cellLabel, change, clipOf, countIn, gapSeconds, handLead, hardSpots, notesOf,
  pairKey, playPlan, preview, readSong, secondsPerBeat, songName, soundsOf, spotText, strokeTime,
} from '../js/score.js';

const json = path => JSON.parse(readFileSync(new URL('../' + path, import.meta.url), 'utf8'));
const SOUND = json('data/sound.json'), HANDS = json('data/hands.json'), SUSTAIN = json('data/sustain.json');
const read = id => readSong(SONGS.find(s => s.id === id), SONG_SETUP[id].tonic);
const N = pitch => NOTES.find(n => n.pitch === pitch);
let groups = 0;
const group = (title, run) => { try { run(); groups++; } catch (e) { console.error('맞지 않습니다: ' + title + '\n  ' + e.message); process.exit(1); } };

group('음 표: 24음이 도4부터 시5까지 반음마다 하나씩 있다', () => {
  assert.equal(NOTES.length, 24);
  assert.deepEqual(NOTES.map(n => n.midi).sort((a, b) => a - b), Array.from({ length: 24 }, (_, k) => 60 + k));
  assert.equal(find(4, 1, false).midi, 60);
  assert.equal(byMidi(72).pitch, 'C5');
});

group('음마다 3D 모양과 두 방향의 소리, 되풀이 구간이 있다', () => {
  for (const n of NOTES) {
    assert.ok(HANDS.notes[n.clip], n.pitch + ': 3D 모양이 없습니다');
    for (const bow of ['Pull', 'Push']) {
      const name = clipOf(n, bow);
      assert.ok(SOUND[name], name + ': sound.json에 없습니다');
      assert.ok(existsSync(new URL('../snd/' + name + '.mp3', import.meta.url)), name + '.mp3가 없습니다');
      const loop = SUSTAIN[name];
      assert.ok(Array.isArray(loop) && loop.length === 2, name + ': 되풀이 구간이 없습니다');
      assert.ok(loop[0] >= 0.15 && loop[1] <= 0.85 && loop[1] - loop[0] >= 0.3, name + ': 되풀이 구간이 소리의 고른 부분(0.15~0.85초) 밖이거나 너무 짧습니다');
    }
  }
});

group('곡: id가 겹치지 않고, 곡마다 조와 원곡이 있다', () => {
  assert.equal(new Set(SONGS.map(s => s.id)).size, SONGS.length);
  assert.deepEqual(Object.keys(SONG_SETUP).sort(), SONGS.map(s => s.id).sort());
  for (const s of SONGS) {
    assert.ok(s.origin.trim(), s.title + ': 원곡이 비었습니다');
    assert.ok(s.bpm > 0 && s.beats > 0, s.title + ': 빠르기나 박자가 잘못되었습니다');
  }
});

group('곡: 모든 음이 1번 자리의 운지표에 있는 음이고, 마디마다 박이 맞다', () => {
  for (const s of SONGS) {
    const r = read(s.id);
    for (const x of r.notes) {
      assert.equal(x.note.pos, 'G', `${s.title}: 손자리를 옮겨야 하는 음 ${x.note.pitch}`);
      assert.ok(!x.note.trial, `${s.title}: 시험으로 만든 음 ${x.note.pitch}`);
      assert.ok(!x.note.sharp, `${s.title}: 반음 ${x.note.pitch}`);
    }
    r.bars.forEach((sum, bar) => assert.ok(Math.abs(sum - s.beats) < 1e-9, `${s.title}: ${bar + 1}째 마디의 박이 ${sum}`));
    assert.equal(r.lines.length, s.lines.length);
    assert.ok(hardSpots(r).length <= 3);
  }
});

group('곡: 읽을 수 없는 음과 음 표에 없는 높이는 곡 이름과 그 글을 알려 준다', () => {
  assert.throws(() => readSong({ ...SONGS[0], lines: ['미 레 도♭ 레 | 미 미 미:2'] }, 60), /비행기: 읽을 수 없는 음입니다 \(도♭\)/);
  assert.throws(() => readSong({ ...SONGS[0], lines: ['미:0 레'] }, 60), /읽을 수 없는 음입니다 \(미:0\)/);
  assert.throws(() => readSong({ ...SONGS[0], lines: ['낮은시 도 레 미'] }, 60), /비행기: 해금 음 표에 없는 높이입니다 \(낮은시\)/);
});

group('곡: 크기와 쓰는 음', () => {
  const facts = Object.fromEntries(SONGS.map(s => { const r = read(s.id); return [s.id, [r.notes.length, r.bars.length, r.beats, notesOf(r).map(songName).join(' ')]]; }));
  assert.deepEqual(facts, {
    airplane: [25, 8, 32, '도 레 미 솔'],
    butterfly: [54, 16, 64, '도 레 미 파 솔'],
    twinkle: [42, 12, 48, '도 레 미 파 솔 라'],
    ode: [30, 8, 32, '도 레 미 파 솔'],
    arirang: [57, 16, 48, '도 레 파 솔 라 높은 도'],
  });
});

group('두 운지 견주기와 어려운 곳', () => {
  assert.deepEqual(change(N('F4'), N('G4')), { string: true, steps: -2, depth: 0, shift: false, score: 4 });
  assert.deepEqual(change(N('E4'), N('F4')), { string: false, steps: 0, depth: 1, shift: false, score: 1 });
  assert.deepEqual(change(N('C4'), N('G4')), { string: true, steps: 0, depth: 0, shift: false, score: 2 });
  assert.equal(change(N('C4'), N('A♯4')).shift, true);
  const spots = id => hardSpots(read(id)).map(s => `${songName(s.a)}·${songName(s.b)} ${s.score} (${spotText(s)}) x${s.times}`);
  assert.deepEqual(spots('airplane'), ['미·솔 4 (줄 바꿈, 손가락 2칸) x2']);
  assert.deepEqual(spots('butterfly'), ['솔·미 4 (줄 바꿈, 손가락 2칸) x7', '파·솔 4 (줄 바꿈, 손가락 2칸) x2', '도·미 2 (손가락 2칸) x2']);
  assert.deepEqual(spots('twinkle'), ['솔·파 4 (줄 바꿈, 손가락 2칸) x4', '레·솔 3 (줄 바꿈, 손가락 1칸) x1', '도·솔 2 (줄 바꿈) x3']);
  assert.deepEqual(spots('ode'), ['파·솔 4 (줄 바꿈, 손가락 2칸) x4']);
  assert.deepEqual(spots('arirang'), ['파·솔 4 (줄 바꿈, 손가락 2칸) x17', '파·높은 도 2 (줄 바꿈) x1']);
  assert.equal(pairKey(N('G4'), N('F4')), '65-67');
});

group('활 방향: 당김부터 번갈아, 되풀이할 때는 이어서', () => {
  assert.deepEqual([0, 1, 2, 3].map(bowAt), ['Pull', 'Push', 'Pull', 'Push']);
  const r = read('airplane');
  const whole = playPlan(r, { index: 0 });
  assert.deepEqual([whole.list.length, whole.beats, whole.cycle, whole.first, whole.firstBow], [25, 32, false, 0, 'Pull']);
  whole.list.forEach((x, k) => assert.equal(bowOf(whole, k), bowAt(x.index)));
  const fromFourth = playPlan(r, { index: 3 });
  assert.deepEqual([fromFourth.first, fromFourth.firstBow, fromFourth.beats, fromFourth.list[0].at], [3, 'Push', 29, 0]);
  assert.equal(playPlan(r, { index: 24 }).first, 0, '마지막 음에서 시작하면 처음부터');
  const line = playPlan(r, { index: 9, loopLine: true });               // 둘째 줄: 7~12번 음(6개)
  assert.deepEqual([line.first, line.list.length, line.beats, line.cycle, line.firstBow], [7, 6, 8, true, 'Push']);
  assert.equal(bowOf(line, 0, 1), 'Push', '음이 짝수 개인 줄은 바퀴마다 같은 방향');
  const odd = playPlan(r, { index: 0, loopLine: true });                // 첫 줄: 음 7개
  assert.deepEqual([odd.list.length, bowOf(odd, 0, 0), bowOf(odd, 6, 0), bowOf(odd, 0, 1), bowOf(odd, 0, 2)], [7, 'Pull', 'Pull', 'Push', 'Pull']);
  const [spot] = hardSpots(r);
  const loop = playPlan(r, { index: 3, spot });
  assert.deepEqual(loop.list.map(x => [x.note.pitch, x.at, x.dur]), [['E4', 0, 2], ['G4', 2, 2]]);
  assert.deepEqual([loop.beats, loop.cycle, bowOf(loop, 0, 3), bowOf(loop, 1, 3)], [4, true, 'Pull', 'Push']);
  assert.deepEqual(soundsOf(loop), ['03_Mi_E4_Pull', '05_Sol_G4_Push']);
  assert.equal(soundsOf(odd).length, 6, '음이 홀수 개인 줄을 되풀이하면 두 방향의 소리가 모두 쓰인다(세 음 x 두 방향)');
  for (const s of SONGS) for (const name of soundsOf(playPlan(read(s.id), { index: 0 }))) assert.ok(SUSTAIN[name] && SOUND[name], name);
});

group('다음 음 안내 문장', () => {
  const say = (a, b) => { const p = preview(N(a), b ? N(b) : null); return p.head + ' ' + p.body; };
  assert.equal(say('C4', 'D4'), '다음은 레예요. 장지까지 짚어요.');
  assert.equal(say('D4', 'C4'), '다음은 도예요. 식지만 남겨요.');
  assert.equal(say('E4', 'D4'), '다음은 레예요. 장지까지만 남겨요.');
  assert.equal(say('E4', 'F4'), '다음은 파예요. 무명지를 더 당겨요.');
  assert.equal(say('F4', 'E4'), '다음은 미예요. 무명지를 조금 풀어요.');
  assert.equal(say('D4', 'F4'), '다음은 파예요. 무명지까지 짚고 더 당겨요.');
  assert.equal(say('F4', 'G4'), '다음은 솔이에요. 유현으로 바꾸고 식지만 남겨요.');
  assert.equal(say('G4', 'F4'), '다음은 파예요. 중현으로 바꾸고 무명지까지 짚고 더 당겨요.');
  assert.equal(say('G4', 'E4'), '다음은 미예요. 중현으로 바꾸고 무명지까지 짚어요.');
  assert.equal(say('C4', 'G4'), '다음은 솔이에요. 유현으로 바꿔요. 손 모양은 그대로예요.');
  assert.equal(say('A4', 'C5'), '다음은 높은 도예요. 무명지까지 짚고 더 당겨요.');
  assert.equal(say('E4', 'E4'), '다음도 미예요. 손은 그대로, 활만 바꿔요.');
  assert.equal(say('C4', null), '마지막 음이에요. 끝까지 왔어요.');
  assert.deepEqual(countIn(N('E4'), 'Pull'), { head: '곧 시작해요.', body: '첫 음은 미예요. 당김 활로 시작해요.' });
  assert.deepEqual(countIn(N('G4'), 'Push'), { head: '곧 시작해요.', body: '첫 음은 솔이에요. 미는 활로 시작해요.' });
  assert.deepEqual(cellLabel(N('C5')), { text: '도', high: true });
  assert.deepEqual(cellLabel(N('G4')), { text: '솔', high: false });
});

group('박과 활의 시간', () => {
  assert.equal(secondsPerBeat(100, 0.5), 1.2);
  assert.equal(gapSeconds(1.2), 0.08);
  assert.ok(Math.abs(gapSeconds(0.3) - 0.054) < 1e-9);
  assert.equal(STROKE, 1);
  assert.deepEqual([strokeTime(-1, 2), strokeTime(0, 2), strokeTime(1, 2), strokeTime(2, 2), strokeTime(3, 2)], [0, 0, 0.5, 1, 1]);
  assert.deepEqual([handLead(1.2), handLead(0.3), handLead(0.2)], [HAND, 0.15, 0.1]);
});

console.log(`모두 맞습니다: ${NOTES.length}음, 곡 ${SONGS.length}개, 되풀이 구간 ${Object.keys(SUSTAIN).length}개, 검사 ${groups}묶음`);
