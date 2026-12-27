// 화면 조작: 계이름을 고르면 손 모양을 바꾸고(3D, 열 수 없으면 그림) 한 활로 켠다. 3D는 stage.js, 소리는 player.js
// '음계 연습'은 도레미파솔라시도를 시범으로 보여 주거나, 한 음씩 들려주고 따라 켤 시간을 둔다
import { player } from './player.js';
// 음계 연주 클립에 적힌 음의 시각과 활 방향. 단추가 눌리기 전에 받아 둔다
let SCORE = null;
try {
  const res = await fetch('./data/scale.json');
  if (!res.ok) throw new Error('scale.json ' + res.status);
  SCORE = await res.json();
} catch (e) {
  console.warn('음계 연습 자료(scale.json)를 불러오지 못했습니다', e.message || e);
}

// 손자리: 이름과 설명. 값은 모두 어림값이다(줄 길이 343mm에서 음높이로 계산)
const POS = {
  G: { name: '1번 자리', where: '산성에서 식지까지 약 151mm' },
  A: { name: '반음 자리', where: '1번 자리보다 약 11mm 아래' },
  C: { name: '높은음 자리', where: '1번 자리보다 약 48mm 아래' },
};
// 1번 자리를 0으로 본 손자리의 높이(mm, 아래가 -)
const HEIGHT = { G: 0, A: -10.8, C: -48.3 };
// 음역(4, 5), 숫자, 반음, 계이름, 음이름, 줄, 손가락, 당김(mm), 손자리, 그림, 클립, 근거
// 클립 이름이 Trial_로 시작하는 음은 운지표에 없어서 시험으로 만든 음이다(해금 선생님의 확인 전)
const ROWS = [
  [4, 1, 0, '도', 'C4', '중', '식지', 2.0, 'G', 'g_i0', '01_Do_C4', '1번 안현법 黃'],
  [4, 2, 0, '레', 'D4', '중', '장지', 6.6, 'G', 'g_m2', '02_Re_D4', '1번 안현법 太'],
  [4, 3, 0, '미', 'E4', '중', '무명지', 8.7, 'G', 'g_r4', '03_Mi_E4', '1번 안현법 姑'],
  [4, 4, 0, '파', 'F4', '중', '무명지', 12.5, 'G', 'g_r5', '04_Fa_F4', '1번 안현법 仲'],
  [4, 5, 0, '솔', 'G4', '유', '식지', 2.0, 'G', 'g_i0', '05_Sol_G4', '1번 안현법 林'],
  [4, 6, 0, '라', 'A4', '유', '장지', 6.6, 'G', 'g_m2', '06_La_A4', '1번 안현법 南'],
  [4, 7, 0, '시', 'B4', '유', '무명지', 8.7, 'G', 'g_r4', '08_Si_B4', '1번 안현법 (應)'],
  [5, 1, 0, '도', 'C5', '유', '무명지', 12.5, 'G', 'g_r5', '09_Do_C5', '1번 안현법 潢'],
  [5, 2, 0, '레', 'D5', '유', '소지', 9.4, 'G', 'g_p7', '10_Re_D5', '1번 안현법 汰'],
  [5, 3, 0, '미', 'E5', '유', '소지', 15.7, 'G', 'g_p9', 'Trial_Mi_E5', '운지표에 없음'],
  [5, 4, 0, '파', 'F5', '유', '소지', 18.1, 'G', 'g_p10', '11_Fa_F5', '1번 안현법 ○㳞'],
  [5, 5, 0, '솔', 'G5', '유', '소지', 22.1, 'G', 'g_p12', '12_Sol_G5', '1번 안현법 ○淋'],
  [5, 6, 0, '라', 'A5', '유', '소지', 11.5, 'C', 'h_p9', 'Trial_La_A5', '운지표에 없음'],
  [5, 7, 0, '시', 'B5', '유', '소지', 16.3, 'C', 'h_p11', 'Trial_Si_B5', '운지표에 없음'],
  [4, 1, 1, '도♯', 'C♯4', '중', '식지', 2.0, 'A', 'a_i0', 'Set6_01_ReFlat_Db4', '6번 안현법 㒇'],
  [4, 2, 1, '레♯', 'D♯4', '중', '장지', 6.0, 'A', 'a_m2', 'Set6_02_MiFlat_Eb4', '6번 안현법 黃'],
  [4, 4, 1, '파♯', 'F♯4', '중', '무명지', 11.7, 'A', 'a_r5', 'Set6_04_SolFlat_Gb4', '6번 안현법 (夾)'],
  [4, 5, 1, '솔♯', 'G♯4', '유', '식지', 2.0, 'A', 'a_i0', 'Set6_05_LaFlat_Ab4', '6번 안현법 仲'],
  [4, 6, 1, '라♯', 'A♯4', '유', '장지', 6.0, 'A', 'a_m2', 'Set6_06_SiFlat_Bb4', '6번 안현법 林'],
  [5, 1, 1, '도♯', 'C♯5', '유', '무명지', 11.7, 'A', 'a_r5', 'Set6_08_ReFlat_Db5', '6번 안현법 (無)'],
  [5, 2, 1, '레♯', 'D♯5', '유', '소지', 8.3, 'A', 'a_p7', 'Set6_09_MiFlat_Eb5', '6번 안현법 潢'],
  [5, 4, 1, '파♯', 'F♯5', '유', '소지', 17.4, 'A', 'a_p10', 'Set6_11_SolFlat_Gb5', '6번 안현법 (浹)'],
  [5, 5, 1, '솔♯', 'G♯5', '유', '소지', 21.4, 'A', 'a_p12', 'Trial_LaFlat_Ab5', '운지표에 없음'],
  [5, 6, 1, '라♯', 'A♯5', '유', '소지', 14.1, 'C', 'h_p10', 'Trial_SiFlat_Bb5', '운지표에 없음'],
];
const NOTES = ROWS.map(([oct, deg, sharp, sol, pitch, str, finger, depth, pos, img, clip, src]) =>
  ({ oct, deg, sharp, sol, pitch, str, finger, depth, pos, img, clip, src, trial: clip.startsWith('Trial_') }));
