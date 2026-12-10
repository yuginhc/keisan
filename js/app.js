/* けいさん れんしゅう — 小学2年生の たしざん・ひきざん・九九・100ます計算 アプリ
 * HTML/CSS/JS だけで うごきます。きろくは この きかいの localStorage に ほぞん。
 */
'use strict';

/* ============ 保存データ ============ */
const STORE_KEY = 'keisan-app-v1';
const DEFAULT_SETTINGS = {
  sound: true, voice: true, kukuLang: 'ja', readAns: true,
  qn: 10, goal: 30, auto: true, strict: 'normal', divOpen: false, upAsk: true,
};
let S = loadState();
function loadState() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch (e) { s = {}; }
  return {
    stars: s.stars || 0,
    days: s.days || {},       // { 'YYYY-MM-DD': せいかいした かず }
    rec: s.rec || {},         // { '7×8': { n, ok, c, t, w, x, d } }
    stamps: s.stamps || {},   // { 7: { jun: date, gyaku: date, bara: date } }
    best: s.best || {},       // { 'masu-+-10': { ms, date } }
    ta: s.ta || {},           // { kuku: { date: score } }
    hist: s.hist || [],       // [{ d, k, n, ok, ms }]
    last: s.last || {},       // さいごに えらんだ せってい
    up: s.up || {},           // { 'as-s20': つづけて よく できた かいすう }
    settings: Object.assign({}, DEFAULT_SETTINGS, s.settings || {}),
  };
}
function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { /* private mode etc. */ } }

/* ============ 小さな道具 ============ */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = a => a[Math.random() * a.length | 0];
const rnd = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const dkey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => dkey(new Date());
const sleep = ms => new Promise(r => setTimeout(r, ms));
const sec = ms => (ms / 1000).toFixed(1);
const hira2kata = s => s.replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60));

function toast(msg, ms = 2400) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms);
}

/* ============ 音 ============ */
let actx = null;
function tone(freq, start, dur, type = 'sine', vol = .18) {
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, actx.currentTime + start);
  g.gain.exponentialRampToValueAtTime(.001, actx.currentTime + start + dur);
  o.connect(g); g.connect(actx.destination);
  o.start(actx.currentTime + start); o.stop(actx.currentTime + start + dur + .05);
}
function sfx(kind) {
  if (!S.settings.sound) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    if (kind === 'ok') { tone(988, 0, .1); tone(1319, .08, .22); }
    else if (kind === 'ng') { tone(180, 0, .3, 'square', .07); }
    else if (kind === 'key') { tone(660, 0, .04, 'sine', .04); }
    else if (kind === 'count') { tone(784, 0, .15, 'triangle', .14); }
    else if (kind === 'go') { tone(1175, 0, .35, 'triangle', .16); }
    else if (kind === 'end') { tone(523, 0, .2, 'triangle', .14); tone(392, .2, .35, 'triangle', .14); }
    else if (kind === 'fanfare') { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .12, .3, 'triangle', .14)); }
    else if (kind === 'stamp') { tone(140, 0, .12, 'square', .12); [784, 988, 1175, 1568].forEach((f, i) => tone(f, .15 + i * .1, .3, 'triangle', .13)); }
  } catch (e) { /* audio not available */ }
}
const voices = { ja: null, vi: null };
function initVoice() {
  if (!('speechSynthesis' in window)) return;
  const pickV = () => {
    const vs = speechSynthesis.getVoices();
    voices.ja = vs.find(v => /ja[-_]JP/i.test(v.lang) && /Kyoko|O-ren|Otoya|Hattori|Google/i.test(v.name)) || vs.find(v => /^ja/i.test(v.lang)) || null;
    voices.vi = vs.find(v => /^vi/i.test(v.lang)) || null;
  };
  pickV();
  speechSynthesis.onvoiceschanged = pickV;
}
/* よみあげ。おわったら resolve する Promise を かえす */
function speak(text, lang = 'ja') {
  return new Promise(res => {
    if (!S.settings.voice || !('speechSynthesis' in window)) return res();
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang === 'vi' ? 'vi-VN' : 'ja-JP';
      if (voices[lang]) u.voice = voices[lang];
      u.rate = lang === 'vi' ? .9 : .85;
      const t = setTimeout(res, 5000);
      u.onend = u.onerror = () => { clearTimeout(t); res(); };
      speechSynthesis.speak(u);
    } catch (e) { res(); }
  });
}

/* ============ 九九の となえかた ============ */
const KUKU_YOMI = [null,
  ['いんいち が いち', 'いんに が に', 'いんさん が さん', 'いんし が し', 'いんご が ご', 'いんろく が ろく', 'いんしち が しち', 'いんはち が はち', 'いんく が く'],
  ['にいち が に', 'ににん が し', 'にさん が ろく', 'にし が はち', 'にご じゅう', 'にろく じゅうに', 'にしち じゅうし', 'にはち じゅうろく', 'にく じゅうはち'],
  ['さんいち が さん', 'さんに が ろく', 'さざん が く', 'さんし じゅうに', 'さんご じゅうご', 'さぶろく じゅうはち', 'さんしち にじゅういち', 'さんぱ にじゅうし', 'さんく にじゅうしち'],
  ['しいち が し', 'しに が はち', 'しさん じゅうに', 'しし じゅうろく', 'しご にじゅう', 'しろく にじゅうし', 'ししち にじゅうはち', 'しは さんじゅうに', 'しく さんじゅうろく'],
  ['ごいち が ご', 'ごに じゅう', 'ごさん じゅうご', 'ごし にじゅう', 'ごご にじゅうご', 'ごろく さんじゅう', 'ごしち さんじゅうご', 'ごは しじゅう', 'ごっく しじゅうご'],
  ['ろくいち が ろく', 'ろくに じゅうに', 'ろくさん じゅうはち', 'ろくし にじゅうし', 'ろくご さんじゅう', 'ろくろく さんじゅうろく', 'ろくしち しじゅうに', 'ろくは しじゅうはち', 'ろっく ごじゅうし'],
  ['しちいち が しち', 'しちに じゅうし', 'しちさん にじゅういち', 'しちし にじゅうはち', 'しちご さんじゅうご', 'しちろく しじゅうに', 'しちしち しじゅうく', 'しちは ごじゅうろく', 'しちく ろくじゅうさん'],
  ['はちいち が はち', 'はちに じゅうろく', 'はちさん にじゅうし', 'はちし さんじゅうに', 'はちご しじゅう', 'はちろく しじゅうはち', 'はちしち ごじゅうろく', 'はっぱ ろくじゅうし', 'はっく しちじゅうに'],
  ['くいち が く', 'くに じゅうはち', 'くさん にじゅうしち', 'くし さんじゅうろく', 'くご しじゅうご', 'くろく ごじゅうし', 'くしち ろくじゅうさん', 'くは しちじゅうに', 'くく はちじゅういち'],
];
const kukuYomi = (a, b) => (KUKU_YOMI[a] && KUKU_YOMI[a][b - 1]) || '';
/* 「しちは」の「は」を「わ」と よまないように カタカナで よみあげる */
function kukuSay(a, b) {
  if (S.settings.kukuLang === 'vi') return speak(`${a} nhân ${b} bằng ${a * b}`, 'vi');
  return speak(hira2kata(kukuYomi(a, b)), 'ja');
}
const SCHOOL_ORDER = [5, 2, 3, 4, 6, 7, 8, 9, 1];   // がっこうで ならう じゅんばん
const MODE_NAME = { jun: 'じゅん', gyaku: 'ぎゃく', bara: 'バラバラ' };
const MODE_SHORT = { jun: 'じゅん', gyaku: 'ぎゃく', bara: 'バラ' };
const LIMITS = {
  easy: { jun: 45, gyaku: 50, bara: 60 },
  normal: { jun: 30, gyaku: 35, bara: 45 },
  hard: { jun: 20, gyaku: 25, bara: 30 },
};

/* ============ もんだい ============ */
const OPS = { '+': (a, b) => a + b, '−': (a, b) => a - b, '×': (a, b) => a * b, '÷': (a, b) => Math.floor(a / b) };
function mk(a, op, b) {
  const p = { a, b, op, key: `${a}${op}${b}`, ans: OPS[op](a, b) };
  if (op === '÷' && a % b) p.rem = a % b;
  return p;
}
function parseKey(k) {
  const m = /^(\d+)([+−×÷])(\d+)$/.exec(k);
  if (m) return mk(+m[1], m[2], +m[3]);
  const bm = /^([\d+−×÷()□]+)=(\d+)$/.exec(k);
  if (bm) return mkBlank(tokenize(bm[1]), +bm[2]);
  return /^[\d+−×÷()]+$/.test(k) ? mkExpr(tokenize(k)) : null;
}
const qText = p => p.blank ? `${exprText(p.t)} = ${p.rhs}` : p.expr ? exprText(p.expr) : `${p.a} ${p.op} ${p.b}`;
const chipText = p => p.blank ? `${qText(p)}　□ = ${p.ans}` : `${qText(p)} = ${ansText(p)}`;
const ansText = p => p.rem != null ? `${p.ans} あまり ${p.rem}` : String(p.ans);
const opPick = ops => ops === 'add' ? '+' : ops === 'sub' ? '−' : pick(['+', '−']);

const GEN = {
  s10(ops) {
    if (opPick(ops) === '+') { const a = rnd(1, 9); return mk(a, '+', rnd(1, 10 - a)); }
    const a = rnd(2, 10); return mk(a, '−', rnd(1, a));
  },
  s20(ops) {   // くりあがり・くりさがり
    if (opPick(ops) === '+') { const a = rnd(2, 9); return mk(a, '+', rnd(11 - a, 9)); }
    const a = rnd(11, 18); return mk(a, '−', rnd(Math.max(2, a - 9), 9));
  },
  tens(ops) {  // なん十・なん百
    const o = opPick(ops);
    if (Math.random() < .6) {
      if (o === '+') return mk(rnd(1, 9) * 10, '+', rnd(1, 9) * 10);
      const a = rnd(2, 18); return mk(a * 10, '−', rnd(Math.max(1, a - 9), Math.min(9, a - 1)) * 10);
    }
    if (o === '+') { const a = rnd(1, 9); return mk(a * 100, '+', rnd(1, 10 - a) * 100); }
    const a = rnd(2, 10); return mk(a * 100, '−', rnd(1, a - 1) * 100);
  },
  d21(ops) {   // 2けた と 1けた
    const b = rnd(2, 9), carry = Math.random() < .7;
    if (opPick(ops) === '+') {
      const t = rnd(1, 8), o = carry ? rnd(10 - b, 9) : rnd(0, 9 - b);
      return mk(t * 10 + o, '+', b);
    }
    if (carry) { const t = rnd(2, 9); return mk(t * 10 + rnd(0, b - 1), '−', b); }
    return mk(rnd(1, 9) * 10 + rnd(b, 9), '−', b);
  },
  d22(ops) {   // 2けた と 2けた（こたえが 3けたに なることも）
    if (opPick(ops) === '+') return mk(rnd(11, 99), '+', rnd(11, 99));
    if (Math.random() < .7) { const a = rnd(21, 99); return mk(a, '−', rnd(11, a - 1)); }
    return mk(rnd(100, 198), '−', rnd(11, 99));
  },
  d3(ops) {    // 3けた
    if (opPick(ops) === '+') {
      const a = rnd(100, 899), room = 999 - a;
      const b = Math.min(room, pick([rnd(2, 9), rnd(11, 99), rnd(100, 899)]));
      return mk(a, '+', Math.max(1, b));
    }
    let a = rnd(100, 999);
    if (Math.random() < .25) a = rnd(1, 9) * 100 + rnd(0, 9);   // 403 − 8 の ような 0 の ある もんだい
    const b = Math.min(a - 1, pick([rnd(2, 9), rnd(11, 99), rnd(100, 899)]));
    return mk(a, '−', Math.max(1, b));
  },
  kuku: () => mk(rnd(1, 9), '×', rnd(1, 9)),
  kuku29: () => mk(rnd(2, 9), '×', rnd(1, 9)),
  div() { const b = Math.random() < .1 ? 1 : rnd(2, 9); return mk(b * rnd(1, 9), '÷', b); },
  divr() { const b = rnd(2, 9), q = rnd(1, 9); return mk(b * q + rnd(1, b - 1), '÷', b); },
};

/* ============ まぜた しき（けいさんの じゅんじょ） ============
 * しきは トークンの ならび：['20', '−', '(', '3', '+', '2', ')', '×', '2']
 * solve() が 学校と おなじ じゅんばんで 1つずつ けいさんして、とちゅうの しきを のこす */
const isMD = x => x === '×' || x === '÷';
const isOp = x => x === '+' || x === '−' || isMD(x);
const tokenize = s => String(s).match(/\d+|[+−×÷()□]/g) || [];
function exprText(t) {
  let s = '';
  t.forEach((x, i) => { if (i && x !== ')' && t[i - 1] !== '(') s += ' '; s += x; });
  return s;
}
/* k = さきに けいさんする 記号の いち。その まわりに 下線（<u>）を つける */
function exprHtml(t, k = -1) {
  let h = '';
  t.forEach((x, i) => {
    if (i && x !== ')' && t[i - 1] !== '(') h += ' ';
    if (i === k - 1) h += '<u>';
    h += isOp(x) ? `<span class="o">${x}</span>` : x;
    if (i === k + 1) h += '</u>';
  });
  return h;
}
function calc(a, op, b) {
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  if (op === '+') return a + b;
  if (op === '−') return a >= b ? a - b : null;
  if (op === '×') return a * b;
  return b && a % b === 0 ? a / b : null;
}
/* さきに けいさんする 記号：① いちばん うちがわの ( ) の なか ② × ÷ ③ ＋ −（どれも ひだりから） */
function firstOp(t) {
  let lo = 0, hi = t.length;
  const cl = t.indexOf(')');
  if (cl >= 0) { lo = t.lastIndexOf('(', cl) + 1; hi = cl; }
  for (let i = lo; i < hi; i++) if (isMD(t[i])) return i;
  for (let i = lo; i < hi; i++) if (t[i] === '+' || t[i] === '−') return i;
  return -1;
}
function solve(t) {
  const steps = [];
  t = t.slice();
  for (let g = 0; g < 30 && t.length > 1; g++) {
    const k = firstOp(t);
    if (k < 1) return null;
    const a = +t[k - 1], b = +t[k + 1], op = t[k], v = calc(a, op, b);
    if (v == null) return null;
    steps.push({ t: t.slice(), k, a, op, b, v });
    t.splice(k - 1, 3, String(v));
    const i = k - 1;
    if (t[i - 1] === '(' && t[i + 1] === ')') t.splice(i - 1, 3, t[i]);   // (23) → 23
  }
  return t.length === 1 && /^\d+$/.test(t[0]) ? { ans: +t[0], steps } : null;
}
function mkExpr(t) {
  const r = solve(t);
  if (!r || r.steps.length < 2) return null;
  return { expr: t, key: t.join(''), op: 'shiki', ans: r.ans, steps: r.steps };
}
/* とちゅうの しきを 1ぎょうずつ（まちがえた とき・れい に つかう） */
const stepsHtml = p => `<div class="steps">${p.steps.map((s, i) => `<div>${i ? '= ' : ''}${exprHtml(s.t, s.k)}</div>`).join('')}<div>= <span class="right">${p.ans}</span></div></div>`;

