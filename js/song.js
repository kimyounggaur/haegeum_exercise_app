// 곡 연습: 곡 판의 화면과 박자. 계산은 score.js, 곡은 songs.js, 소리는 player.js가 맡는다.
// 소리는 소리판 시계에 맞춰 조금 앞까지 예약하고(살피기), 화면과 3D는 그 시계를 읽어 그릴 때마다 맞춘다(그리기)
import { SONGS, SONG_SETUP } from './songs.js';
import {
  AHEAD, BOW_KO, BOW_MARK, GUIDE, SPEEDS, START, TICK, bowAt, bowOf, cellLabel, clipOf, countIn, gapSeconds, handLead,
  hardSpots, pairKey, playPlan, preview, readSong, secondsPerBeat, songName, soundsOf, spotText, strokeTime,
} from './score.js';
import { strName } from './notes.js';

const STORE = 'haegeum.song.v1';
const STEPS = ['듣기', '한 음씩', '어려운 곳', '따라 켜기'];
const GO = ['듣기', '다음 음', '되풀이', '시작'];
const SLOW_READY = 300;                          // 준비가 이보다 오래 걸리면 '준비 중'으로 바꾼다(ms)
const DONE_CUE = 5000;                           // 끝까지 켰을 때의 알림이 보이는 시간(ms)
const ease = t => t * t * (3 - 2 * t);
const $ = id => document.getElementById(id);
const percent = v => Math.round(v * 100) + '%';