const find = (oct, deg, sharp) => NOTES.find(n => n.oct === oct && n.deg === deg && n.sharp === +sharp);
const SAME = { 3: ['미♯', '파'], 7: ['시♯', '한 옥타브 위의 도'] };          // ♯을 붙이면 다른 계이름과 같아지는 음
const FLAT = { 'C♯': 'D♭', 'D♯': 'E♭', 'F♯': 'G♭', 'G♯': 'A♭', 'A♯': 'B♭' };
const flatName = pitch => pitch.replace(/^[A-G]♯/, m => FLAT[m]);
const strName = s => (s === '유' ? '유현' : '중현');
const mm = d => '약 ' + Math.round(d) + 'mm';
const bankName = n => (n.oct === 4 ? '낮은 ' : '높은 ') + n.sol;

const st = { oct: 4, sharp: false, deg: 1, muted: false, cur: null };
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const $ = id => document.getElementById(id);
const ms = t => (calm ? 0 : t);
const press = (el, on) => el.setAttribute('aria-pressed', String(!!on));

// 숫자 단추 일곱 개
const keys = $('keys');
for (let d = 1; d <= 7; d++) {
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.deg = d;
  b.innerHTML = '<span class="d">' + d + '</span><span class="s"></span><span class="p"></span>';
  b.addEventListener('click', () => pick(d));
  keys.append(b);
}