/* ( ) の いち：[はじめの かず, おわりの かず] */
const PAREN_PATTERNS = {
  3: [[[0, 1]], [[1, 2]]],
  4: [[[0, 1]], [[1, 2]], [[2, 3]], [[0, 1], [2, 3]], [[0, 2]], [[1, 3]]],
};
/* o = { ops: '+−×÷', n: 3|4, paren: 'no'|'yes'|'mix', size: 's'|'l' }
 * s：＋− は 1〜20、× は 九九、÷ は 九九の ぎゃく、こたえ 100 まで
 * l：＋− は 2けた、× は 2けた×1けた、÷ は しょう 30 まで、こたえ 999 まで */
function genExpr(o) {
  const ops = [...o.ops].filter(isOp), small = o.size !== 'l', n = o.n === 4 ? 4 : 3;
  if (!ops.length) ops.push('+', '−');
  const hasMD = ops.some(isMD), hasAS = ops.some(x => !isMD(x));
  for (let tries = 0; tries < 600; tries++) {
    const strict = tries < 400;   // うまく つくれない ときは ( ) の いみを とわない
    const os = Array.from({ length: n - 1 }, () => pick(ops));
    if (strict && ops.length > 1 && os.every(x => x === os[0])) continue;
    // × ÷ と ＋ − を えらんだ ときは かならず りょうほう まぜる
    if (strict && hasMD && hasAS && !(os.some(isMD) && os.some(x => !isMD(x)))) continue;
    const useP = o.paren === 'yes' || (o.paren === 'mix' && Math.random() < .5);
    const groups = useP ? pick(PAREN_PATTERNS[n]) : [];
    const t = [], at = [];
    for (let i = 0; i < n; i++) {
      groups.forEach(g => { if (g[0] === i) t.push('('); });
      at[i] = t.length; t.push('0');
      groups.forEach(g => { if (g[1] === i) t.push(')'); });
      if (i < n - 1) t.push(os[i]);
    }
    // かずを きめる：× ÷ の となりは 1けた、( ) ごと × ÷ される ときは ちいさめ
    for (let i = 0; i < n; i++) {
      const j = at[i], g = groups.find(x => x[0] <= i && i <= x[1]);
      const md = isMD(t[j - 1]) || isMD(t[j + 1]);
      const gmd = g && (isMD(t[at[g[0]] - 2]) || isMD(t[at[g[1]] + 2]));
      t[j] = String(md ? rnd(2, 9) : gmd ? rnd(1, small ? 6 : 12) : small ? rnd(1, 20) : rnd(10, 99));
    }
    // わられる かずは わりきれるように（みぎから なおす）
    for (let j = t.length - 2; j > 0; j--) {
      if (t[j] === '÷' && /^\d/.test(t[j - 1]) && /^\d/.test(t[j + 1])) t[j - 1] = String(+t[j + 1] * rnd(2, small ? 9 : 12));
    }
    const r = solve(t);
    if (!r || r.ans > (small ? 100 : 999)) continue;
    const good = r.steps.every(s => s.v > 0 && (
      s.op === '×' ? s.a >= 2 && s.b >= 2 && (small ? s.a <= 9 && s.b <= 9 : Math.min(s.a, s.b) <= 9 && Math.max(s.a, s.b) <= 99)
        : s.op === '÷' ? s.b >= 2 && s.b <= 9 && s.v >= 2 && s.v <= (small ? 9 : 30) : true));
    if (!good) continue;
    if (strict && groups.length) {   // ( ) が ないと こたえが かわる しきに する
      const r2 = solve(t.filter(x => x !== '(' && x !== ')'));
      const meaningful = !r2 || r2.ans !== r.ans;
      // たしざん だけの ときは「あとから まとめて たす」25 + (15 + 5) の かたちは OK
      if (!meaningful && !(os.every(x => x === '+') && t[0] !== '(')) continue;
    }
    const p = mkExpr(t);
    if (p) return p;
  }
  // つくれない くみあわせ（ちいさい かずで × だけ 4つ など）は すこし ゆるめる
  if (n === 4) return genExpr(Object.assign({}, o, { n: 3 }));
  if (small) return genExpr(Object.assign({}, o, { size: 'l' }));
  return mkExpr(tokenize(pick(['8+5−3', '12−4+6', '3×4+5', '20−2×6', '(3+4)×2'])));
}
const SHIKI_COURSES = [
  { id: 'pm3', name: '＋− 3つの かず', g: '1・2年', ex: '8 + 5 − 3', fast: 9, o: { ops: '+−', n: 3, paren: 'no', size: 's' } },
  { id: 'pmp', name: '( ) の ある しき', g: '2年', ex: '25 − (8 + 7)', fast: 10, o: { ops: '+−', n: 3, paren: 'yes', size: 's' } },
  { id: 'mul', name: '× と ＋−', g: '3・4年', ex: '3 × 4 + 5', fast: 10, o: { ops: '+−×', n: 3, paren: 'no', size: 's' } },
  { id: 'all', name: '＋ − × ÷ ぜんぶ', g: '4年', ex: '20 − 12 ÷ 4', fast: 12, o: { ops: '+−×÷', n: 3, paren: 'no', size: 's' } },
  { id: 'par', name: '( ) と × ÷', g: '4年', ex: '(3 + 5) × 4', fast: 12, o: { ops: '+−×÷', n: 3, paren: 'yes', size: 's' } },
  { id: 'n4', name: '4つの かず チャレンジ', g: '4年', ex: '6 × 3 − 8 ÷ 2', fast: 18, o: { ops: '+−×÷', n: 4, paren: 'mix', size: 's' } },
  { id: 'my', name: 'じぶんで つくる', ex: 'すきな しきを えらぼう' },
];
const SHIKI_MY = { ops: '+−×÷', n: 3, paren: 'mix', size: 's' };

/* ============ しきの き（AST）：□ を もとめる・10を つくる で つかう ============ */
const PREC = { '+': 1, '−': 1, '×': 2, '÷': 2 };
function parseAst(t) {
  let i = 0;
  const factor = () => {
    const x = t[i];
    if (x === '(') { i++; const e = expr(); if (t[i] !== ')') throw 0; i++; return e; }
    if (x === '□') { i++; return { blank: true }; }
    if (/^\d+$/.test(x || '')) { i++; return { n: +x }; }
    throw 0;
  };
  const term = () => { let l = factor(); while (isMD(t[i])) { const op = t[i++]; l = { op, l, r: factor() }; } return l; };
  const expr = () => { let l = term(); while (t[i] === '+' || t[i] === '−') { const op = t[i++]; l = { op, l, r: term() }; } return l; };
  try { const e = expr(); return i === t.length ? e : null; } catch (e) { return null; }
}
/* いらない ( ) は つけない */
function astTokens(n) {
  if (n.blank) return ['□'];
  if (!n.op) return [String(n.n)];
  const side = (c, right) => {
    const t = astTokens(c);
    const need = c.op && (PREC[c.op] < PREC[n.op] || (right && PREC[c.op] === PREC[n.op] && (n.op === '−' || n.op === '÷')));
    return need ? ['(', ...t, ')'] : t;
  };
  return [...side(n.l, false), n.op, ...side(n.r, true)];
}
const hasBlank = n => !!n && (n.blank || (!!n.op && (hasBlank(n.l) || hasBlank(n.r))));
function evalInt(n) {
  if (n.blank) return null;
  if (!n.op) return n.n;
  const a = evalInt(n.l), b = evalInt(n.r);
  return a == null || b == null ? null : calc(a, n.op, b);
}
/* □ の もとめかた：そとがわの けいさんから じゅんに「ぎゃくの けいさん」で もどす
 * (□ + 2) × 3 = 21 → □ + 2 = 21 ÷ 3 = 7 → □ = 7 − 2 = 5 */
function unwind(ast, target) {
  const lines = [];
  let node = ast, v = target;
  for (let g = 0; g < 10 && !node.blank; g++) {
    if (!node.op) return null;
    const bl = hasBlank(node.l), other = bl ? node.r : node.l, ov = evalInt(other);
    if (ov == null) return null;
    if (other.op) {   // さきに □ の ない ほうを けいさん
      const simp = bl ? { op: node.op, l: node.l, r: { n: ov } } : { op: node.op, l: { n: ov }, r: node.r };
      lines.push({ lhs: astTokens(simp), rhs: [String(v)] });
    }
    let inv, nv;
    const op = node.op;
    if (op === '+') { inv = [v, '−', ov]; nv = v - ov; }
    else if (op === '×') { inv = [v, '÷', ov]; nv = ov && v % ov === 0 ? v / ov : null; }
    else if (op === '−') { if (bl) { inv = [v, '+', ov]; nv = v + ov; } else { inv = [ov, '−', v]; nv = ov - v; } }
    else if (bl) { inv = [v, '×', ov]; nv = v * ov; }
    else { inv = [ov, '÷', v]; nv = v && ov % v === 0 ? ov / v : null; }
    if (nv == null || nv < 0) return null;
    node = bl ? node.l : node.r;
    lines.push({ lhs: astTokens(node), rhs: inv.map(String), val: nv });
    v = nv;
  }
  return node.blank ? { ans: v, lines } : null;
}
function mkBlank(t, rhs) {
  const ast = parseAst(t);
  if (!ast || !ast.op || t.filter(x => x === '□').length !== 1) return null;
  const u = unwind(ast, rhs);
  if (!u || u.ans < 1) return null;
  const chk = t.map(x => x === '□' ? String(u.ans) : x), r = solve(chk);
  if (!r || r.ans !== rhs) return null;
  return { blank: true, t, rhs, ans: u.ans, lines: u.lines, chk, key: `${t.join('')}=${rhs}`, op: 'blank' };
}
const lineHtml = (l, val) => `${exprHtml(l.lhs)} = ${exprHtml(l.rhs)}${val && l.val != null ? ` = <span class="right">${l.val}</span>` : ''}`;
const blankStepsHtml = p => `<div class="steps">${p.lines.map(l => `<div>${lineHtml(l, true)}</div>`).join('')}<div class="chk">たしかめ：${exprHtml(p.chk)} = ${p.rhs} ✔</div></div>`;

/* □ を もとめよう の もんだい */
function blankOf(a, op, b) {
  const t = [String(a), op, String(b)];
  t[Math.random() < .5 ? 0 : 2] = '□';
  return mkBlank(t, calc(a, op, b));
}
const BGEN = {
  b20() {
    if (Math.random() < .5) { const a = rnd(2, 12); return blankOf(a, '+', rnd(2, Math.min(9, 20 - a))); }
    const a = rnd(6, 20); return blankOf(a, '−', rnd(1, Math.min(9, a - 1)));
  },
  b100() {
    if (Math.random() < .5) { const a = rnd(11, 79); return blankOf(a, '+', rnd(11, 99 - a)); }
    const a = rnd(30, 99); return blankOf(a, '−', rnd(11, a - 11));
  },
  bmul: () => blankOf(rnd(2, 9), '×', rnd(2, 9)),
  bdiv() {
    if (Math.random() < .4) return blankOf(rnd(2, 9), '×', rnd(2, 9));
    const b = rnd(2, 9); return blankOf(b * rnd(2, 9), '÷', b);
  },
  bmix: () => pick([BGEN.b20, BGEN.b100, BGEN.bmul, BGEN.bdiv])(),
  bshiki() {
    const p = genExpr({ ops: '+−×÷', n: 3, paren: 'mix', size: 's' });
    const idx = p.expr.map((x, i) => /^\d+$/.test(x) ? i : -1).filter(i => i >= 0);
    const t = p.expr.slice(); t[pick(idx)] = '□';
    return mkBlank(t, p.ans);
  },
};
function genBlank(id) {
  for (let g = 0; g < 60; g++) { const p = BGEN[id](); if (p) return p; }
  return mkBlank(['□', '+', '7'], 15);
}
const BLANK_LEVELS = [
  { id: 'b20', name: '＋ − （20まで）', g: '1・2年', ex: '□ + 7 = 15', fast: 7 },
  { id: 'b100', name: '＋ − （2けた）', g: '2年', ex: '□ − 26 = 38', fast: 14 },
  { id: 'bmul', name: '× （九九）', g: '2年', ex: '3 × □ = 24', fast: 7 },
  { id: 'bdiv', name: '× と ÷', g: '3年', ex: '□ ÷ 4 = 6', fast: 9 },
  { id: 'bmix', name: 'ぜんぶ まぜる', g: '3年', ex: '45 − □ = 18', fast: 12 },
  { id: 'bshiki', name: 'まぜた しき の □', g: '4年', ex: '(□ + 2) × 3 = 21', fast: 25 },
];