export function createSong({ show, prepare, perform, stop: stopApp, cue, awake, reveal, note3d, stage, player, calm }) {
  // 읽을 수 없는 곡은 빼고 알린다
  const list = SONGS.flatMap(song => {
    try { return [{ ...song, ...SONG_SETUP[song.id], read: readSong(song, SONG_SETUP[song.id].tonic) }]; }
    catch (e) { console.error('곡 연습에서 뺀 곡:', e.message); return []; }
  });
  const S = {
    open: false, playing: false, preparing: false, song: null, spots: [], i: 0, step: 0, spot: 0, k: 0,
    loop: false, count: true, speeds: [0.7, 1, 0.5, 0.5], plan: null, pass: 0, run: 0, line: -1, flipped: false,
  };
  let timer = 0, frame = 0, slowTimer = 0, restored = false;

  // ── 저장: 마지막에 연 곡과 걸음만. 저장이 막힌 곳에서는 조용히 넘어간다 ──
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify({ song: S.song.id, step: S.step })); } catch {} };
  const restore = () => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } };

  // ── 화면 ──
  const notes = () => S.song.read.notes;
  const spotNow = () => (S.step === 2 ? S.spots[S.spot] : null);
  const hint = ({ head, body }) => { $('hint-head').textContent = head; $('hint-body').textContent = body; };
  const press = (el, on) => el.setAttribute('aria-pressed', String(!!on));

  function drawLine() {
    const { read } = S.song, line = notes()[S.i].line, [from, to] = read.lines[line], strip = $('strip'), hard = new Set(S.spots.map(s => s.key));
    S.line = line;
    strip.className = 'strip';
    strip.setAttribute('role', 'list');
    strip.setAttribute('aria-label', '지금 줄의 계이름');
    strip.replaceChildren();
    for (let i = from; i < to; i++) {
      const x = notes()[i], prev = notes()[i - 1], { text, high } = cellLabel(x.note);
      if (i > from && x.bar !== prev.bar) { const bar = document.createElement('i'); bar.className = 'bar'; bar.setAttribute('aria-hidden', 'true'); strip.append(bar); }
      const c = document.createElement('span');
      c.className = 'cell ' + (x.note.str === '유' ? 'yu' : 'jung') + (high ? ' high' : '');
      c.dataset.i = i;
      c.style.flexGrow = x.dur;
      c.setAttribute('role', 'listitem');
      if (prev && prev.note !== x.note && hard.has(pairKey(prev.note, x.note))) c.classList.add('hard');
      c.innerHTML = '<b>' + text + '</b><small></small>';
      strip.append(c);
    }
    $('line-no').textContent = (line + 1) + '/' + read.lines.length + '줄';
    $('line-prev').disabled = line === 0;
    $('line-next').disabled = line === read.lines.length - 1;
    drawBows();
  }
  // 칸의 활 방향. 줄 반복에서 음이 홀수 개인 줄은 바퀴마다 뒤집힌다
  function drawBows() {
    for (const c of $('strip').querySelectorAll('.cell')) {
      const i = +c.dataset.i, x = notes()[i], bow = bowAt(S.flipped ? i + 1 : i);
      c.lastChild.textContent = BOW_MARK[bow];
      c.setAttribute('aria-label', [songName(x.note), strName(x.note.str), BOW_KO[bow], x.dur + '박', c.classList.contains('hard') && '줄이나 손가락이 크게 바뀌는 곳'].filter(Boolean).join(', '));
    }
  }
  function drawSpots() {
    const strip = $('strip');
    S.line = -1;
    strip.className = 'strip spots';
    strip.setAttribute('role', 'group');
    strip.setAttribute('aria-label', '먼저 연습할 곳');
    strip.replaceChildren();
    if (!S.spots.length) { const p = document.createElement('p'); p.textContent = '이 곡은 크게 바뀌는 곳이 없어요.'; strip.append(p); return; }
    S.spots.forEach((s, k) => {
      const b = document.createElement('button'), name = n => '<span class="' + (n.str === '유' ? 'yu' : 'jung') + '">' + songName(n) + '</span>';
      b.type = 'button';
      b.dataset.spot = k;
      press(b, k === S.spot);
      b.innerHTML = '<b>' + name(s.a) + ' · ' + name(s.b) + '</b><small>' + spotText(s) + '</small>';
      strip.append(b);
    });
  }
  // 지금 음을 화면에 적는다(소리와 3D는 건드리지 않는다)
  function present(note, next, bow, i = null) {
    show(note);
    hint(preview(note, next));
    $('bowkey').textContent = BOW_KO[bow];
    if (i == null) return;
    S.i = i;
    if (notes()[i].line !== S.line) drawLine();
    for (const c of $('strip').querySelectorAll('.cell')) {
      const k = +c.dataset.i;
      c.classList.toggle('past', k < i);
      if (k === i) { c.setAttribute('aria-current', 'step'); if (c.parentNode.scrollWidth > c.parentNode.clientWidth) c.parentNode.scrollLeft = c.offsetLeft - c.parentNode.clientWidth / 2; } else c.removeAttribute('aria-current');
    }
  }
  // 멈춰 있을 때의 지금 음. 어려운 곳에서는 짝의 한 음
  function still() {
    const s = spotNow();
    if (s) { const pair = [s.a, s.b]; return { note: pair[S.k], next: pair[1 - S.k], bow: bowAt(S.k), i: null }; }
    return { note: notes()[S.i].note, next: notes()[S.i + 1]?.note, bow: bowAt(S.i), i: S.i };
  }
  function presentStill() { const x = still(); present(x.note, x.next, x.bow, x.i); return x; }
  // 소리 없이 지금 음을 적고 첫 자세까지 옮긴다
  function rest() {
    const x = presentStill();
    if (stage()) prepare(x.note, clipOf(x.note, x.bow), x.bow, true);
  }
  function controls() {
    const step = S.step, on = (id, yes) => { $(id).hidden = !yes; };
    for (const b of $('steps').children) press(b, +b.dataset.step === step);
    on('s-back', step === 1); on('s-again', step === 1); on('s-speed', step !== 1); on('s-loop', step === 0 || step === 3); on('s-count', step === 3);
    $('lines').style.visibility = step === 2 ? 'hidden' : '';
    $('s-speed').textContent = percent(S.speeds[step]);
    $('s-speed').setAttribute('aria-label', '빠르기 ' + percent(S.speeds[step]));
    press($('s-loop'), S.loop); press($('s-count'), S.count);
    const go = $('s-go');
    go.lastChild.textContent = S.preparing ? '준비 중' : S.playing ? '멈춤' : GO[step];
    go.querySelector('.i-go').toggleAttribute('hidden', S.playing || step === 1);
    go.querySelector('.i-stop').toggleAttribute('hidden', !S.playing || S.preparing);
    go.disabled = step === 2 && !S.spots.length;
    go.setAttribute('aria-disabled', String(S.preparing));
  }
  // 곡의 소리를 미리 받아 둔다(푸는 일은 시작하기 전에 한다)
  const load = () => { for (const n of soundsOf(playPlan(S.song.read, { index: 0 }))) player.load(n); };
  function choose(song) {
    S.song = song; S.spots = hardSpots(song.read); S.i = 0; S.spot = 0; S.k = 0; S.line = -1; S.flipped = false;
    $('song-pick').value = song.id;
    $('song-info').textContent = song.keyName + ' · ' + song.beats + '박 · 원곡: ' + song.origin;
    load();
  }
  function redraw() { if (S.step === 2) drawSpots(); else drawLine(); controls(); rest(); }

  // ── 재생 ──
  function stop() {
    if (!S.playing) return;
    finish();
    stopApp();                                   // 예약한 소리와, 첫 자세로 가던 손까지 멈춘다
    if (S.flipped) { S.flipped = false; if (S.step !== 2) drawBows(); }
    if (S.open) presentStill();
  }
  // 두 되풀이를 끝내고 표시를 지운다
  function finish() {
    S.run++; S.playing = S.preparing = false; S.plan = null; S.pass = 0;
    clearInterval(timer); clearTimeout(slowTimer); cancelAnimationFrame(frame);
    $('beat').hidden = true;
    $('shot').classList.remove('yours');
    $('now').setAttribute('aria-live', 'polite');
    awake(false);
    controls();
  }

  // counted: 예비 박을 셀지(따라 켜기에서만)
  async function start(counted = S.step === 3 && S.count) {
    player.open();                               // 누른 그 자리에서 소리판을 연다
    if (S.playing) finish();
    stopApp();
    const step = S.step, spot = spotNow(), song = S.song;
    if (step === 2 && !spot) return;
    const plan = playPlan(song.read, { index: S.i, loopLine: S.loop && (step === 0 || step === 3), spot }), N = plan.list.length;
    const me = ++S.run, live = () => me === S.run;
    S.plan = plan; S.pass = 0; S.playing = true; S.flipped = false; S.k = 0;
    // g: 이 재생의 처음부터 센 차례. 되풀이하면 바퀴를 넘어 이어진다
    const at = g => (g < 0 || (!plan.cycle && g >= N) ? null : { ...plan.list[g % N], g, pass: Math.floor(g / N), bow: bowOf(plan, g % N, Math.floor(g / N)) });
    const write = g => {
      const x = at(g);
      if (x.pass !== S.pass) S.pass = x.pass;
      const flipped = !spot && plan.cycle && N % 2 === 1 && x.pass % 2 === 1;
      if (flipped !== S.flipped) { S.flipped = flipped; drawBows(); }
      if (spot) S.k = g % N;
      present(x.note, at(g + 1)?.note, x.bow, x.index ?? null);
    };
    write(0);
    $('now').setAttribute('aria-live', 'off');   // 음마다 읽어 주지 않는다
    controls();
    awake(true);
    reveal();
    const first = at(0);
    if (counted) hint(countIn(first.note, first.bow));
    if (step === 3) $('shot').classList.add('yours');

    // 소리를 풀고 첫 자세를 잡은 뒤에 박의 기준 시각을 정한다
    slowTimer = setTimeout(() => { if (live()) { S.preparing = true; controls(); } }, SLOW_READY);
    const [sound, posed] = await Promise.all([
      player.ready(soundsOf(plan)),
      stage() ? prepare(first.note, clipOf(first.note, first.bow), first.bow, true) : true,
    ]);
    if (!live()) return;
    clearTimeout(slowTimer);
    if (!posed && stage()) { stop(); return; }
    if (S.preparing) { S.preparing = false; controls(); }

    const spb = secondsPerBeat(song.bpm, S.speeds[step]), counts = counted ? song.beats : 0, level = step === 3 ? GUIDE : 1;
    const clock = player.ticker(), T0 = clock.now() + START + counts * spb;
    const when = g => T0 + (Math.floor(g / N) * plan.beats + plan.list[g % N].at) * spb, long = g => plan.list[g % N].dur * spb;
    const lead = g => (calm ? 0 : handLead(long(g)));

    // (가) 살피기: 곧 날 소리를 예약한다
    let clicked = 0, booked = 0;
    const watch = () => {
      if (!sound || !clock.audio) return;
      const t = player.time;
      if (t == null) return;
      while (clicked < counts && T0 - (counts - clicked) * spb < t + AHEAD) { const c = T0 - (counts - clicked) * spb; if (c > t - 0.05) player.click(Math.max(c, t), clicked === 0); clicked++; }
      for (let x; (x = at(booked)) && when(booked) < t + AHEAD; booked++) {
        const from = Math.max(when(booked), t), end = when(booked) + long(booked);
        if (end - from > 0.03) player.note({ name: clipOf(x.note, x.bow), at: from, end, fade: gapSeconds(long(booked)), level });
      }
    };
    watch();
    timer = setInterval(watch, TICK);

    // (나) 그리기: 지금 귀에 들리는 때에 화면과 두 손을 맞춘다
    let written = -1, playing = -1, beat = 0;
    const draw = () => {
      if (!live()) return;
      const t = clock.now() - player.lag;
      if (counts) {
        const b = t < T0 ? Math.max(0, Math.floor((t - T0) / spb + 1e-6) + counts + 1) : 0;
        if (b !== beat) { beat = b; $('beat').textContent = b || ''; $('beat').hidden = !b; }
      }
      if (written < 0 && t >= T0) { written = 0; write(0); }
      while (at(playing + 1) && t >= when(playing + 1)) playing++;
      let to = written;
      while (to >= 0 && at(to + 1) && t >= when(to + 1) - lead(to)) to++;
      if (to !== written) { written = to; write(to); }
      const x = at(playing), n = playing >= 0 && at(playing + 1), st = stage();
      if (x && st) {
        const clip = clipOf(x.note, x.bow), pose = strokeTime(t - when(playing), long(playing)), l = lead(playing), from = n ? when(playing + 1) - l : Infinity;
        if (n && l > 0 && t >= from) st.mix(clip, pose, clipOf(n.note, n.bow), 0, ease(Math.min(1, (t - from) / l)), note3d(n.note.clip));
        else st.at(clip, pose, note3d(x.note.clip));
      }
      if (!plan.cycle && t >= T0 + plan.beats * spb) {
        const speed = S.speeds[step], faster = SPEEDS[SPEEDS.indexOf(speed) + 1];
        finish();
        if (step === 3) cue(faster ? '끝까지 켰어요. 다음에는 ' + percent(faster) + '로 해 봐요.' : '제 빠르기로 끝까지 켰어요.', DONE_CUE);
        return;
      }
      frame = requestAnimationFrame(draw);
    };
    S.clock = { T0, spb, clock, when, long };        // 검사용
    S.started = () => written >= 0;
    frame = requestAnimationFrame(draw);
  }
  // 재생 중에 빠르기나 줄 반복을 바꾸면 지금 음부터 다시 시작한다. 이미 시작했으면 예비 박을 다시 세지 않는다
  const again = () => { if (!S.playing) return; const begun = S.started?.(); start(S.step === 3 && S.count && !begun); };

  // ── 조작 ──
  function move(d) {
    stop();
    if (S.step === 2) { if (!S.spots.length) return; S.k = 1 - S.k; } else S.i = (S.i + d + notes().length) % notes().length;
    const x = presentStill();
    perform(x.note, x.bow);
  }
  function go() {
    if (S.preparing) return;
    if (S.playing) stop();
    else if (S.step === 1) move(1);
    else start();
  }
  function jumpLine(d) {
    stop();
    const { lines } = S.song.read, to = notes()[S.i].line + d;
    if (!lines[to]) return;
    S.i = lines[to][0];
    rest();
  }
  for (const s of list) $('song-pick').append(new Option(s.title, s.id));
  $('song-pick').addEventListener('change', e => { stop(); choose(list.find(s => s.id === e.target.value)); save(); redraw(); });
  $('line-prev').addEventListener('click', () => jumpLine(-1));
  $('line-next').addEventListener('click', () => jumpLine(1));
  $('steps').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    stop();
    S.step = +b.dataset.step; S.k = 0;
    save();
    redraw();
  });
  $('strip').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    stop();
    S.spot = +b.dataset.spot; S.k = 0;
    for (const x of $('strip').querySelectorAll('button')) press(x, x === b);
    rest();
  });
  $('s-go').addEventListener('click', go);
  $('s-back').addEventListener('click', () => move(-1));
  $('s-again').addEventListener('click', () => { stop(); const x = presentStill(); perform(x.note, x.bow); });
  $('s-speed').addEventListener('click', () => { S.speeds[S.step] = SPEEDS[(SPEEDS.indexOf(S.speeds[S.step]) + 1) % SPEEDS.length]; controls(); again(); });
  $('s-loop').addEventListener('click', () => { S.loop = !S.loop; controls(); again(); });
  $('s-count').addEventListener('click', () => { S.count = !S.count; controls(); });

  return {
    open() {
      if (!list.length) return;
      S.open = true;
      $('hint').hidden = $('bowkey').hidden = false;
      if (!restored) {
        restored = true;
        const was = restore();
        S.step = STEPS[was.step] ? was.step : 0;
        choose(list.find(s => s.id === was.song) || list[0]);
      } else load();
      redraw();
    },
    close() {
      stop();
      S.open = false;
      $('hint').hidden = $('bowkey').hidden = $('beat').hidden = true;
      $('shot').classList.remove('yours');
      clearTimeout(slowTimer);
    },
    stop,
    key(e) {
      const el = e.target, tag = el.tagName || '';
      if (!list.length || /^(INPUT|TEXTAREA|SELECT)$/.test(tag)) return false;
      const act = f => { e.preventDefault(); if (!e.repeat) f(); return true; };
      if (e.code === 'ArrowRight') return act(() => move(1));
      if (e.code === 'ArrowLeft') return act(() => move(-1));
      if (e.code === 'Escape' && S.playing) return act(stop);
      if (e.code !== 'Space') return false;
      // 단추에 키보드 초점이 있으면 그 단추가 눌린다(음계 연습과 같은 규칙)
      if ((tag === 'BUTTON' || tag === 'A') && el.matches(':focus-visible') && el.getAttribute('aria-selected') !== 'true') return false;
      return act(() => { if (!$('s-go').disabled) go(); });
    },
    get playing() { return S.playing; },
    state: S,                                    // 검사용
  };
}