function renderKeys() {
  document.querySelectorAll('.seg [data-oct]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.oct === st.oct)));
  $('sharp').setAttribute('aria-pressed', String(st.sharp));
  keys.querySelectorAll('button').forEach(b => {
    const deg = +b.dataset.deg, n = find(st.oct, deg, st.sharp);
    b.classList.toggle('trial', !!n && n.trial);
    b.classList.toggle('same', !n);
    b.setAttribute('aria-pressed', String(!!n && st.cur === n));
    b.querySelector('.s').textContent = n ? n.sol : '= ' + (deg === 3 ? '파' : '도');
    b.querySelector('.p').textContent = n ? n.pitch : '';
    b.setAttribute('aria-label', n ? deg + '번, ' + bankName(n) + ', ' + n.pitch + (n.trial ? ', 시험으로 만든 음' : '') : deg + '번, ' + SAME[deg][0] + '은 ' + SAME[deg][1] + '와 같은 음');
  });
}

function show(n) {
  st.cur = n;
  $('sol').textContent = n.sol;
  $('pitch').textContent = n.sharp ? n.pitch + ' = ' + flatName(n.pitch) : n.pitch;
  const s = $('vstr');
  s.textContent = strName(n.str);
  s.className = n.str === '유' ? 'yu' : 'jung';
  $('vfin').textContent = n.finger;
  $('vdep').textContent = mm(n.depth);
  $('vmeter').style.width = Math.round(n.depth / 22.1 * 100) + '%';
  const p = POS[n.pos];
  document.querySelectorAll('.map g').forEach(g => g.classList.toggle('on', g.dataset.pos === n.pos));
  const img = $('handimg');
  img.src = 'img/' + n.img + '.webp';
  img.alt = '왼손 ' + n.finger + '로 두 줄을 짚은 모습(' + p.name + '). 손바닥 쪽에서 본 그림';
  $('trialkey').hidden = !n.trial;
  let t;
  if (n.trial) t = '운지표에 없는 음이라 시험으로 만든 손 모양입니다. 해금 선생님의 확인 전입니다. ' + p.name + '(' + p.where + ')';
  else {
    t = '운지표: ' + n.src + ' · ' + p.name + '(' + p.where + ')';
    if (n.pitch === 'A♯4') t += '. 1번 안현법의 無는 1번 자리에서 장지를 약 11mm 당겨 같은 음을 냅니다.';
  }
  $('srcline').textContent = t;
  renderKeys();
}

// ── 3D와 소리 ──
// 손을 옮길 때 거치는 자세: 자리마다 식지를 얕게 댄 모양(당김 약 2mm). 1번·반음 자리는 줄마다 하나, 높은음 자리는 하나(그 자리의 음은 모두 유현)
const LIGHT = { G: { 중: '01_Do_C4', 유: '05_Sol_G4' }, A: { 중: 'Set6_01_ReFlat_Db4', 유: 'Set6_05_LaFlat_Ab4' }, C: { 중: 'Trial_High_Index', 유: 'Trial_High_Index' } };
// '손끝' 보기는 높은음 자리의 손을 조금 따라 내려간다(m). 1번 자리 고리가 계속 보이는 만큼만
const follow = pos => (pos === 'C' ? -0.0145 : 0);
let stage = null, job = 0, hand = null, sliding = false, view = 'tips', cueTimer = 0, waitTimer = 0;   // hand: 3D의 왼손이 지금 있는 자리. sliding: 자리를 옮기다 끊긴 상태
let settle = null;                                // 켜고 있는 활이 끝났는지(true) 끊겼는지(false)를 기다리는 쪽에 알린다
const N3 = {};
const note3d = clip => (N3[clip] ||= { shape: stage.D.notes[clip][0], line: stage.D.notes[clip][1] });
function cue(text) {
  const c = $('cue');
  c.textContent = text; c.hidden = false;
  clearTimeout(cueTimer);
  cueTimer = setTimeout(() => { c.hidden = true; }, 1600);
}
function stop() { job++; sliding = false; stage?.stop(); player.stop(); settle?.(false); }
// 소리와 그림을 함께 켠다. 값: 끝까지 켰으면 true, 다른 조작에 끊겼으면 false
const stroke = opt => new Promise(res => {
  settle?.(false);
  settle = ok => { settle = null; res(ok); };
  const mine = settle;
  player.play({ ...opt, done: () => { if (settle === mine) mine(true); } }).catch(() => { if (settle === mine) mine(false); });
});
// 손자리가 다르면 힘을 빼고 그 자리로 옮긴다(식지를 얕게 댄 자세까지). 값: 끊기지 않았으면 true
async function arrive(n, bow, me, s) {
  if (!hand || hand === n.pos) { hand = n.pos; stage.follow(follow(n.pos), ms(220)); return true; }
  const down = HEIGHT[n.pos] < HEIGHT[hand], slide = ms(300 + 5 * Math.abs(HEIGHT[n.pos] - HEIGHT[hand]));   // 먼 자리는 조금 더 천천히
  cue((down ? '▼' : '▲') + ' 손을 ' + POS[n.pos].name + '로 ' + (down ? '내립니다' : '올립니다'));
  const mid = sliding;                            // 옮기던 중에 다시 고르면 힘 빼는 단계를 건너뛴다(되돌아갔다 오지 않게)
  sliding = true;
  if (!mid) { const ok = await stage.glide(LIGHT[hand][n.str] + '_' + bow, 0, s, ms(150)); if (!ok || me !== job) return false; }
  hand = n.pos;
  stage.follow(follow(n.pos), slide);
  const ok = await stage.glide(LIGHT[n.pos][n.str] + '_' + bow, 0, s, slide);
  return ok && me === job;
}

// 소리 없이 클립의 첫 자세까지 간다: 손자리가 다르면 힘을 빼고 → 옮기고 → 그 음의 손 모양으로 당긴다.
// forced: 활 방향을 정해 준 경우. 활을 반대쪽 끝에서 가져와야 하면 조금 천천히 간다. 값: 끊기지 않았으면 true
async function prepare(n, clip, bow, forced) {
  const me = ++job;
  player.stop();
  settle?.(false);
  const s = note3d(n.clip), moved = hand && hand !== n.pos;
  const far = forced && Math.abs(stage.bowAt() - (bow === 'Pull' ? -0.1 : 0.1)) > 0.05;
  if (!(await arrive(n, bow, me, s))) return false;
  const ok = await stage.glide(clip, 0, s, ms(moved ? 150 : far ? 480 : 220));
  if (!ok || me !== job) return false;
  sliding = false;
  return true;
}
// 음 하나를 한 활 켠다. 활은 지금 있는 자리에서 이어지는 쪽으로 켜고, want('Pull', 'Push')를 주면 그 방향으로 켠다.
// skipPrepare: 카운트다운 동안 이미 첫 자세를 잡아 둔 경우. 값: 끝까지 켰으면 true
async function perform(n, want, skipPrepare = false) {
  player.open();                                  // 누른 순간에 소리를 켤 수 있게 연다
  if (!n || !n.clip) { stop(); return false; }
  if (!stage) { job++; player.stop(); return stroke({ name: n.clip + '_Pull', end: 1.3, frame() {} }); }
  const bow = want || (stage.bowAt() > 0 ? 'Push' : 'Pull'), clip = n.clip + '_' + bow, s = note3d(n.clip);
  if (!skipPrepare && !(await prepare(n, clip, bow, !!want))) return false;
  return stroke({ name: clip, end: stage.clip(clip).duration, frame: t => stage.at(clip, t, s) });
}

async function preload(names, limit = 3) {
  let i = 0;
  const worker = async () => { while (i < names.length) await player.load(names[i++]); };
  await Promise.all(Array.from({ length: Math.min(limit, names.length) }, worker));
}

async function open3d() {
  try {
    // WebGL2가 없는 기기에서는 모형을 받지 않는다
    if (!document.createElement('canvas').getContext('webgl2')) throw new Error('WebGL2를 쓸 수 없습니다');
    const { createStage } = await import('./stage.js');
    const res = await fetch('./data/hands.json');
    if (!res.ok) throw new Error('hands.json ' + res.status);
    const handsData = await res.json();
    const total = handsData.glb;
    let s = null;
    s = await createStage($('c'), $('tags'), {
      hands: handsData,
      onBytes: got => { $('wait').textContent = '3D 손을 불러오는 중 ' + Math.min(99, Math.round(got / total * 100)) + '%'; },
      onContextLost: () => {
        halt();
        stop();
        stage = null;
        $('shot').classList.remove('on');
        $('views').hidden = true;
        $('ringkey').hidden = true;
        const w = $('wait');
        w.setAttribute('role', 'status');
        w.textContent = '3D 화면 연결이 끊겨 그림으로 보여 드립니다';
        w.hidden = false;
        clearTimeout(waitTimer);
        waitTimer = setTimeout(() => { w.hidden = true; }, 4000);
      },
      onContextRestored: () => {
        clearTimeout(waitTimer);
        stage = window.stage = s;
        const n = st.cur && st.cur.clip ? st.cur : find(4, 1, false);
        stage.at(n.clip + '_Pull', 0, note3d(n.clip));
        hand = n.pos;
        stage.follow(follow(n.pos), 0);
        $('wait').removeAttribute('role');
        $('wait').hidden = true;
        $('shot').classList.add('on');
        $('views').hidden = false;
        $('ringkey').hidden = false;
      },
    });
    stage = window.stage = s;
    stage.at('01_Do_C4_Pull', 0, note3d('01_Do_C4'));
    stage.mark();                                  // 1번 자리의 식지 높이에 고리를 둔다
    const n = st.cur && st.cur.clip ? st.cur : find(4, 1, false);
    stage.at(n.clip + '_Pull', 0, note3d(n.clip));
    hand = n.pos;
    stage.follow(follow(n.pos), 0);
    stage.view(view, 0);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      $('shot').classList.add('on');
      $('views').hidden = false;
      $('ringkey').hidden = false;
      window.ready = true;
      const priority = NOTES.filter(x => x.oct === st.oct && !x.sharp);
      const rest = NOTES.filter(x => !(x.oct === st.oct && !x.sharp));
      const queue = [...priority, ...rest].filter(x => x.clip).flatMap(x => [x.clip + '_Pull', x.clip + '_Push']);
      preload(queue, 3);
    }));
  } catch (e) {
    console.warn(e);
    const w = $('wait');
    w.setAttribute('role', 'status');
    w.textContent = '3D를 열지 못해 그림으로 보여 드립니다';
    clearTimeout(waitTimer);
    waitTimer = setTimeout(() => { w.hidden = true; }, 4000);     // 그림의 소지를 가리지 않게 잠시 뒤 치운다
    $('c')?.remove();
    $('tags')?.remove();
    window.err = String(e.stack || e);
  }
}