/* ============ 10を つくろう ============ */
const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
/* ぶんすうでも ただしく けいさん（[ぶんし, ぶんぼ]） */
function evalQ(n) {
  if (!n || n.blank) return null;
  if (!n.op) return [n.n, 1];
  const a = evalQ(n.l), b = evalQ(n.r);
  if (!a || !b) return null;
  let r;
  if (n.op === '+') r = [a[0] * b[1] + b[0] * a[1], a[1] * b[1]];
  else if (n.op === '−') r = [a[0] * b[1] - b[0] * a[1], a[1] * b[1]];
  else if (n.op === '×') r = [a[0] * b[0], a[1] * b[1]];
  else { if (!b[0]) return null; r = [a[0] * b[1], a[1] * b[0]]; }
  if (r[1] < 0) r = [-r[0], -r[1]];
  const g = gcd(r[0], r[1]);
  return [r[0] / g, r[1] / g];
}
/* こたえが 10 に なる しきを ぜんぶ さがす（とちゅうは 0いじょうの せいすう だけ） */
function m10Solve(nums) {
  const sols = new Map();
  const rec = items => {
    if (items.length === 1) {
      if (items[0].v === 10) { const t = astTokens(items[0].ast); sols.set(t.join(''), items[0].ast); }
      return;
    }
    for (let i = 0; i < items.length; i++) for (let j = 0; j < items.length; j++) {
      if (i === j) continue;
      const a = items[i], b = items[j], rest = items.filter((_, k) => k !== i && k !== j);
      for (const op of ['+', '−', '×', '÷']) {
        if ((op === '+' || op === '×') && i > j) continue;
        const v = calc(a.v, op, b.v);
        if (v != null) rec([...rest, { v, ast: { op, l: a.ast, r: b.ast } }]);
      }
    }
  };
  rec(nums.map(n => ({ v: n, ast: { n } })));
  return [...sols.values()];
}
const astOps = n => n.op ? [n.op, ...astOps(n.l), ...astOps(n.r)] : [];
const M10_LEVELS = [
  { id: 'm3', name: '3つの かずで 10', g: '2年', ex: '2 3 4 → 2 × 3 + 4', n: 3 },
  { id: 'm4e', name: '4つ（＋ − で できる）', g: '2年', ex: '1 2 3 4 → 1 + 2 + 3 + 4', n: 4 },
  { id: 'm4', name: '4つ（× ÷ も つかう）', g: '3年', ex: '2 5 6 7 → (7 − 5) × 6 − 2', n: 4 },
  { id: 'm4h', name: '4つ むずかしい', g: '4年', ex: 'こたえが すくない もんだい', n: 4 },
];
function genM10(id) {
  const lv = M10_LEVELS.find(x => x.id === id) || M10_LEVELS[0];
  let best = null;
  for (let g = 0; g < 300; g++) {
    const nums = Array.from({ length: lv.n }, () => rnd(1, 9));
    const sols = m10Solve(nums);
    if (!sols.length) continue;
    const pm = sols.filter(s => astOps(s).every(o => o === '+' || o === '−'));
    const md = sols.filter(s => astOps(s).some(isMD));
    let ok;
    if (id === 'm3') ok = true;
    else if (id === 'm4e') ok = pm.length > 0;
    else if (id === 'm4') ok = !pm.length && md.length >= 3;
    else ok = sols.length <= 3 && !pm.length;
    best = { nums, sols: id === 'm4e' && pm.length ? pm.concat(sols.filter(s => !pm.includes(s))) : sols };
    if (ok) break;
  }
  return best || { nums: [1, 2, 3, 4], sols: m10Solve([1, 2, 3, 4]) };
}
/* ヒント：いちばん さいしょに する けいさん（かず 2つの ところ） */
function m10First(ast) {
  if (!ast.op) return null;
  if (!ast.l.op && !ast.r.op) return ast;
  return m10First(ast.l.op ? ast.l : ast.r) || m10First(ast.r);
}

/* ============ レベルアップの ていあん ============
 * おなじ レベルで 2かい つづけて「よく できた」ら つぎの レベルを すすめる */
const goodRun = (res, fastSec) => res.n >= 5 && res.ok / res.n >= .9 && res.ms / res.n <= fastSec * 1000;
function upCheck(key, good) {
  if (!S.settings.upAsk) return false;
  S.up[key] = good ? (S.up[key] || 0) + 1 : 0;
  const ready = S.up[key] >= 2;
  if (ready) S.up[key] = 0;   // ことわっても また 2かい できたら きく
  save();
  return ready;
}

const AS_LEVELS = [
  { id: 's10', name: '10までの けいさん', ex: '4 + 5　8 − 3', fast: 4 },
  { id: 's20', name: 'くりあがり・くりさがり', ex: '8 + 5　13 − 6', fast: 5 },
  { id: 'tens', name: 'なん十・なん百', ex: '40 + 70　500 − 200', fast: 6 },
  { id: 'd21', name: '2けた と 1けた', ex: '36 + 7　42 − 5', hissan: true, fast: 8 },
  { id: 'd22', name: '2けた と 2けた', ex: '35 + 28　124 − 56', hissan: true, fast: 12 },
  { id: 'd3', name: '3けた の けいさん', ex: '456 + 27　403 − 8', hissan: true, fast: 16 },
];

const TA_KINDS = [
  { id: 's20', name: 'くりあがり・くりさがり', ic: '➕', gen: () => GEN.s20('mix') },
  { id: 'kuku', name: '九九 バラバラ', ic: '✖️', gen: GEN.kuku },
  { id: 'd21', name: '2けた と 1けた', ic: '🔢', gen: () => GEN.d21('mix') },
  { id: 'mix', name: 'ミックス', ic: '🎲', gen: () => pick([() => GEN.s20('mix'), GEN.kuku29, () => GEN.tens('mix'), () => GEN.d21('mix')])() },
  { id: 'shiki', name: 'まぜた しき', ic: '🧮', gen: () => genExpr(SHIKI_COURSES[2].o) },
  { id: 'div', name: 'わりざん', ic: '➗', gen: GEN.div, lock: true },
];
const TA_SEC = 60;

/* ============ きろく ============ */
function record(p, ok, ms) {
  const r = S.rec[p.key] || (S.rec[p.key] = { n: 0, ok: 0, c: 0, t: 0, w: 0, x: 0 });
  r.n++; r.d = today();
  if (ok) {
    r.ok++; r.c++;
    if (ms) r.t = r.t ? Math.round(r.t * .6 + ms * .4) : Math.round(ms);
    if (r.w && r.c >= 2) r.w = 0;      // 2かい つづけて せいかい → にがて から はずれる
  } else { r.c = 0; r.w = 1; r.x++; }
}
function level(key) {
  const r = S.rec[key];
  if (!r || !r.n) return '';
  if (r.w) return 'try weak';
  if (r.c >= 3 && r.t && r.t < 3000) return 'master';
  if (r.ok >= 2) return 'good';
  return 'try';
}
const weakList = () => Object.keys(S.rec).filter(k => S.rec[k].w && parseKey(k)).sort((a, b) => S.rec[b].x - S.rec[a].x);
function addDay(n) { if (n > 0) { const t = today(); S.days[t] = (S.days[t] || 0) + n; } }
/* 1日 やすんでも 🔥 は きえない（2日 つづけて やすむと リセット） */
function streak() {
  const d = new Date(); let n = 0, gap = 0;
  if (!S.days[dkey(d)]) d.setDate(d.getDate() - 1);
  for (let i = 0; i < 800; i++) {
    if (S.days[dkey(d)]) { n++; gap = 0; } else if (++gap > 1) break;
    d.setDate(d.getDate() - 1);
  }
  return n;
}
function addStars(n) {
  if (n <= 0) return;
  S.stars += n; save(); updateStars();
  const el = $('#stars'); el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
}
function updateStars() { $('#stars span').textContent = S.stars; }
const hasStamp = (d, m) => !!(S.stamps[d] && S.stamps[d][m]);
const stampCount = () => range(1, 9).reduce((s, d) => s + ['jun', 'gyaku', 'bara'].filter(m => hasStamp(d, m)).length, 0);
const divOpen = () => S.settings.divOpen || range(1, 9).every(d => hasStamp(d, 'bara'));
function focusDan() {
  const d = SCHOOL_ORDER.find(x => !hasStamp(x, 'bara'));
  return d || rnd(2, 9);
}
function taBest(id) { const t = S.ta[id] || {}; return Math.max(0, ...Object.values(t)); }
function taPrev(id) {   // きょうより まえの いちばん あたらしい きろく
  const t = S.ta[id] || {}, td = today();
  const ds = Object.keys(t).filter(d => d < td).sort();
  return ds.length ? { d: ds[ds.length - 1], v: t[ds[ds.length - 1]] } : null;
}

/* ============ 画面のしくみ ============ */
const main = $('#main');
let cleanup = [];
let screenId = 0;
function screen(title, back, html) {
  cleanup.forEach(f => { try { f(); } catch (e) { /* */ } });
  cleanup = [];
  screenId++;
  if ('speechSynthesis' in window) try { speechSynthesis.cancel(); } catch (e) { /* */ }
  $('#title').textContent = title;
  const bb = $('#btn-back');
  bb.hidden = !back;
  bb.onclick = back || null;
  main.innerHTML = html;
  main.onclick = null;
  updateStars();
  window.scrollTo(0, 0);
}
function on(handlers) {
  main.onclick = e => {
    const b = e.target.closest('[data-act]');
    if (!b || !main.contains(b)) return;
    const f = handlers[b.dataset.act];
    if (f) f(b.dataset.arg, b, e);
  };
}
function hanamaru(size = 170) {
  const cx = 80, cy = 80; let d = '';
  for (let i = 0; i <= 140; i++) {
    const t = i / 140 * Math.PI * 2 * 2.7, r = 5 + i / 140 * 33;
    d += `${i ? 'L' : 'M'}${(cx + r * Math.cos(t)).toFixed(1)} ${(cy + r * Math.sin(t)).toFixed(1)}`;
  }
  let pet = '';
  for (let k = 0; k < 10; k++) {
    const a = k / 10 * Math.PI * 2, px = cx + 57 * Math.cos(a), py = cy + 57 * Math.sin(a);
    pet += `<ellipse cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" rx="16" ry="10" transform="rotate(${(a * 180 / Math.PI).toFixed(0)} ${px.toFixed(1)} ${py.toFixed(1)})"/>`;
  }
  return `<svg class="hanamaru" viewBox="0 0 160 160" width="${size}" height="${size}" aria-label="はなまる"><g fill="none" stroke="#e8423f" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${pet}<path d="${d}"/></g></svg>`;
}
const PAD_HTML = `<div class="pad" id="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button class="k" data-k="${n}">${n}</button>`).join('')}<button class="k del" data-k="del" aria-label="けす">⌫</button><button class="k" data-k="0">0</button><button class="k ok" data-k="ok" aria-label="こたえる">✔</button></div>`;
/* テンキー と キーボード を つなぐ */
function bindPad(onKey) {
  const pad = $('#pad');
  pad.addEventListener('pointerdown', e => {
    const b = e.target.closest('[data-k]');
    if (!b) return;
    e.preventDefault();
    b.classList.add('press'); setTimeout(() => b.classList.remove('press'), 120);
    onKey(b.dataset.k);
  });
  const kd = e => {
    if (/^[0-9]$/.test(e.key)) onKey(e.key);
    else if (e.key === 'Backspace') { e.preventDefault(); onKey('del'); }
    else if (e.key === 'Enter') { e.preventDefault(); onKey('ok'); }
    else return;
  };
  document.addEventListener('keydown', kd);
  cleanup.push(() => document.removeEventListener('keydown', kd));
}
/* 3・2・1・スタート！ */
async function countdown(host) {
  const id = screenId;
  const el = document.createElement('div');
  el.className = 'cd'; host.appendChild(el);
  for (const n of ['3', '2', '1']) {
    el.textContent = n; sfx('count');
    await sleep(650); if (id !== screenId) return false;
  }
  el.textContent = 'スタート！'; el.classList.add('go'); sfx('go');
  await sleep(450); if (id !== screenId) return false;
  el.remove();
  return true;
}

/* ============ ホーム ============ */
function home() {
  const t = S.days[today()] || 0, goal = S.settings.goal, st = streak();
  const wk = weakList().length;
  const doneToday = S.hist.some(h => h.d === today() && h.k === 'today');
  const dOpen = divOpen();
  screen('けいさん れんしゅう', null, `
  <div class="card hello">
    <div>
      <div class="big">${t >= goal ? 'きょうの もくひょう たっせい！🎉' : 'きょうも がんばろう！'}</div>
      <div class="muted small mt">きょう せいかいした もんだい ${t} / ${goal}</div>
      <div class="bar warm mt"><i style="width:${Math.min(100, t / goal * 100)}%"></i></div>
    </div>
    <div class="streak">🔥<b>${st}</b>にち れんぞく</div>
  </div>
  <button class="today-btn ${doneToday ? 'done' : ''}" data-act="today">
    <span class="ic">${doneToday ? '💮' : '📅'}</span>
    <span>${doneToday ? 'きょうの れんしゅう できた！' : 'きょうの れんしゅう ▶'}<span class="sub">にがて ＋ ${focusDan()}のだん ＋ けいさん　${S.settings.qn}もん${doneToday ? '（もういちど できるよ）' : ''}</span></span>
  </button>
  ${installTip()}
  <div class="menu">
    <button class="m-as" data-act="as"><span class="ic">➕</span>たしざん・ひきざん<span class="sub">くりあがり・ひっさん</span></button>
    <button class="m-kuku" data-act="kuku"><span class="ic">✖️</span>九九（くく）<span class="sub">スタンプ ${stampCount()} / 27</span></button>
    <button class="m-shiki" data-act="shiki"><span class="ic">🧮</span>まぜた しき<span class="sub">＋ − × ÷ の じゅんばん</span></button>
    <button class="m-blank" data-act="blank"><span class="ic">🔍</span>□を もとめよう<span class="sub">かくれた かずを さがせ</span></button>
    <button class="m-m10" data-act="m10"><span class="ic">🧩</span>10を つくろう<span class="sub">かずの パズル</span></button>
    <button class="m-masu" data-act="masu"><span class="ic">💯</span>100ます けいさん<span class="sub">はやく せいかくに！</span></button>
    <button class="m-ta" data-act="ta"><span class="ic">⏱️</span>1ぷん チャレンジ<span class="sub">きのうの じぶんに かとう</span></button>
    <button class="m-div ${dOpen ? '' : 'locked'}" data-act="div"><span class="ic">${dOpen ? '➗' : '🔒'}</span>わりざん<span class="sub">${dOpen ? '3年生の さきどり' : '九九 バラバラ ぜんぶ ごうかくで ひらく'}</span></button>
    <button class="m-weak" data-act="weak"><span class="ic">🔁</span>にがて<span class="sub">${wk ? `にがてな もんだい ${wk}こ` : 'まちがえた もんだいを もういちど'}</span>${wk ? `<span class="badge">${wk}</span>` : ''}</button>
    <button class="m-rec" data-act="rec"><span class="ic">🏆</span>がんばり きろく<span class="sub">カレンダー・ベスト</span></button>
    <button class="m-set" data-act="set"><span class="ic">⚙️</span>せってい<span class="sub">おうちの方へ</span></button>
  </div>`);
  on({
    today: () => todayDrill(),
    as: () => asHome(),
    kuku: () => kukuHome(),
    shiki: () => shikiHome(),
    blank: () => blankHome(),
    m10: () => m10Home(),
    masu: () => masuHome(),
    ta: () => taHome(),
    div: () => dOpen ? divHome() : toast('九九の「バラバラ」スタンプを 9こ あつめると ひらくよ！'),
    weak: () => weakHome(),
    rec: () => records(),
    set: () => settings(),
    tipclose: () => { try { localStorage.setItem('keisan-tip-closed', '1'); } catch (e) { /* */ } home(); },
  });
}
/* iPad / iPhone の Safari で ひらいている ときだけ「ホーム画面に追加」を あんない */
function installTip() {
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  let closed = false;
  try { closed = localStorage.getItem('keisan-tip-closed') === '1'; } catch (e) { /* */ }
  if (!ios || standalone || closed) return '';
  return `<div class="card install-tip"><img src="icons/icon-120.png" alt="" width="60" height="60">
    <div><b>ホーム画面に アイコンを ついか しよう！</b>
    <div class="small">Safari の <span class="share-ic">⬆︎</span>（きょうゆう）→「ホーム画面に追加」<br><span class="vi">Bấm nút Chia sẻ ⬆︎ của Safari → "Thêm vào MH chính". Mở bằng icon thì tiến độ được giữ lâu dài.</span></div></div>
    <button class="icon-btn" data-act="tipclose" aria-label="とじる">✕</button></div>`;
}

/* ============ れんしゅう（もんだいを とく がめん） ============
 * cfg = { title, kind, back, done(res),
 *         list: [もんだい]  または  gen: () => もんだい と n,
 *         time: びょう（1ぷんチャレンジ）, limit: びょう（ごうかくテストの めやす）,
 *         layout: 'h' | 'v'（ひっさん）, retry: まちがえたら さいごに もういちど,
 *         test: ごうかくテスト, say: 九九を よみあげる, countdown: 3・2・1 }
 */
function drill(cfg) {
  const timed = !!cfg.time;
  const queue = [];
  if (cfg.list) queue.push(...cfg.list);
  else if (!timed) {
    for (let i = 0; i < cfg.n; i++) {
      let p, tries = 0;
      do { p = cfg.gen(); } while (queue.some(q => q.key === p.key) && ++tries < 12);
      queue.push(p);
    }
  }
  const st = { idx: 0, ok: 0, ng: 0, done: 0, solved: 0, wrong: [], combo: 0, maxCombo: 0, t0: 0, tq: 0, lock: true, f: ['', ''], cur: 0, carry: {}, strike: {}, retried: {}, finished: false, v: false };
  let p = null, timerId = 0;
  const myId = screenId + 1;

  screen(cfg.title, () => {
    if (st.finished || st.done === 0 || confirm('とちゅうで やめますか？')) cfg.back();
  }, `
  <div class="drill">
    <div class="dtop">
      <div class="dinfo"><span id="dcount"></span><span class="combo" id="dcombo"></span><span class="grow"></span><span class="time" id="dtime">⏱ 0.0</span></div>
      <div class="bar"><i id="dbar" style="width:0%"></i></div>
    </div>
    <div class="dq-wrap" id="dqw">
      <div id="dq"></div>
      <div class="dfb" id="dfb"></div>
      <div class="mark" id="mark"></div>
    </div>
    ${PAD_HTML}
  </div>`);

  on({
    focus: i => { if (!st.lock && p && p.rem != null) { st.cur = +i; renderQ(); } },
    carry: c => { st.carry[c] = st.carry[c] ? '' : (p.op === '+' ? '1' : '10'); renderQ(); },
    strike: c => { st.strike[c] = !st.strike[c]; renderQ(); },
    hint: () => { if (!st.lock && p && (p.expr || p.blank)) { st.hint = !st.hint; renderQ(); } },
  });
  bindPad(key);

  function renderQ() {
    $('#dq').innerHTML = st.v ? hissanHtml() : hqHtml();
  }
  function hqHtml(markNg) {
    const box = (v, i) => `<span class="abox ${st.cur === i && !st.lock ? 'cur' : ''} ${markNg ? 'ng' : ''}" data-act="focus" data-arg="${i}">${esc(v)}</span>`;
    if (p.blank) {
      const h = p.lines[0];
      return `<div class="hq shiki"><span class="ex">${exprHtml(p.t).replace('□', box(st.f[0], 0))}</span><span class="op">=</span><span>${p.rhs}</span></div>
        ${markNg ? '' : st.hint
    ? `<button class="hint-btn on" data-act="hint">💡 ${h.val == null ? 'さきに けいさん しよう' : 'ぎゃくの けいさん'}：${exprHtml(h.lhs)} = ${exprHtml(h.rhs)}</button>`
    : '<button class="hint-btn" data-act="hint">💡 ヒント</button>'}`;
    }
    if (p.expr) {
      return `<div class="hq shiki"><span class="ex" data-act="hint">${exprHtml(p.expr, st.hint && !markNg ? p.steps[0].k : -1)}</span><span class="op">=</span>${box(st.f[0], 0)}</div>
        ${markNg ? '' : `<button class="hint-btn ${st.hint ? 'on' : ''}" data-act="hint">💡 ${st.hint ? 'ここから けいさん！' : 'どこから けいさん する？'}</button>`}`;
    }
    return `<div class="hq"><span>${p.a}</span><span class="op">${p.op}</span><span>${p.b}</span><span class="op">=</span>${box(st.f[0], 0)}${p.rem != null ? `<span class="amari">あまり</span>${box(st.f[1], 1)}` : ''}</div>`;
  }
  function hissanHtml(markNg) {
    const A = String(p.a), B = String(p.b), R = String(p.ans);
    const W = Math.max(A.length, B.length, R.length);
    const padL = s => Array(W - s.length).fill('').concat([...s]);
    let h = `<div class="hissan" style="grid-template-columns:repeat(${W + 1},auto)">`;
    h += '<div class="hc"></div>';
    for (let i = 0; i < W; i++) {
      const c = W - 1 - i;
      // たしざん：くりあがりは 十のくらい より 上 ／ ひきざん：くりさがりの「10」は いちばん 左 より 下
      const memo = p.op === '+' ? c >= 1 : c <= W - 2;
      h += memo ? `<button class="hc carry" data-act="carry" data-arg="${c}">${st.carry[c] || ''}</button>` : '<div class="hc"></div>';
    }
    h += '<div class="hc"></div>';
    padL(A).forEach((d, i) => { const c = W - 1 - i; h += d && p.op === '−' ? `<button class="hc dig ${st.strike[c] ? 'strike' : ''}" data-act="strike" data-arg="${c}">${d}</button>` : `<div class="hc dig">${d}</div>`; });
    h += `<div class="hc op">${p.op === '−' ? '−' : '+'}</div>`;
    padL(B).forEach(d => { h += `<div class="hc dig">${d}</div>`; });
    h += `<div class="hline" style="grid-column:1 / span ${W + 1}"></div>`;
    h += '<div class="hc"></div>';
    for (let i = 0; i < W; i++) {
      const c = W - 1 - i;     // 右から c ばんめ
      h += `<div class="hc ans ${!st.lock && c === st.f[0].length ? 'cur' : ''} ${markNg ? 'ng' : ''}">${st.f[0][c] || ''}</div>`;
    }
    return h + `</div><div class="hhelp">いちの くらいから じゅんに いれよう（→ ← の じゅん）。<br>うえの □ を タップすると くりあがり・くりさがりの メモが かけるよ</div>`;
  }
  function updateTop() {
    if (timed) {
      $('#dcount').textContent = `⭕ ${st.ok}もん`;
    } else {
      $('#dcount').textContent = `${Math.min(st.idx + 1, queue.length)} / ${queue.length}`;
      $('#dbar').style.width = `${st.idx / queue.length * 100}%`;
    }
    $('#dcombo').textContent = st.combo >= 3 ? `🔥${st.combo}` : '';
  }
  function tick() {
    if (st.finished || !st.t0) return;
    const el = performance.now() - st.t0;
    const t = $('#dtime');
    if (timed) {
      const left = Math.max(0, cfg.time * 1000 - el);
      t.textContent = `⏱ ${Math.ceil(left / 1000)}`;
      $('#dbar').style.width = `${left / (cfg.time * 10)}%`;
      if (left <= 0) finish();
    } else {
      t.textContent = cfg.limit ? `⏱ ${sec(el)} / ${cfg.limit}` : `⏱ ${sec(el)}`;
      if (cfg.limit) t.classList.toggle('over', el > cfg.limit * 1000);
    }
  }
  function next() {
    if (st.finished) return;
    if (timed) {
      let q, tries = 0;
      do { q = cfg.gen(); } while (p && q.key === p.key && ++tries < 8);
      p = q;
    } else {
      if (st.idx >= queue.length) return finish();
      p = queue[st.idx];
    }
    st.f = ['', '']; st.cur = 0; st.carry = {}; st.strike = {}; st.hint = false;
    st.v = cfg.layout === 'v' && (p.op === '+' || p.op === '−') && Math.max(p.a, p.b) >= 10;
    st.lock = false;
    renderQ(); updateTop();
    st.tq = performance.now();
  }
  function want(i) { return String(i === 0 ? p.ans : p.rem).length; }
  function key(k) {
    if (st.lock || !p) return;
    if (k === 'ok') return answer();
    if (k === 'del') {
      if (!st.f[st.cur] && st.cur === 1) st.cur = 0;
      st.f[st.cur] = st.f[st.cur].slice(0, -1);
      return renderQ();
    }
    if (st.f[st.cur].length >= 4) return;
    st.f[st.cur] += k;
    sfx('key');
    renderQ();
    if (st.cur === 0 && p.rem != null && st.f[0].length >= want(0)) { st.cur = 1; renderQ(); }
    if (S.settings.auto && st.f[0].length === want(0) && (p.rem == null || st.f[1].length === want(1))) answer();
  }
  async function answer() {
    if (st.lock || !p) return;
    if (!st.f[0]) return;
    if (p.rem != null && !st.f[1]) { st.cur = 1; return renderQ(); }
    st.lock = true;
    const v0 = +(st.v ? [...st.f[0]].reverse().join('') : st.f[0]);
    const ok = v0 === p.ans && (p.rem == null || +st.f[1] === p.rem);
    const ms = performance.now() - st.tq;
    const q = p;
    if (!q.retry) { st.done++; ok ? st.ok++ : st.ng++; }
    if (ok) st.solved++;
    record(q, ok, ms);
    const mark = $('#mark');
    mark.className = 'mark'; void mark.offsetWidth;
    if (ok) {
      st.combo++; st.maxCombo = Math.max(st.maxCombo, st.combo);
      mark.textContent = '○'; mark.classList.add('ok');
      sfx('ok');
      if (q.op === '×' && q.a <= 9 && q.b <= 9) {
        $('#dfb').innerHTML = `${qText(q)} = ${q.ans}<span class="yomi">${kukuYomi(q.a, q.b)}</span>`;
        if (cfg.say && S.settings.readAns && !timed) kukuSay(q.a, q.b);
      } else $('#dfb').innerHTML = '';
      st.idx++;
      return next();
    }
    // まちがい
    st.combo = 0;
    if (!q.retry && !st.wrong.some(w => w.key === q.key)) st.wrong.push(q);
    if (cfg.retry && !timed && !st.retried[q.key]) { st.retried[q.key] = 1; queue.push(Object.assign({}, q, { retry: true })); }
    mark.textContent = '×'; mark.classList.add('ng');
    sfx('ng');
    $('#dq').innerHTML = st.v ? hissanHtml(true) : hqHtml(true);
    let hint = '';
    if (q.op === '×' && q.a <= 9 && q.b <= 9) hint = `<span class="yomi">${kukuYomi(q.a, q.b)}</span>`;
    else if (q.op === '÷') hint = `<span class="yomi">${q.b} × ${q.ans} = ${q.b * q.ans}${q.rem != null ? `　${q.b * q.ans} + ${q.rem} = ${q.a}` : ''}</span>`;
    else if (q.expr) hint = stepsHtml(q);
    else if (q.blank) hint = blankStepsHtml(q);
    $('#dfb').innerHTML = `こたえは <span class="right">${ansText(q)}</span>${hint}`;
    if (q.op === '×' && !timed && !cfg.test && q.a <= 9 && q.b <= 9) kukuSay(q.a, q.b);
    // まぜた しきは とちゅうの しきを よむ じかんを ながめに
    const nStep = q.expr ? q.steps.length : q.blank ? q.lines.length + 1 : 0;
    await sleep(nStep ? (timed ? 1800 : 1400 + 1100 * nStep) : timed || cfg.test ? 1000 : 1600);
    if (myId !== screenId || st.finished) return;
    $('#dfb').innerHTML = '';
    st.idx++;
    next();
  }
  function finish() {
    if (st.finished) return;
    st.finished = true; st.lock = true;
    clearInterval(timerId);
    const ms = performance.now() - st.t0;
    addDay(st.solved);
    S.hist.push({ d: today(), k: cfg.kind, n: st.done, ok: st.ok, ms: Math.round(ms) });
    if (S.hist.length > 400) S.hist = S.hist.slice(-400);
    save();
    if (timed) sfx('end');
    cfg.done({ ok: st.ok, ng: st.ng, n: st.done, ms, wrong: st.wrong, maxCombo: st.maxCombo, solved: st.solved });
  }
  async function start() {
    if (cfg.countdown && !(await countdown($('#dqw')))) return;
    if (myId !== screenId) return;
    st.t0 = performance.now();
    timerId = setInterval(tick, 100);
    cleanup.push(() => clearInterval(timerId));
    next();
  }
  start();
}

/* ============ けっか ============ */
function result(res, o) {
  const perfect = res.n > 0 && res.ng === 0;
  const pct = res.n ? res.ok / res.n : 0;
  let gain = o.gain != null ? o.gain : 0;
  if (o.gain == null && res.n >= 5) { if (pct >= .8) gain++; if (perfect) gain++; }
  if (perfect && !o.head) sfx('fanfare');
  const msg = perfect ? 'ぜんぶ せいかい！すごい！' : pct >= .8 ? 'よく できました！' : pct >= .5 ? 'その ちょうし！' : 'つぎは もっと できるよ！';
  screen(o.title || 'けっか', o.back, `
  <div class="card result center">
    ${o.head || (perfect ? hanamaru() : `<div class="score">${res.ok}<small> / ${res.n}</small></div>`)}
    ${o.head ? '' : `<div class="big">${msg}</div>`}
    <div class="stats">⏱ ${sec(res.ms)}びょう${res.n ? `　・　1もん ${sec(res.ms / res.n)}びょう` : ''}${res.maxCombo >= 3 ? `　・　🔥 ${res.maxCombo}れんぞく` : ''}</div>
    ${o.extra || ''}
    ${gain ? `<div><span class="gain">⭐ +${gain}</span></div>` : ''}
    ${o.up ? `<div class="up-card"><div class="up-t">🚀 2かい つづけて よく できたね！</div>
      <div>つぎの レベル「<b>${esc(o.up.name)}</b>」に チャレンジ してみる？</div>
      <button class="btn orange big mt" data-act="up">🚀 チャレンジ！</button>
      <div class="muted small mt">まだ ここで れんしゅう しても いいよ</div></div>` : ''}
    ${res.wrong.length ? `<h3>まちがえた もんだい</h3><div class="chips center">${res.wrong.map(p => `<span class="chip ng">${chipText(p)}</span>`).join('')}</div>
      <p class="muted small">「にがて」に はいったよ。2かい つづけて せいかいすると きえるよ。</p>` : ''}
    <div class="row center mt2">
      ${o.again ? '<button class="btn primary big" data-act="again">🔁 もういちど</button>' : ''}
      ${o.nextBtn || ''}
      <button class="btn big" data-act="back">もどる</button>
    </div>
  </div>`);
  addStars(gain);
  if (o.up) sfx('fanfare');
  on(Object.assign({ again: () => o.again(), back: () => o.back(), up: () => o.up && o.up.go() }, o.acts || {}));
}
/* chain の なかで id の つぎの レベル。よく できて いたら { name, go } を かえす */
function nextUp(key, chain, id, good, go) {
  const i = chain.findIndex(x => x.id === id), nx = chain[i + 1];
  if (i < 0 || !nx || nx.id === 'my') return null;
  return upCheck(key, good) ? { name: nx.name, go: () => go(nx) } : null;
}

/* ============ きょうの れんしゅう ============ */
function todayDrill() {
  const qn = S.settings.qn, seen = new Set(), list = [];
  const add = p => { if (p && !seen.has(p.key)) { seen.add(p.key); list.push(p); } };
  weakList().slice(0, Math.ceil(qn * .4)).forEach(k => add(parseKey(k)));
  const d = focusDan();
  shuffle(range(1, 9)).slice(0, Math.ceil(qn * .4)).forEach(b => add(mk(d, '×', b)));
  // □を もとめよう を やった ことが あれば まいにち 1もん（なれる ため）
  if (S.hist.some(h => h.k.startsWith('blank-'))) add(genBlank((S.last.blank || {}).lv || 'b20'));
  let guard = 0;
  while (list.length < qn && guard++ < 100) add(pick([() => GEN.s20('mix'), () => GEN.d21('mix'), () => GEN.d22('mix'), GEN.kuku29])());
  drill({
    title: 'きょうの れんしゅう', kind: 'today', list: shuffle(list).slice(0, qn), retry: true, say: true,
    back: home, done: res => result(res, { back: home, again: todayDrill }),
  });
}

/* ============ たしざん・ひきざん ============ */
function asHome() {
  const L = Object.assign({ lv: 's20', op: 'mix', v: false }, S.last.as || {});
  const lv = AS_LEVELS.find(x => x.id === L.lv) || AS_LEVELS[1];
  const count = id => S.hist.filter(h => h.k === `as-${id}`).length;
  screen('たしざん・ひきざん', home, `
  <div class="card">
    <h2>どの もんだいに する？</h2>
    <div class="lv-list">${AS_LEVELS.map(l => `<button class="lv ${l.id === lv.id ? 'on' : ''}" data-act="lv" data-arg="${l.id}"><b>${l.name}</b><span class="ex">${l.ex}</span><span class="mst">${count(l.id) ? `✔ ${count(l.id)}かい` : ''}</span></button>`).join('')}</div>
    <h3>しき</h3>
    <div class="chips">${[['add', 'たしざん ＋'], ['sub', 'ひきざん −'], ['mix', 'まぜる ＋−']].map(([k, n]) => `<button class="chip ${L.op === k ? 'on' : ''}" data-act="op" data-arg="${k}">${n}</button>`).join('')}</div>
    ${lv.hissan ? `<h3>かきかた</h3>
    <div class="chips"><button class="chip ${!L.v ? 'on' : ''}" data-act="v" data-arg="0">よこ（あんざん）</button><button class="chip ${L.v ? 'on' : ''}" data-act="v" data-arg="1">ひっさん（たて）</button></div>` : ''}
    <div class="row center mt2"><button class="btn primary big" data-act="go">スタート ▶（${S.settings.qn}もん）</button></div>
  </div>`);
  const set = (k, v) => { S.last.as = Object.assign(L, { [k]: v }); save(); asHome(); };
  on({
    lv: id => set('lv', id),
    op: k => set('op', k),
    v: x => set('v', x === '1'),
    go: () => asDrill(lv.id, L.op, lv.hissan && L.v),
  });
}
function asDrill(id, op, vert) {
  const lv = AS_LEVELS.find(x => x.id === id);
  drill({
    title: lv.name, kind: `as-${id}`, gen: () => GEN[id](op), n: S.settings.qn, layout: vert ? 'v' : 'h', retry: true,
    back: asHome,
    done: res => result(res, {
      back: asHome, again: () => asDrill(id, op, vert),
      up: nextUp(`as-${id}`, AS_LEVELS, id, goodRun(res, lv.fast * (vert ? 2 : 1)), nx => {
        S.last.as = Object.assign(S.last.as || {}, { lv: nx.id }); save();
        asDrill(nx.id, op, !!nx.hissan && vert);
      }),
    }),
  });
}

/* ============ まぜた しき ============ */
function shikiHome() {
  const L = Object.assign({ c: 'pm3' }, S.last.shiki || {});
  const c = SHIKI_COURSES.find(x => x.id === L.c) || SHIKI_COURSES[0];
  const my = Object.assign({}, SHIKI_MY, L.my || {});
  const o = c.o || my;
  const count = id => S.hist.filter(h => h.k === `shiki-${id}`).length;
  const samples = [];
  for (let g = 0; samples.length < 3 && g < 30; g++) { const p = genExpr(o); if (!samples.some(s => s.key === p.key)) samples.push(p); }
  const chips = (act, cur, opts) => `<div class="chips">${opts.map(([v, n]) => `<button class="chip ${String(cur) === String(v) ? 'on' : ''}" data-act="${act}" data-arg="${v}">${n}</button>`).join('')}</div>`;
  const ex = mkExpr(tokenize('20−(3+2)×2'));
  screen('まぜた しき', home, `
  <div class="card">
    <h2>どの もんだいに する？</h2>
    <div class="lv-list">${SHIKI_COURSES.map(x => `<button class="lv ${x.id === c.id ? 'on' : ''}" data-act="c" data-arg="${x.id}"><b>${x.name}</b><span class="ex">${x.ex}</span><span class="mst">${x.g ? `<span class="grade">${x.g}</span>` : '✏️'}${count(x.id) ? `<br>✔ ${count(x.id)}かい` : ''}</span></button>`).join('')}</div>
    ${c.id === 'my' ? `<div class="my-box">
      <h3>つかう けいさん（いくつでも）</h3>
      <div class="chips">${['+', '−', '×', '÷'].map(x => `<button class="chip opc ${my.ops.includes(x) ? 'on' : ''}" data-act="mop" data-arg="${x}">${x}</button>`).join('')}</div>
      <h3>( ) かっこ</h3>${chips('mp', my.paren, [['no', 'なし'], ['yes', 'あり'], ['mix', 'まぜる']])}
      <h3>かずの かず</h3>${chips('mn', my.n, [[3, '3つ'], [4, '4つ']])}
      <h3>かずの おおきさ</h3>${chips('ms', my.size, [['s', 'ちいさい（九九・20まで）'], ['l', 'おおきい（2けた）']])}
    </div>` : ''}
    <h3>たとえば こんな もんだい</h3>
    <div class="samples">${samples.map(p => `<div>${exprHtml(p.expr)} = <b class="q">?</b></div>`).join('')}</div>
    <button class="btn sm ghost mt" data-act="re">🎲 ほかの もんだい</button>
    <div class="row center mt2">
      <button class="btn primary big" data-act="go">スタート ▶（${S.settings.qn}もん）</button>
      <button class="btn big" data-act="print">🖨 プリント</button>
    </div>
    <p class="vi mt">🖨 プリント: tạo phiếu 20 bài theo lựa chọn hiện tại để in ra giấy (trang 2 là đáp án kèm cách giải). Mỗi lần bấm là một đề mới.</p>
  </div>
  <div class="card mt">
    <h2>けいさんの じゅんじょ</h2>
    <ol class="rule-list">
      <li><b>( )</b> の なかを さきに</li>
      <li><b>× ÷</b> を <b>＋ −</b> より さきに</li>
      <li>おなじ なかまは <b>ひだりから</b> じゅんに</li>
    </ol>
    <div class="rule-ex">${stepsHtml(ex)}</div>
    <p class="vi">Thứ tự thực hiện phép tính: trong ngoặc trước → nhân chia trước, cộng trừ sau → cùng loại thì tính từ trái sang phải. Ở Nhật, ( ) với cộng trừ học ở lớp 2, nhân chia trộn với cộng trừ học ở lớp 3–4.
    Trong lúc làm, bé bấm 💡 để thấy chỗ cần tính trước (gạch chân vàng). Khi bé làm sai, app hiện từng bước giải như trên.</p>
  </div>`);
  const set = (k, v) => { S.last.shiki = Object.assign(L, { [k]: v }); save(); shikiHome(); };
  const setMy = (k, v) => set('my', Object.assign(my, { [k]: v }));
  on({
    c: id => set('c', id),
    mop: x => {
      const ops = ['+', '−', '×', '÷'].filter(y => y === x ? !my.ops.includes(y) : my.ops.includes(y)).join('');
      if (!ops) return toast('けいさんを 1つは えらんでね');
      setMy('ops', ops);
    },
    mp: v => setMy('paren', v),
    mn: v => setMy('n', +v),
    ms: v => setMy('size', v),
    re: () => shikiHome(),
    go: () => shikiDrill(c.id, o),
    print: () => shikiPrint(o, c.id === 'my' ? `${my.ops.split('').join(' ')}${my.paren === 'no' ? '' : '　( )'}` : c.name),
  });
}
function shikiDrill(id, o) {
  const c = SHIKI_COURSES.find(x => x.id === id);
  drill({
    title: c.name, kind: `shiki-${id}`, gen: () => genExpr(o), n: S.settings.qn, retry: true,
    back: shikiHome,
    done: res => result(res, {
      back: shikiHome, again: () => shikiDrill(id, o),
      up: c.fast ? nextUp(`shiki-${id}`, SHIKI_COURSES, id, goodRun(res, c.fast), nx => {
        S.last.shiki = Object.assign(S.last.shiki || {}, { c: nx.id }); save();
        shikiDrill(nx.id, nx.o);
      }) : null,
    }),
  });
}
/* プリント：1まいめ もんだい、2まいめ こたえ（とちゅうの しきつき） */
function shikiPrint(o, name) {
  const list = [];
  for (let g = 0; list.length < 20 && g < 400; g++) { const p = genExpr(o); if (!list.some(q => q.key === p.key)) list.push(p); }
  let el = $('#print');
  if (!el) { el = document.createElement('div'); el.id = 'print'; document.body.appendChild(el); }
  const num = i => String.fromCharCode(0x2460 + i);   // ①〜⑳
  const d = new Date();
  el.innerHTML = `
  <section class="pp">
    <h1>けいさん プリント <small>${esc(name)}</small></h1>
    <div class="pmeta"><span>${d.getMonth() + 1}がつ ${d.getDate()}にち</span><span>なまえ＿＿＿＿＿＿＿＿＿</span><span class="pscore">／${list.length}</span></div>
    <div class="prule">けいさんの じゅんじょ：① ( ) の なか → ② × ÷ → ③ ＋ −（ひだりから）</div>
    <ol class="plist">${list.map((p, i) => `<li><span class="pn">${num(i)}</span>${exprHtml(p.expr)} =</li>`).join('')}</ol>
  </section>
  <section class="pp">
    <h1>こたえ <small>${esc(name)}</small></h1>
    <ol class="pans">${list.map((p, i) => `<li><span class="pn">${num(i)}</span>${p.steps.map((s, j) => `${j ? '= ' : ''}${exprHtml(s.t, s.k)}`).join(' ')} = <b>${p.ans}</b></li>`).join('')}</ol>
  </section>`;
  setTimeout(() => window.print(), 50);
}

/* ============ □を もとめよう ============ */
function blankHome() {
  const L = Object.assign({ lv: 'b20' }, S.last.blank || {});
  const lv = BLANK_LEVELS.find(x => x.id === L.lv) || BLANK_LEVELS[0];
  const count = id => S.hist.filter(h => h.k === `blank-${id}`).length;
  const samples = [];
  for (let g = 0; samples.length < 3 && g < 30; g++) { const p = genBlank(lv.id); if (!samples.some(s => s.key === p.key)) samples.push(p); }
  screen('□を もとめよう', home, `
  <div class="card">
    <h2>□ に はいる かずは なにかな？</h2>
    <div class="lv-list">${BLANK_LEVELS.map(x => `<button class="lv ${x.id === lv.id ? 'on' : ''}" data-act="lv" data-arg="${x.id}"><b>${x.name}</b><span class="ex">${x.ex}</span><span class="mst"><span class="grade">${x.g}</span>${count(x.id) ? `<br>✔ ${count(x.id)}かい` : ''}</span></button>`).join('')}</div>
    <h3>たとえば こんな もんだい</h3>
    <div class="samples">${samples.map(p => `<div>${exprHtml(p.t)} = ${p.rhs}</div>`).join('')}</div>
    <div class="row center mt2"><button class="btn primary big" data-act="go">スタート ▶（${S.settings.qn}もん）</button></div>
  </div>
  <div class="card mt">
    <h2>□ の もとめかた</h2>
    <ul class="rule-list">
      <li>＋ の □ は <b>ひきざん</b> で もとめる</li>
      <li>− の □ は <b>たしざん</b> か <b>ひきざん</b> で</li>
      <li>× の □ は <b>わりざん</b>（九九を ぎゃくに）で</li>
      <li>さいごに □ に いれて <b>たしかめ</b> よう！</li>
    </ul>
    <div class="rule-ex">${blankStepsHtml(mkBlank(tokenize('(□+2)×3'), 21))}</div>
    <p class="vi">Tìm số trong ô □ = nghĩ ngược lại (phép tính ngược): ô □ trong phép cộng thì tìm bằng phép trừ, trong phép nhân thì tìm bằng phép chia… Đây là nền tảng cho phép chia và cho cách giải phương trình sau này.
    Bấm 💡 để xem phép tính ngược cần làm. Khi bé sai, app hiện từng bước và bước "たしかめ" (thử lại).</p>
  </div>`);
  on({ lv: id => { S.last.blank = { lv: id }; save(); blankHome(); }, go: () => blankDrill(lv.id) });
}
function blankDrill(id) {
  const lv = BLANK_LEVELS.find(x => x.id === id);
  drill({
    title: `□ ${lv.name}`, kind: `blank-${id}`, gen: () => genBlank(id), n: S.settings.qn, retry: true,
    back: blankHome,
    done: res => result(res, {
      back: blankHome, again: () => blankDrill(id),
      up: nextUp(`blank-${id}`, BLANK_LEVELS, id, goodRun(res, lv.fast), nx => { S.last.blank = { lv: nx.id }; save(); blankDrill(nx.id); }),
    }),
  });
}

/* ============ 10を つくろう ============ */
const M10_N = 5;
function m10Home() {
  const L = Object.assign({ lv: 'm3' }, S.last.m10 || {});
  const lv = M10_LEVELS.find(x => x.id === L.lv) || M10_LEVELS[0];
  const solved = id => S.hist.filter(h => h.k === `m10-${id}`).reduce((s, h) => s + h.ok, 0);
  screen('10を つくろう', home, `
  <div class="card">
    <h2>かずを ぜんぶ つかって 10 を つくろう！</h2>
    <p class="muted small">カードと きごう（＋ − × ÷ ( )）を タップして しきを つくるよ。こたえは いくつも あるよ。</p>
    <div class="lv-list">${M10_LEVELS.map(x => `<button class="lv ${x.id === lv.id ? 'on' : ''}" data-act="lv" data-arg="${x.id}"><b>${x.name}</b><span class="ex">${x.ex}</span><span class="mst"><span class="grade">${x.g}</span>${solved(x.id) ? `<br>🧩 ${solved(x.id)}` : ''}</span></button>`).join('')}</div>
    <div class="row center mt2"><button class="btn primary big" data-act="go">スタート ▶（${M10_N}もん）</button></div>
    <p class="vi mt">"Tạo số 10" (切符の数字遊び) là trò chơi rất phổ biến ở Nhật: dùng tất cả các số đã cho, mỗi số đúng 1 lần, cùng ＋ − × ÷ và ngoặc để ra 10.
    Bé tập thử nhiều cách, áp dụng thứ tự tính và rèn tư duy linh hoạt. App chấp nhận mọi cách đúng. 💡 gợi ý bước đầu tiên, 👀 xem một đáp án (câu đó không tính điểm).</p>
  </div>`);
  on({ lv: id => { S.last.m10 = { lv: id }; save(); m10Home(); }, go: () => m10Run(lv.id) });
}
function m10Run(id) {
  const st = { i: 0, ok: 0, t0: performance.now(), toks: [], used: [], lock: false, puz: null, sol: null, prev: '' };
  const back = () => { if ((st.i === 0 && !st.toks.length) || confirm('とちゅうで やめますか？')) m10Home(); };
  screen('10を つくろう', back, `
  <div class="m10">
    <div class="dinfo"><span id="mcount"></span><span class="grow"></span><span class="time" id="mtime">⏱ 0</span></div>
    <div class="dq-wrap m10-disp" id="mdisp">
      <div class="m10-goal">🎯 <b>10</b> を つくろう</div>
      <div id="mexpr" class="m10-expr"></div><div id="mval" class="m10-val"></div>
      <div class="dfb" id="mfb"></div><div class="mark" id="mark"></div>
    </div>
    <div class="m10-cards" id="mcards"></div>
    <div class="m10-ops">${['+', '−', '×', '÷', '(', ')'].map(o => `<button class="k" data-act="op" data-arg="${o}">${o}</button>`).join('')}<button class="k del" data-act="del" aria-label="けす">⌫</button><button class="k clr" data-act="clr">クリア</button></div>
    <div class="row center"><button class="btn sm ghost" data-act="hint">💡 ヒント</button><button class="btn sm ghost" data-act="show">👀 こたえを みる</button></div>
  </div>`);
  const last = () => st.toks.length ? st.toks[st.toks.length - 1].x : '';
  const numEnd = () => /^\d+$/.test(last()) || last() === ')';
  function newPuzzle() {
    let pz, g = 0;
    do { pz = genM10(id); } while (pz.nums.slice().sort().join() === st.prev && ++g < 5);
    st.prev = pz.nums.slice().sort().join();
    st.puz = pz; st.toks = []; st.used = pz.nums.map(() => false); st.lock = false;
    const pm = pz.sols.filter(s => astOps(s).every(o => o === '+' || o === '−'));
    const pool = id === 'm4e' && pm.length ? pm : pz.sols;   // ＋− の レベルは ＋− の こたえを みせる
    st.sol = pool.slice().sort((a, b) => astTokens(a).length - astTokens(b).length)[0];
    $('#mfb').innerHTML = '';
    draw();
  }
  function draw() {
    $('#mcount').textContent = `${st.i + 1} / ${M10_N}`;
    $('#mcards').innerHTML = st.puz.nums.map((n, i) => `<button class="m10-card ${st.used[i] ? 'used' : ''}" data-act="card" data-arg="${i}">${n}</button>`).join('');
    const t = st.toks.map(x => x.x);
    $('#mexpr').innerHTML = t.length ? exprHtml(t) : '<span class="muted m10-ph">カードを タップしてね</span>';
    const q = t.length ? evalQ(parseAst(t)) : null;
    const all = st.used.every(Boolean), v = $('#mval');
    v.className = 'm10-val';
    if (!q) v.textContent = '';
    else if (q[1] !== 1 || q[0] < 0) v.textContent = '= ？';
    else if (all && q[0] !== 10) { v.textContent = `= ${q[0]}　おしい！ ちがう しきも ためしてね`; v.classList.add('near'); }
    else v.textContent = `= ${q[0]}`;
    if (all && q && q[0] === 10 && q[1] === 1 && !st.lock) success(t);
  }
  function shake() { const e = $('#mexpr'); e.classList.remove('shake'); void e.offsetWidth; e.classList.add('shake'); }
  function push(x, card) { st.toks.push({ x, card }); sfx('key'); draw(); }
  function success(t) {
    st.lock = true; st.ok++;
    const mark = $('#mark'); mark.className = 'mark'; void mark.offsetWidth; mark.textContent = '○'; mark.classList.add('ok');
    sfx('ok');
    $('#mfb').innerHTML = `できた！ <span class="right">${exprText(t)} = 10</span>`;
    const my = screenId;
    setTimeout(() => { if (my === screenId) next(); }, 1600);
  }
  function next() { st.i++; if (st.i >= M10_N) finish(); else newPuzzle(); }
  function finish() {
    const ms = performance.now() - st.t0;
    addDay(st.ok);
    S.hist.push({ d: today(), k: `m10-${id}`, n: M10_N, ok: st.ok, ms: Math.round(ms) });
    if (S.hist.length > 400) S.hist = S.hist.slice(-400);
    save();
    result({ ok: st.ok, ng: M10_N - st.ok, n: M10_N, ms, wrong: [], maxCombo: 0 }, {
      title: '10を つくろう', back: m10Home, again: () => m10Run(id),
      head: `${st.ok === M10_N ? hanamaru(140) : `<div class="score">${st.ok}<small> / ${M10_N}</small></div>`}
        <div class="big">${st.ok === M10_N ? 'ぜんぶ できた！ すごい！' : st.ok >= 3 ? 'よく かんがえたね！' : 'かんがえる ちからが ついてくるよ！'}</div>`,
      up: nextUp(`m10-${id}`, M10_LEVELS, id, st.ok >= M10_N - 1, nx => { S.last.m10 = { lv: nx.id }; save(); m10Run(nx.id); }),
    });
  }
  const acts = {
    card: i => {
      i = +i;
      if (st.lock || st.used[i]) return;
      if (numEnd()) return shake();
      st.used[i] = true; push(String(st.puz.nums[i]), i);
    },
    op: o => {
      if (st.lock) return;
      if (o === '(') return numEnd() ? shake() : push(o);
      if (o === ')') {
        const open = st.toks.filter(x => x.x === '(').length - st.toks.filter(x => x.x === ')').length;
        return open > 0 && numEnd() ? push(o) : shake();
      }
      return numEnd() ? push(o) : shake();
    },
    del: () => { if (st.lock) return; const t = st.toks.pop(); if (t && t.card != null) st.used[t.card] = false; draw(); },
    clr: () => { if (st.lock) return; st.toks = []; st.used = st.used.map(() => false); draw(); },
    hint: () => {
      if (st.lock) return;
      const f = m10First(st.sol);
      $('#mfb').innerHTML = `<span class="yomi">💡 まず <b>${exprText(astTokens(f))} = ${evalInt(f)}</b> を つくって みよう</span>`;
    },
    show: () => {
      if (st.lock) return;
      st.lock = true;
      const more = st.puz.sols.length - 1;
      $('#mfb').innerHTML = `こたえの れい：<span class="right">${exprText(astTokens(st.sol))} = 10</span>
        ${more > 0 ? `<span class="yomi">ほかにも ${more}こ あるよ</span>` : ''}
        <div><button class="btn primary mt" data-act="next">つぎへ ▶</button></div>`;
    },
    next: () => next(),
  };
  on(acts);
  const kd = e => {
    if (/^[1-9]$/.test(e.key)) { const i = st.puz.nums.findIndex((n, j) => n === +e.key && !st.used[j]); if (i >= 0) acts.card(i); }
    else if ({ '+': 1, '-': 1, '*': 1, x: 1, '/': 1, '(': 1, ')': 1 }[e.key]) acts.op({ '-': '−', '*': '×', x: '×', '/': '÷' }[e.key] || e.key);
    else if (e.key === 'Backspace') { e.preventDefault(); acts.del(); }
    else if (e.key === 'Escape') acts.clr();
  };
  document.addEventListener('keydown', kd);
  const tm = setInterval(() => { const t = $('#mtime'); if (t) t.textContent = `⏱ ${Math.floor((performance.now() - st.t0) / 1000)}`; }, 500);
  cleanup.push(() => { document.removeEventListener('keydown', kd); clearInterval(tm); });
  newPuzzle();
}

/* ============ 九九 ============ */
const stampHtml = (d, m, big) => `<span class="stp ${hasStamp(d, m) ? 'on' : ''} ${big ? 'big' : ''}">${hasStamp(d, m) ? '合格' : MODE_SHORT[m]}</span>`;
function kukuList(d, m) {
  const bs = range(1, 9);
  const order = m === 'gyaku' ? bs.reverse() : m === 'bara' ? shuffle(bs) : bs;
  return order.map(b => mk(d, '×', b));
}
function kukuHome() {
  const f = focusDan();
  screen('九九（くく）', home, `
  <p style="margin-top:0"><b>だんを えらんでね。</b> <span class="muted small">じゅん・ぎゃく・バラバラ の ごうかく スタンプを あつめよう！（${stampCount()} / 27）</span></p>
  <div class="dan-grid">${range(1, 9).map(d => `<button class="dan-card ${d === f && !hasStamp(d, 'bara') ? 'focus' : ''}" data-act="dan" data-arg="${d}">
    ${d === f && !hasStamp(d, 'bara') ? '<span class="next">つぎは これ！</span>' : ''}
    <div class="dn">${d}<small>のだん</small></div>
    <div class="stamps">${stampHtml(d, 'jun')}${stampHtml(d, 'gyaku')}${stampHtml(d, 'bara')}</div></button>`).join('')}</div>
  <div class="row center mt2">
    <button class="btn primary" data-act="mix">🎲 まぜて れんしゅう</button>
    <button class="btn" data-act="table">🔢 九九 ひょう</button>
  </div>
  <p class="vi mt">Ở trường Nhật, mỗi だん (bảng) phải đọc thuộc theo 3 kiểu: じゅん (xuôi ×1→×9), ぎゃく (ngược ×9→×1), バラバラ (lộn xộn).
  Bé làm "ごうかく テスト" đúng hết 9 câu trong thời gian quy định thì được đóng dấu 合格. Trường thường dạy theo thứ tự 5 → 2 → 3 → 4 → 6 → 7 → 8 → 9 → 1, app gợi ý theo thứ tự này.</p>`);
  on({ dan: d => danView(+d), mix: () => kukuMix(), table: () => kukuTable() });
}
function danView(d) {
  const L = LIMITS[S.settings.strict] || LIMITS.normal;
  const hideKey = 'kukuHide';
  const hide = !!S.last[hideKey];
  screen(`${d}のだん`, kukuHome, `
  <div class="dan-wrap">
    <div class="card">
      <div class="row" style="justify-content:space-between"><h2 style="margin:0">${d}のだん を おぼえよう</h2>
        <button class="btn sm ghost" data-act="hide">${hide ? '👀 こたえを みせる' : '🙈 こたえを かくす'}</button></div>
      <div class="yomi-list mt">${range(1, 9).map(b => `<button class="yrow ${hide ? 'hide' : ''}" data-act="say" data-arg="${b}" id="yr${b}">
        <span class="eq">${d} × ${b} = <b>${d * b}</b></span><span class="yo">${hide ? '' : kukuYomi(d, b)}</span><span>🔊</span></button>`).join('')}</div>
      <div class="row center mt"><button class="btn orange" data-act="all">🔊 ぜんぶ きく</button></div>
    </div>
    <div class="card">
      <h2>れんしゅう</h2>
      <div class="chips">${['jun', 'gyaku', 'bara'].map(m => `<button class="btn" data-act="prac" data-arg="${m}">${MODE_NAME[m]}</button>`).join('')}</div>
      <p class="muted small">まちがえても だいじょうぶ。こたえを よみあげて おしえてくれるよ。</p>
      <h2 class="mt2">ごうかく テスト</h2>
      <p class="muted small">9もん ぜんぶ せいかい ＆ じかん ないで スタンプ！</p>
      <div class="test-btns">${['jun', 'gyaku', 'bara'].map(m => `<button class="tbtn" data-act="test" data-arg="${m}">
        ${stampHtml(d, m)}<span>${MODE_NAME[m]} テスト<small>⏱ ${L[m]}びょう いない</small></span><span>▶</span></button>`).join('')}</div>
    </div>
  </div>`);
  const id = screenId;
  on({
    say: b => kukuSay(d, +b),
    hide: () => { S.last[hideKey] = !hide; save(); danView(d); },
    all: async () => {
      for (let b = 1; b <= 9; b++) {
        if (id !== screenId) return;
        $$('.yrow').forEach(r => r.classList.remove('playing'));
        const r = $(`#yr${b}`); if (r) r.classList.add('playing');
        await kukuSay(d, b);
        if (!S.settings.voice) await sleep(700);
      }
      if (id === screenId) $$('.yrow').forEach(r => r.classList.remove('playing'));
    },
    prac: m => kukuPractice(d, m),
    test: m => kukuTest(d, m),
  });
}
function kukuPractice(d, m) {
  drill({
    title: `${d}のだん（${MODE_NAME[m]}）`, kind: 'kuku', list: kukuList(d, m), retry: true, say: true,
    back: () => danView(d), done: res => result(res, { back: () => danView(d), again: () => kukuPractice(d, m) }),
  });
}
function kukuTest(d, m) {
  const lim = (LIMITS[S.settings.strict] || LIMITS.normal)[m];
  drill({
    title: `${d}のだん ${MODE_NAME[m]} テスト`, kind: 'kuku-test', list: kukuList(d, m), test: true, countdown: true, limit: lim,
    back: () => danView(d),
    done: res => {
      const pass = res.ng === 0 && res.n === 9 && res.ms <= lim * 1000;
      const first = pass && !hasStamp(d, m);
      if (pass) { S.stamps[d] = S.stamps[d] || {}; S.stamps[d][m] = S.stamps[d][m] || today(); save(); sfx('stamp'); }
      const why = res.ng ? `まちがいが ${res.ng}こ あったよ` : `じかんが ${sec(res.ms)}びょう（めやすは ${lim}びょう）`;
      result(res, {
        title: '九九 ごうかく テスト', back: () => danView(d), again: () => kukuTest(d, m), gain: first ? 3 : 0,
        head: pass
          ? `<div style="display:flex;justify-content:center"><span class="stp on big" style="width:120px;height:120px;font-size:30px">合格</span></div><div class="big">${d}のだん ${MODE_NAME[m]} ごうかく！🌸</div>`
          : `<div class="score">${res.ok}<small> / 9</small></div><div class="big">おしい！もういちど チャレンジ！</div><p class="muted">${why}</p>`,
        nextBtn: pass ? '' : `<button class="btn green big" data-act="prac">📖 れんしゅう する</button>`,
        acts: { prac: () => kukuPractice(d, m) },
      });
    },
  });
}
function kukuMix() {
  const sel = new Set(S.last.mix || [focusDan()]);
  const draw = () => {
    screen('まぜて れんしゅう', kukuHome, `
    <div class="card">
      <h2>どの だんを まぜる？</h2>
      <div class="chips">${range(1, 9).map(d => `<button class="chip ${sel.has(d) ? 'on' : ''}" data-act="t" data-arg="${d}">${d}のだん</button>`).join('')}</div>
      <div class="row mt"><button class="btn sm ghost" data-act="all">ぜんぶ</button><button class="btn sm ghost" data-act="none">ぜんぶ はずす</button></div>
      <p class="muted small">えらんだ だんの もんだいが バラバラに でるよ（さいだい 20もん）。</p>
      <div class="row center mt2"><button class="btn primary big" data-act="go" ${sel.size ? '' : 'disabled'}>スタート ▶</button></div>
    </div>`);
    on({
      t: d => { d = +d; sel.has(d) ? sel.delete(d) : sel.add(d); draw(); },
      all: () => { range(1, 9).forEach(d => sel.add(d)); draw(); },
      none: () => { sel.clear(); draw(); },
      go: () => { S.last.mix = [...sel]; save(); run(); },
    });
  };
  const run = () => {
    const all = shuffle([...sel].flatMap(d => range(1, 9).map(b => mk(d, '×', b)))).slice(0, 20);
    drill({ title: '九九 まぜて れんしゅう', kind: 'kuku', list: all, retry: true, say: true, back: kukuMix, done: res => result(res, { back: kukuMix, again: run }) });
  };
  draw();
}
function kukuTable() {
  let h = '<div class="kkc corner">×</div>' + range(1, 9).map(b => `<div class="kkc hd">${b}</div>`).join('');
  for (let a = 1; a <= 9; a++) {
    h += `<div class="kkc hd">${a}</div>`;
    for (let b = 1; b <= 9; b++) h += `<button class="kkc ${level(`${a}×${b}`)}" data-act="c" data-arg="${a},${b}">${a * b}</button>`;
  }
  const n = lv => range(1, 9).flatMap(a => range(1, 9).map(b => level(`${a}×${b}`))).filter(x => x.includes(lv)).length;
  screen('九九 ひょう', kukuHome, `
  <div class="card">
    <div class="legend"><span><i></i>まだ</span><span><i style="background:var(--yellow-bg)"></i>れんしゅう ちゅう</span><span><i style="background:var(--ok-bg)"></i>できた</span><span><i style="background:#bfeed6;border-color:var(--ok)"></i>はやく できた（${n('master')}）</span><span>🔴 にがて（${n('weak')}）</span></div>
    <div class="kktable">${h}</div>
    <p class="muted small center mt">マスを タップすると よみかたを きけるよ。</p>
    <p class="vi center">Ô xanh đậm = bé trả lời đúng 3 lần liên tiếp và nhanh (dưới 3 giây). Chấm đỏ = câu bé hay sai.</p>
  </div>`);
  on({ c: ab => { const [a, b] = ab.split(',').map(Number); toast(`${a} × ${b} = ${a * b}　${kukuYomi(a, b)}`); kukuSay(a, b); } });
}