// 숫자를 골랐을 때. 값: 고른 음, 없으면 안내 문장
function pick(deg) {
  halt();
  const n = find(st.oct, deg, st.sharp);
  if (!n) {
    const msg = deg === 3 ? '미♯은 파와 같은 음입니다. 반음을 끄고 숫자 4를 눌러 주세요.'
      : st.oct === 4 ? '시♯은 높은 도와 같은 음입니다. ‘높은’을 고르고 반음을 끈 뒤 숫자 1을 눌러 주세요.'
      : '높은 시♯은 도6과 같은 음이고, 이 앱의 범위(도4~시5) 밖입니다.';
    $('srcline').textContent = msg;
    renderKeys();
    stop();
    return msg;
  }
  st.deg = deg;
  show(n);
  if (P.tab === 'scale') point(SCALE.indexOf(n));
  perform(n);
  return n;
}

// ── 음계 연습: 도레미파솔라시도 ──
// 시범은 3D 2단계에서 만든 음계 연주 클립(Scale_Up, Scale_Down. 1초에 한 음, 당김 활부터 번갈아)을 소리에 맞춰 보여 준다.
// 따라 켜기는 한 음을 한 활로 들려준 뒤 따라 켤 시간을 둔다. 첫 음은 시범과 같이 당김 활로 켠다
const byPitch = p => NOTES.find(n => n.pitch === p && !n.sharp);
const SCALE = SCORE ? SCORE.Up.map(x => byPitch(x.pitch)) : [];  // 도4 … 도5. 앞의 넷은 중현, 뒤의 넷은 유현
const COLS = ['식지', '장지', '무명지', '무명지 더 당김'];        // 표의 가로: 손 모양. 두 줄에서 같은 순서로 쓴다
const TURN = [3000, 5000];                                       // 따라 켤 시간(ms): 보통, 천천히
const IDLE = '칸을 누르면 그 음만 한 번 켭니다.';
const P = { tab: 'pick', order: 'up', slow: false, loop: false, run: 0, mode: '', at: -1, lock: null };