/* ============ わりざん ============ */
function divHome() {
  screen('わりざん', home, `
  <div class="card">
    <h2>わりざん（3年生で ならうよ）</h2>
    <p>九九を ぎゃくに つかう けいさん だよ。<br><b style="font-size:22px">12 ÷ 3</b> は 「<b>3 × □ = 12</b>」の □ を さがそう！ → <b>4</b></p>
    <div class="lv-list mt">
      <button class="lv" data-act="go" data-arg="div"><b>わりきれる</b><span class="ex">12 ÷ 3 = 4</span></button>
      <button class="lv" data-act="go" data-arg="divr"><b>あまりの ある</b><span class="ex">14 ÷ 3 = 4 あまり 2</span></button>
    </div>
    <p class="vi mt">Phép chia học ở lớp 3. Mục này mở khi bé có đủ 9 dấu "バラバラ 合格" ở 九九, hoặc bố mẹ mở sớm trong せってい.</p>
  </div>`);
  on({ go: k => divDrill(k) });
}
function divDrill(k) {
  drill({
    title: k === 'div' ? 'わりざん' : 'あまりの ある わりざん', kind: k, gen: GEN[k], n: S.settings.qn, retry: true,
    back: divHome, done: res => result(res, { back: divHome, again: () => divDrill(k) }),
  });
}

/* ============ にがて ============ */
function weakHome() {
  const ws = weakList();
  screen('にがて', home, `
  <div class="card">
    ${ws.length ? `<h2>にがてな もんだい ${ws.length}こ</h2>
      <div class="chips">${ws.slice(0, 60).map(k => { const p = parseKey(k); return `<span class="chip ng">${qText(p)}</span>`; }).join('')}</div>
      <p class="muted small">2かい つづけて せいかいすると にがて から きえるよ。</p>
      <div class="row center mt2"><button class="btn primary big" data-act="go">にがてを やっつける ▶</button></div>`
    : `<div class="center"><div style="font-size:64px">🎉</div><h2>にがては ないよ！</h2><p class="muted">まちがえた もんだいは ここに あつまるよ。</p></div>`}
  </div>`);
  on({ go: () => weakDrill() });
}
function weakDrill() {
  const list = shuffle(weakList()).slice(0, 15).map(parseKey);
  drill({
    title: 'にがて', kind: 'weak', list, retry: true, say: true,
    back: weakHome, done: res => result(res, { back: weakHome, again: weakList().length ? weakDrill : null }),
  });
}

/* ============ 1ぷん チャレンジ ============ */
function taHome() {
  screen('1ぷん チャレンジ', home, `
  <div class="card">
    <h2>1ぷんで なんもん とけるかな？</h2>
    <p class="muted small">ライバルは きのうの じぶん！ まちがえても つづけて OK。</p>
    <div class="lv-list">${TA_KINDS.map(k => {
      const locked = k.lock && !divOpen(), pv = taPrev(k.id), td = (S.ta[k.id] || {})[today()];
      return `<button class="lv ${locked ? 'locked' : ''}" data-act="go" data-arg="${k.id}" ${locked ? 'style="opacity:.5"' : ''}>
        <b>${k.ic} ${k.name}${locked ? ' 🔒' : ''}</b>
        <span class="ex small">${pv ? `まえ ${pv.v}もん` : 'はじめて'}${td ? `・きょう ${td}もん` : ''}</span>
        <span class="mst">ベスト<br><b style="font-size:22px;color:var(--ink)">${taBest(k.id) || '-'}</b></span></button>`;
    }).join('')}</div>
  </div>`);
  on({ go: id => { const k = TA_KINDS.find(x => x.id === id); if (k.lock && !divOpen()) return toast('わりざんが ひらいたら できるよ！'); taRun(k); } });
}
function taRun(k) {
  const prevBest = taBest(k.id), pv = taPrev(k.id);
  drill({
    title: `1ぷん チャレンジ（${k.name}）`, kind: `ta-${k.id}`, gen: k.gen, time: TA_SEC, countdown: true,
    back: taHome,
    done: res => {
      const t = S.ta[k.id] = S.ta[k.id] || {};
      t[today()] = Math.max(t[today()] || 0, res.ok);
      save();
      const nb = res.ok > prevBest && res.ok > 0;
      const beatY = pv && res.ok > pv.v;
      if (nb) sfx('fanfare');
      result(res, {
        title: '1ぷん チャレンジ', back: taHome, again: () => taRun(k), gain: (nb ? 2 : 0) + (beatY ? 1 : 0) + (res.ok >= 10 ? 1 : 0),
        head: `<div class="score">${res.ok}<small> もん</small></div>
          <div class="big">${nb ? 'じこベスト こうしん！🏆' : beatY ? 'きのうの じぶんに かった！' : 'よく がんばったね！'}</div>
          ${nb && prevBest ? '<div><span class="newbest">NEW RECORD</span></div>' : ''}
          <div class="compare"><div><b>${res.ok}</b><span>こんかい</span></div><div><b>${pv ? pv.v : '-'}</b><span>${pv ? 'まえの ひ' : 'まえの ひ（なし）'}</span></div><div><b>${Math.max(prevBest, res.ok)}</b><span>ベスト</span></div></div>
          ${res.ng ? `<p class="muted">まちがい ${res.ng}こ</p>` : ''}`,
      });
    },
  });
}