const grid = $('scale');
if (SCALE.length) {
  grid.innerHTML = '<span></span>' + COLS.map(c => '<span class="h">' + c.replace(' ', '<br>') + '</span>').join('')
    + [0, 1].map(r => {
      const str = SCALE[r * 4].str;
      return '<span class="r ' + (str === '유' ? 'yu' : 'jung') + '">' + strName(str) + '</span>'
        + SCALE.slice(r * 4, r * 4 + 4).map((n, k) => '<button type="button" data-i="' + (r * 4 + k) + '" aria-label="' + bankName(n) + ', ' + n.pitch + ', ' + strName(n.str) + ' ' + COLS[k] + '"><b>' + n.sol + '</b><small>' + n.pitch + '</small></button>').join('');
    }).join('');
} else {
  grid.style.gridTemplateColumns = 'minmax(0,1fr)';
  grid.textContent = '음계 연습 자료를 불러오지 못했습니다. 새로고침해 주세요.';
  for (const id of ['echo', 'flow', 'slow', 'loop']) $(id).disabled = true;
  document.querySelectorAll('#order button').forEach(b => { b.disabled = true; });
}
const cells = [...grid.querySelectorAll('button')];

// 지금 음의 칸을 가리킨다. yours: 따라 켤 차례인가
function point(i, yours) {
  P.at = i;
  cells.forEach((b, k) => {
    if (k === i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    b.classList.toggle('yours', !!yours && k === i);
  });
}
// 차례를 알린다: idle, ready(준비), listen(듣기), turn(따라 켜기), flow(시범), rest, done
function phase(name, text) {
  $('turn').dataset.phase = name;
  $('now').classList.toggle('yours', name === 'turn');
  $('shot').classList.toggle('yours', name === 'turn');
  if (name !== 'turn') $('phbar').style.width = '0';
  if (name !== 'flow') $('flbar').style.width = '0';
  if (text != null) $('tmsg').textContent = text;
}
// 연습하는 음을 화면에 적는다. 숫자 단추도 그 음을 가리키게 한다
function present(n) {
  st.oct = n.oct; st.sharp = false; st.deg = n.deg;
  show(n);
  point(SCALE.indexOf(n));
}
// 연습하는 동안 휴대폰 화면이 꺼지지 않게 요청한다. 되지 않는 곳에서는 그냥 둔다
async function awake(on) {
  try {
    if (!on) { const l = P.lock; P.lock = null; await l?.release(); return; }
    if (P.lock || !navigator.wakeLock) return;
    const policy = document.permissionsPolicy || document.featurePolicy;
    if (policy && !policy.allowsFeature('screen-wake-lock')) return;       // 허용되지 않는 틀 안(아티팩트 뷰어)에서는 요청하지 않는다
    const l = await navigator.wakeLock.request('screen');
    if (P.mode && !P.lock) {
      P.lock = l;
      l.addEventListener('release', () => { if (P.lock === l) P.lock = null; }, { once: true });
    } else {
      await l.release();
    }
  } catch {}
}
// 3D가 화면 위로 가려져 있으면 보이게 올린다. 넓은 화면에서는 시험 화면이 제 칸 안에서 굴러가므로 그 칸을, 아니면 쪽 전체를 옮긴다
function reveal() {
  const top = $('app').getBoundingClientRect().top;
  if (top >= -8) return;
  const box = $('app').closest('.try'), behavior = calm ? 'auto' : 'smooth';
  if (box && box.scrollTop > 0) box.scrollTo({ top: 0, behavior }); else scrollBy({ top, behavior });
}
function running(mode) {
  const had = document.activeElement;
  P.mode = mode;
  $('echo').hidden = $('flow').hidden = !!mode;
  $('halt').hidden = !mode;
  $('turn').dataset.mode = mode === 'flow' ? 'flow' : 'echo';
  $('ph1t').textContent = mode === 'flow' ? '시범' : '① 듣기';
  $('now').setAttribute('aria-live', mode === 'flow' ? 'off' : 'polite');   // 시범에서는 1초마다 음이 바뀌므로 읽어 주지 않는다
  if (mode) reveal();
  if (mode && (had === $('echo') || had === $('flow'))) $('halt').focus({ preventScroll: true });
  else if (!mode && had === $('halt')) $('echo').focus({ preventScroll: true });
  awake(!!mode);
}
// 연습을 멈춘다(돌고 있을 때만)
function halt() {
  if (!P.mode) return;
  P.run++;
  stop();
  running('');
  phase('idle', IDLE);
  point(P.at);
}
function finish(text) { P.run++; running(''); phase('done', text); point(P.at); }
const wait = (t, me) => new Promise(res => setTimeout(() => res(me === P.run), t));
// 따라 켤 차례의 지난 시간을 '② 따라 켜기'에 채운다
function fill(t, me) {
  const el = $('phbar'), t0 = performance.now();
  const step = now => {
    if (me !== P.run || $('turn').dataset.phase !== 'turn') return;
    const w = Math.min(1, (now - t0) / t);
    el.style.width = (calm ? Math.floor(w * 4) / 4 : w) * 100 + '%';
    if (w < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
// 시작하기 전에 셋을 센다(1초에 하나). 활을 고쳐 잡을 시간이다. 그동안 첫 음의 손 모양을 미리 잡아 보여 준다
async function ready(me, first, clip) {
  present(first);
  let prepped = false;
  const prep = stage ? prepare(first, clip, 'Pull', true).then(ok => { prepped = ok; return ok; }) : null;
  for (let c = 3; c > 0; c--) {
    phase('ready', '준비하세요. ' + c);
    if (!(await wait(1000, me))) return null;
  }
  if (prep && !(await prep)) return null;
  if (me !== P.run) return null;
  return prepped ? 'prepped' : 'ready';
}
const sequence = () => (P.order === 'down' ? [...SCALE].reverse() : P.order === 'both' ? [...SCALE, ...[...SCALE].reverse()] : SCALE);

// 따라 켜기: 한 음을 들려주고(①) 따라 켤 시간을 둔다(②)
async function echo() {
  if (!SCALE.length) return;
  halt();
  const me = ++P.run;
  running('echo');
  player.open();
  const seq = sequence();
  const firstState = await ready(me, seq[0], seq[0].clip + '_Pull');
  if (!firstState) return;
  let readyPose = firstState === 'prepped';
  for (;;) {
    for (let k = 0; k < seq.length; k++) {
      const n = seq[k];
      present(n);
      phase('listen', '들어 보세요.');
      const skip = readyPose;
      readyPose = false;
      if (!(await perform(n, k ? null : 'Pull', skip)) || me !== P.run) return;
      point(SCALE.indexOf(n), true);
      phase('turn', '이제 따라 켜세요.');
      const t = TURN[+P.slow];
      fill(t, me);
      if (!(await wait(t, me))) return;
    }
    if (!P.loop) break;
    phase('rest', '처음부터 다시 합니다.');
    if (!(await wait(1000, me))) return;
  }
  finish('끝까지 켰습니다.');
}

// 시범: 음계 연주 클립을 소리에 맞춰 보여 준다. '천천히'는 절반 빠르기의 소리를 쓴다
async function flow() {
  if (!SCALE.length) return;
  halt();
  const me = ++P.run;
  running('flow');
  player.open();
  const parts = P.order === 'both' ? ['Up', 'Down'] : [P.order === 'down' ? 'Down' : 'Up'];
  const firstState = await ready(me, byPitch(SCORE[parts[0]][0].pitch), 'Scale_' + parts[0]);
  if (!firstState) return;
  let readyPose = firstState === 'prepped';
  for (;;) {
    for (const d of parts) {
      const S = SCORE[d], clip = 'Scale_' + d, slow = P.slow, first = byPitch(S[0].pitch);
      present(first);
      phase('flow', '시범입니다. 익숙해지면 함께 켜 보세요.');
      const skip = readyPose;
      readyPose = false;
      if (!stage) { job++; player.stop(); }
      else if (!skip && !(await prepare(first, clip, 'Pull', true))) return;      // 다른 손자리에 있었으면 1번 자리로 옮긴다
      if (me !== P.run) return;
      let at = 0;
      const ok = await stroke({
        name: clip + (slow ? '_Slow' : ''), slow: slow ? 2 : 1, end: SCORE.length,
        frame: t => {
          while (at + 1 < S.length && S[at + 1].t <= t + 1e-6) present(byPitch(S[++at].pitch));
          $('flbar').style.width = Math.min(100, t / SCORE.length * 100) + '%';
          stage?.at(clip, t, note3d(byPitch(S[at].pitch).clip));
        },
      });
      if (!ok || me !== P.run) return;
    }
    if (!P.loop) break;
    if (!(await wait(700, me))) return;
  }
  finish('시범이 끝났습니다.');
}

// 칸을 누르거나 화살표 키로 옮기면 그 음만 한 활 켠다
function jump(i) {
  if (!SCALE.length) return;
  halt();
  const n = SCALE[i];
  present(n);
  phase('idle', IDLE);
  perform(n);
}
const step = d => { if (!SCALE.length) return; jump(Math.max(0, Math.min(SCALE.length - 1, (P.at < 0 ? (d > 0 ? -1 : SCALE.length) : P.at) + d))); };

function tab(name) {
  if (P.tab === name) return;
  halt();
  stop();
  P.tab = name;
  $('app').dataset.tab = name;
  for (const b of $('tabs').children) b.setAttribute('aria-selected', String(b.dataset.tab === name));
  $('pane-pick').hidden = name !== 'pick';
  $('pane-scale').hidden = name !== 'scale';
  $('turn').hidden = name !== 'scale';
  if (name === 'scale') {
    point(SCALE.indexOf(st.cur));
    phase('idle', SCALE.length ? IDLE : '음계 연습 자료를 불러오지 못했습니다.');
    if (SCALE.length) { player.load('Scale_Up'); player.load('Scale_Down'); }
  }
}

document.querySelectorAll('.seg [data-oct]').forEach(b => b.addEventListener('click', () => { st.oct = +b.dataset.oct; pick(st.deg); }));
$('sharp').addEventListener('click', () => { st.sharp = !st.sharp; pick(st.deg); });
$('again').addEventListener('click', () => perform(st.cur));
document.querySelectorAll('.mute').forEach(b => b.addEventListener('click', () => {
  st.muted = !st.muted;
  player.open();
  player.sound(!st.muted);
  document.querySelectorAll('.mute').forEach(x => { press(x, st.muted); x.textContent = st.muted ? '소리 꺼짐' : '소리 켜짐'; });
}));
$('tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) tab(b.dataset.tab); });
grid.addEventListener('click', e => { const b = e.target.closest('button'); if (b) jump(+b.dataset.i); });
$('echo').addEventListener('click', () => echo());
$('flow').addEventListener('click', () => flow());
$('halt').addEventListener('click', () => halt());
$('order').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b || b.dataset.o === P.order) return;
  const was = P.mode;
  P.order = b.dataset.o;
  for (const x of $('order').children) press(x, x === b);
  if (was === 'echo') echo(); else if (was === 'flow') flow();      // 하던 연습은 새 순서로 처음부터
});
$('slow').addEventListener('click', () => {
  P.slow = !P.slow;
  press($('slow'), P.slow);
  if (P.slow) { player.load('Scale_Up_Slow'); player.load('Scale_Down_Slow'); }
  if (P.mode === 'flow') flow();                                     // 시범은 새 빠르기로 처음부터. 따라 켜기는 다음 차례부터 바뀐다
});
$('loop').addEventListener('click', () => { P.loop = !P.loop; press($('loop'), P.loop); });

// 키보드: 글자가 아니라 키의 자리(code)를 읽는다. Shift+숫자와 맥의 Option+숫자는 다른 글자가 입력되기 때문이다
addEventListener('keydown', e => {
  const tag = e.target.tagName || '', typing = /^(INPUT|TEXTAREA|SELECT)$/.test(tag);
  if (e.key === 'Alt') { if (P.tab === 'pick') e.preventDefault(); return; }          // Alt만 눌렀을 때 브라우저 메뉴로 초점이 가지 않게
  if (P.tab === 'scale' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
    const kbFocus = (tag === 'BUTTON' || tag === 'A') && e.target.matches?.(':focus-visible') && e.target.getAttribute('aria-selected') !== 'true';
    if (e.code === 'Space' && !typing && !kbFocus) { e.preventDefault(); if (!e.repeat) { if (P.mode) halt(); else echo(); } return; }
    if ((e.code === 'ArrowRight' || e.code === 'ArrowLeft') && !typing) { e.preventDefault(); if (!e.repeat) step(e.code === 'ArrowRight' ? 1 : -1); return; }
    if (e.code === 'Escape' && P.mode) { halt(); return; }
  }
  if (P.tab !== 'pick' || typing) return;
  const m = /^(?:Digit|Numpad)([1-7])$/.exec(e.code);
  if (!m || e.metaKey) return;
  e.preventDefault();                                            // Ctrl+숫자의 탭 이동을 막는다
  if (e.repeat) return;
  const deg = +m[1];
  if (e.ctrlKey) st.oct = 4; else if (e.shiftKey) st.oct = 5;
  if (e.altKey) st.sharp = true; else if (e.ctrlKey || e.shiftKey) st.sharp = false;
  const got = pick(deg);
  const combo = [e.ctrlKey && 'Ctrl', e.shiftKey && 'Shift', e.altKey && 'Alt', String(deg)].filter(Boolean).join(' + ');
  $('keylog').textContent = '받은 키: ' + combo + ' → ' + (typeof got === 'string' ? '안내' : bankName(got));
});
addEventListener('keyup', e => { if (e.key === 'Alt' && P.tab === 'pick') e.preventDefault(); });
$('views').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b || !stage) return;
  view = b.dataset.v;
  for (const x of $('views').children) x.setAttribute('aria-pressed', String(x === b));
  stage.view(view, calm ? 0 : 500);
});
document.addEventListener('visibilitychange', () => { if (document.hidden) { halt(); stop(); } });