/* ============ 100ます けいさん ============ */
function masuHome() {
  const L = Object.assign({ op: '+', size: 5 }, S.last.masu || {});
  const bk = `masu-${L.op}-${L.size}`, b = S.best[bk];
  screen('100ます けいさん', home, `
  <div class="card">
    <h2>100ます けいさん</h2>
    <p class="muted small">たての かずと よこの かずを けいさんして マスを うめよう。ぜんぶ うめたら まるつけ！</p>
    <h3>けいさん</h3>
    <div class="chips">${[['+', 'たしざん ＋'], ['−', 'ひきざん −'], ['×', 'かけざん ×']].map(([k, n]) => `<button class="chip ${L.op === k ? 'on' : ''}" data-act="op" data-arg="${k}">${n}</button>`).join('')}</div>
    <h3>ますの かず</h3>
    <div class="chips"><button class="chip ${L.size === 5 ? 'on' : ''}" data-act="size" data-arg="5">25ます（5×5）</button><button class="chip ${L.size === 10 ? 'on' : ''}" data-act="size" data-arg="10">100ます（10×10）</button></div>
    <div class="compare"><div><b>${b ? sec(b.ms) : '-'}</b><span>ベスト（びょう）</span></div></div>
    <div class="row center mt2"><button class="btn primary big" data-act="go">スタート ▶</button></div>
    <p class="vi mt">100ます計算 là bài luyện tốc độ rất phổ biến ở trường Nhật. Mới đầu cho bé làm 25ます, quen rồi lên 100ます. Kỷ lục chỉ tính khi bé làm đúng hết.</p>
  </div>`);
  const set = (k, v) => { S.last.masu = Object.assign(L, { [k]: v }); save(); masuHome(); };
  on({ op: k => set('op', k), size: n => set('size', +n), go: () => masuRun(L.op, L.size) });
}
function masuRun(op, size) {
  const top = shuffle(range(0, 9)).slice(0, size);
  const left = shuffle(op === '−' ? range(10, 19) : range(0, 9)).slice(0, size);
  const N = size * size;
  const prob = i => mk(left[Math.floor(i / size)], op, top[i % size]);
  const vals = Array(N).fill('');
  const st = { cur: 0, t0: 0, done: false, lock: true, fresh: false };
  const bk = `masu-${op}-${size}`;
  let timerId = 0;
  const back = () => { if (st.done || vals.every(v => !v) || confirm('とちゅうで やめますか？')) masuHome(); };
  screen(size === 10 ? '100ます けいさん' : '25ます けいさん', back, `
  <div class="masu-wrap">
    <div style="position:relative" id="mhost"><div class="masu ${size === 5 ? 's5' : ''}" id="masu" style="grid-template-columns:repeat(${size + 1},1fr)"></div></div>
    <div class="masu-side">
      <div class="card"><div class="masu-time" id="mtime">0.0</div><div class="bar"><i id="mbar" style="width:0%"></i></div></div>
      ${PAD_HTML}
    </div>
  </div>`);
  function draw(marked) {
    const r0 = Math.floor(st.cur / size);
    let h = `<div class="mc op">${op}</div>` + top.map(t => `<div class="mc hd">${t}</div>`).join('');
    for (let r = 0; r < size; r++) {
      h += `<div class="mc hd">${left[r]}</div>`;
      for (let c = 0; c < size; c++) {
        const i = r * size + c;
        let cls = '';
        if (marked) cls = +vals[i] === prob(i).ans && vals[i] !== '' ? 'ok' : 'ng';
        else if (i === st.cur) cls = 'cur';
        else if (r === r0) cls = 'rowcur';
        const fix = marked && cls === 'ng' ? `<span class="fix">${prob(i).ans}</span>` : '';
        h += `<button class="mc ${cls}" data-act="cell" data-arg="${i}">${esc(vals[i])}${fix}</button>`;
      }
    }
    $('#masu').innerHTML = h;
  }
  /* つぎの あいている マスへ（うまっている マスは とばす）。ぜんぶ うまったら まるつけ */
  function move(i) {
    let next = -1;
    for (let j = 0; j < N; j++) { const t = (Math.max(0, i) + j) % N; if (vals[t] === '') { next = t; break; } }
    if (next < 0) return finish();
    st.cur = next; st.fresh = false; draw();
  }
  function key(k) {
    if (st.lock) return;
    if (k === 'ok') { if (vals[st.cur] !== '') move(st.cur + 1); return; }
    if (k === 'del') {
      st.fresh = false;
      if (vals[st.cur] === '' && st.cur > 0) st.cur--;
      vals[st.cur] = vals[st.cur].slice(0, -1);
      return draw();
    }
    if (st.fresh) { vals[st.cur] = ''; st.fresh = false; }   // タップした マスは かきなおし
    if (vals[st.cur].length >= 3) return;
    vals[st.cur] += k; sfx('key');
    if (S.settings.auto && vals[st.cur].length >= String(prob(st.cur).ans).length) return move(st.cur + 1);
    draw();
  }
  function finish() {
    if (st.done) return;
    st.done = true; st.lock = true; clearInterval(timerId);
    const ms = performance.now() - st.t0;
    let ok = 0; const wrong = [];
    for (let i = 0; i < N; i++) { const p = prob(i), good = +vals[i] === p.ans; if (good) ok++; else if (!wrong.some(w => w.key === p.key)) wrong.push(p); record(p, good, 0); }
    addDay(ok);
    S.hist.push({ d: today(), k: bk, n: N, ok, ms: Math.round(ms) });
    const prev = S.best[bk];
    const nb = ok === N && (!prev || ms < prev.ms);
    if (nb) S.best[bk] = { ms: Math.round(ms), date: today() };
    save();
    draw(true);
    sfx(ok === N ? 'fanfare' : 'end');
    $('#mtime').textContent = `${sec(ms)}`;
    const side = $('.masu-side');
    side.innerHTML = `<div class="card result center" style="padding:16px">
      ${ok === N ? hanamaru(120) : `<div class="score" style="font-size:60px">${ok}<small> / ${N}</small></div>`}
      <div class="big">${ok === N ? 'ぜんぶ せいかい！' : 'まるつけ したよ'}</div>
      <div class="stats">⏱ ${sec(ms)}びょう${prev ? `（ベスト ${sec(prev.ms)}）` : ''}</div>
      ${nb ? '<div><span class="newbest">じこベスト！🏆</span></div>' : ''}
      ${ok === N ? '<div><span class="gain">⭐ +2</span></div>' : ok >= N * .8 ? '<div><span class="gain">⭐ +1</span></div>' : ''}
      <div class="row center mt"><button class="btn primary" data-act="again">🔁 もういちど</button><button class="btn" data-act="back">もどる</button></div></div>`;
    addStars(ok === N ? 2 : ok >= N * .8 ? 1 : 0);
  }
  on({
    cell: i => { if (!st.lock) { st.cur = +i; st.fresh = vals[st.cur] !== ''; draw(); } },
    again: () => masuRun(op, size),
    back: () => masuHome(),
  });
  bindPad(key);
  draw();
  const tick = () => {
    const ms = performance.now() - st.t0;
    $('#mtime').textContent = sec(ms);
    const b = S.best[bk];
    if (b) $('#mbar').style.width = `${Math.min(100, ms / b.ms * 100)}%`;
  };
  (async () => {
    if (!(await countdown($('#mhost')))) return;
    st.t0 = performance.now(); st.lock = false;
    timerId = setInterval(tick, 100);
    cleanup.push(() => clearInterval(timerId));
    draw();
  })();
}

/* ============ がんばり きろく ============ */
function records() {
  const st = streak(), total = Object.values(S.days).reduce((a, b) => a + b, 0);
  const goal = S.settings.goal;
  // 4しゅうかん カレンダー（月曜はじまり）
  const d = new Date(); const dow = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - dow - 21);
  let cal = ['月', '火', '水', '木', '金', '土', '日'].map(w => `<div class="wd">${w}</div>`).join('');
  const td = today();
  for (let i = 0; i < 28; i++) {
    const k = dkey(d), v = S.days[k] || 0;
    const lv = k > td ? '' : v >= goal ? 'l3' : v >= goal / 2 ? 'l2' : v > 0 ? 'l1' : '';
    cal += `<div class="${lv} ${k === td ? 'today' : ''}">${k > td ? '' : v >= goal ? '💮' : d.getDate()}</div>`;
    d.setDate(d.getDate() + 1);
  }
  const stampRows = range(1, 9).map(dn => `<span class="dl">${dn}のだん</span>${stampHtml(dn, 'jun')}${stampHtml(dn, 'gyaku')}${stampHtml(dn, 'bara')}`).join('');
  const charts = TA_KINDS.filter(k => S.ta[k.id] && Object.keys(S.ta[k.id]).length).map(k => `<h3>${k.ic} ${k.name}</h3>${taChart(k.id)}`).join('');
  const bests = [];
  ['+', '−', '×'].forEach(op => [5, 10].forEach(sz => { const b = S.best[`masu-${op}-${sz}`]; if (b) bests.push(`<div><span>${sz === 10 ? '100' : '25'}ます ${op}</span><b>${sec(b.ms)}びょう</b></div>`); }));
  TA_KINDS.forEach(k => { const v = taBest(k.id); if (v) bests.push(`<div><span>1ぷん ${k.name}</span><b>${v}もん</b></div>`); });
  screen('がんばり きろく', home, `
  <div class="card">
    <div class="stat-grid">
      <div><b>⭐ ${S.stars}</b><span>ほし</span></div>
      <div><b>🔥 ${st}</b><span>れんぞく</span></div>
      <div><b>${total}</b><span>といた もんだい</span></div>
      <div><b>${stampCount()}<small style="font-size:16px">/27</small></b><span>九九 スタンプ</span></div>
      <div><b>🧩 ${S.hist.filter(h => h.k.startsWith('m10-')).reduce((s, h) => s + h.ok, 0)}</b><span>10を つくった</span></div>
    </div>
  </div>
  <div class="card mt">
    <h2>📅 カレンダー</h2>
    <div class="cal">${cal}</div>
    <p class="muted small">💮 = もくひょう（${goal}もん）たっせい。1日 やすんでも 🔥 は きえないよ。</p>
  </div>
  <div class="card mt">
    <h2>🌸 九九 スタンプカード</h2>
    <div class="stamp-card">${stampRows}</div>
  </div>
  ${bests.length ? `<div class="card mt"><h2>🏆 じこベスト</h2><div class="best-list">${bests.join('')}</div></div>` : ''}
  ${charts ? `<div class="card mt"><h2>⏱️ 1ぷん チャレンジの きろく</h2>${charts}</div>` : ''}`);
}
function taChart(id) {
  const t = S.ta[id] || {};
  const days = [];
  const d = new Date(); d.setDate(d.getDate() - 13);
  for (let i = 0; i < 14; i++) { days.push({ k: dkey(d), n: d.getDate(), v: t[dkey(d)] || 0 }); d.setDate(d.getDate() + 1); }
  const max = Math.max(5, ...days.map(x => x.v));
  const W = 520, H = 150, bw = W / 14;
  const bars = days.map((x, i) => {
    const h = x.v / max * 100;
    return `${x.v ? `<rect x="${(i * bw + 6).toFixed(1)}" y="${(120 - h).toFixed(1)}" width="${(bw - 12).toFixed(1)}" height="${h.toFixed(1)}" rx="4" fill="${x.k === today() ? '#ff8a5c' : '#2e9cdb'}"/><text class="v" x="${(i * bw + bw / 2).toFixed(1)}" y="${(115 - h).toFixed(1)}" text-anchor="middle">${x.v}</text>` : ''}
      <text x="${(i * bw + bw / 2).toFixed(1)}" y="138" text-anchor="middle">${x.n}</text>`;
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}"><line x1="0" y1="120.5" x2="${W}" y2="120.5" stroke="#cfe3f2"/>${bars}</svg>`;
}

/* ============ せってい ============ */
function settings() {
  const s = S.settings;
  const tg = (k, label, vi) => `<div class="set-row"><div class="lab"><b>${label}</b><span class="vi">${vi}</span></div><button class="toggle ${s[k] ? 'on' : ''}" data-act="tg" data-arg="${k}" aria-label="${label}"></button></div>`;
  const ch = (k, label, vi, opts) => `<div class="set-row"><div class="lab"><b>${label}</b><span class="vi">${vi}</span></div><div class="chips">${opts.map(([v, n]) => `<button class="chip ${String(s[k]) === String(v) ? 'on' : ''}" data-act="ch" data-arg="${k}|${v}">${n}</button>`).join('')}</div></div>`;
  screen('せってい（おうちの方へ）', home, `
  <div class="card">
    ${ch('qn', '1かいの もんだいすう', 'Số câu mỗi lượt luyện', [[5, '5'], [10, '10'], [15, '15'], [20, '20']])}
    ${ch('goal', '1にちの もくひょう', 'Mục tiêu mỗi ngày (số câu đúng)', [[20, '20'], [30, '30'], [50, '50'], [80, '80']])}
    ${ch('strict', '九九テストの じかん', 'Thời gian cho bài kiểm tra 九九: dễ / vừa / khó', [['easy', 'ゆっくり'], ['normal', 'ふつう'], ['hard', 'きびしい']])}
    ${tg('auto', 'じどうで こたえあわせ', 'Tự chấm khi nhập đủ số chữ số (nhanh hơn). Tắt thì bé phải bấm ✔.')}
    ${tg('sound', 'こうかおん', 'Âm thanh hiệu ứng')}
    ${tg('voice', 'よみあげ', 'Đọc to (giọng máy)')}
    ${tg('readAns', '九九の こたえを よみあげる', 'Đọc câu 九九 sau mỗi câu trả lời đúng (lúc luyện)')}
    ${ch('kukuLang', '九九を よむ ことば', 'Ngôn ngữ đọc 九九 — tiếng Nhật (にさんがろく) hoặc tiếng Việt (2 nhân 3 bằng 6)', [['ja', 'にほんご'], ['vi', 'Tiếng Việt']])}
    ${tg('upAsk', 'レベルアップを すすめる', 'Khi bé làm tốt (≥90% đúng và đủ nhanh) 2 lượt liên tiếp ở cùng một mức, app gợi ý bé thử mức tiếp theo (bé có thể từ chối).')}
    ${tg('divOpen', 'わりざんを ひらく', 'Mở sớm phần phép chia (bình thường tự mở khi bé có đủ 9 dấu バラバラ)')}
  </div>
  <div class="card mt">
    <h2>データ</h2>
    <p class="vi">Tiến độ lưu trong trình duyệt của máy này. Trên iPad hãy luôn mở app bằng icon ở màn hình chính.</p>
    <div class="row"><button class="btn sm" data-act="backup">💾 バックアップ（Sao lưu）</button><button class="btn red sm" data-act="reset">きろくを ぜんぶ けす</button></div>
  </div>`);
  on({
    tg: k => { s[k] = !s[k]; save(); settings(); },
    backup: () => window.Manabi ? Manabi.backup() : toast('Hãy kết nối mạng rồi thử lại.'),
    ch: a => { const [k, v] = a.split('|'); s[k] = typeof DEFAULT_SETTINGS[k] === 'number' ? +v : v; save(); settings(); },
    reset: () => {
      if (!confirm('きろくを ぜんぶ けしますか？\nXoá toàn bộ tiến độ học? (không khôi phục được)')) return;
      if (!confirm('ほんとうに けしますか？')) return;
      const keep = S.settings;
      try { localStorage.removeItem(STORE_KEY); } catch (e) { /* */ }
      S = loadState(); S.settings = keep; save();
      toast('けしました'); home();
    },
  });
}

/* iPad / iPhone は「タップ」の なかでしか 音と よみあげを はじめられない。
 * テンキーは pointerdown なので、さいしょの タップで 音を ひらいておく */
function unlockAudio() {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
  } catch (e) { /* */ }
  try {
    if ('speechSynthesis' in window && !unlockAudio.sp) {
      const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); unlockAudio.sp = true;
    }
  } catch (e) { /* */ }
  if (actx && actx.state === 'running' && unlockAudio.sp) ['touchend', 'click', 'keydown'].forEach(ev => document.removeEventListener(ev, unlockAudio, true));
}
['touchend', 'click', 'keydown'].forEach(ev => document.addEventListener(ev, unlockAudio, true));

/* ============ はじめる ============ */
initVoice();
home();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { /* */ }));
}