// 24음 표
const GROUPS = [
  ['낮은 계이름 · Ctrl + 숫자', 4, 0], ['높은 계이름 · Shift + 숫자', 5, 0],
  ['반음, 낮은 구간 · Alt + 숫자', 4, 1], ['반음, 높은 구간 · Shift + Alt + 숫자', 5, 1],
];
const cell = (tr, html) => { const td = document.createElement('td'); td.innerHTML = html; tr.append(td); return td; };
const body = document.querySelector('#tbl tbody');
for (const [title, oct, sharp] of GROUPS) {
  const g = document.createElement('tr');
  g.className = 'grp';
  cell(g, title).colSpan = 4;
  body.append(g);
  for (const n of NOTES.filter(x => x.oct === oct && x.sharp === sharp)) {
    const tr = document.createElement('tr');
    cell(tr, String(n.deg));
    cell(tr, n.sol + '<small>' + (n.sharp ? n.pitch + ' = ' + flatName(n.pitch) : n.pitch) + '</small>');
    cell(tr, '<span class="' + (n.str === '유' ? 'yu' : 'jung') + '">' + strName(n.str) + '</span> ' + n.finger + '<small>당김 ' + mm(n.depth) + '</small>');
    cell(tr, POS[n.pos].name + (n.trial ? '<span class="tag">시험</span>' : '') + '<small>' + n.src + '</small>');
    body.append(tr);
  }
}

window.hg = { st, P, TURN, player };               // 검사용
show(find(4, 1, false));
open3d();
