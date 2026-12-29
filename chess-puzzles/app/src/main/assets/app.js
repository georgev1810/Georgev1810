'use strict';
const $ = (s, r = document) => r.querySelector(s), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ic = (d, v = 24) => `<svg class="i" viewBox="0 0 ${v} ${v}" aria-hidden="true"><path d="${d}"/></svg>`;
const I = {
  puzzle: ic('M20.500 11H19V7a2 2 0 0 0-2-2h-4V3.500a2.500 2.500 0 0 0-5 0V5H4a2 2 0 0 0-2 2v3.800h1.500a2.700 2.700 0 0 1 0 5.400H2V20a2 2 0 0 0 2 2h3.800v-1.500a2.700 2.700 0 0 1 5.400 0V22H17a2 2 0 0 0 2-2v-4h1.500a2.500 2.500 0 0 0 0-5z'),
  crown: ic('M2 7l5.500 4L12 4l4.500 7L22 7l-2 11H4zM4 19.500h16V22H4z'), chart: ic('M4 13h4v8H4zM10 3h4v18h-4zM16 8h4v13h-4z'),
  gear: ic('M19.400 13a7.500 7.500 0 0 0 0-2l2.100-1.600-2-3.500-2.500 1a7.300 7.300 0 0 0-1.700-1L15 3.200h-4l-.4 2.700a7.300 7.300 0 0 0-1.700 1l-2.500-1-2 3.500L6.500 11a7.500 7.500 0 0 0 0 2l-2.100 1.600 2 3.500 2.500-1c.5.400 1.100.700 1.700 1l.4 2.700h4l.4-2.700a7.300 7.300 0 0 0 1.700-1l2.500 1 2-3.500zM13 15.500a3.500 3.500 0 1 1 0-7 3.500 3.500 0 0 1 0 7z'),
  back: ic('M15.500 4 7.500 12l8 8 2-2-6-6 6-6z'), fwd: ic('M8.500 4l8 8-8 8-2-2 6-6-6-6z'), list: ic('M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'),
  fire: ic('M13 2c1 4-4 6-4 10 0 1 .5 2 1 2.500C10 12 12 11 13 9c3 2 5 5 5 8a6 6 0 0 1-12 0C6 10 12 8 13 2z'), bulb: ic('M12 2a7 7 0 0 0-4 12.700V17h8v-2.300A7 7 0 0 0 12 2zM8 18.500h8V20H8zM10 21h4v1.500h-4z'),
  retry: ic('M12 5V1L6.500 6 12 11V7.500a5.500 5.500 0 1 1-5.500 5.500H4a8 8 0 1 0 8-8z'), eye: ic('M12 5C6 5 2 12 2 12s4 7 10 7 10-7 10-7-4-7-10-7zm0 11.500a4.500 4.500 0 1 1 0-9 4.500 4.500 0 0 1 0 9zM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z'),
  yes: ic('M9.500 19 3 12.500l2.500-2.500 4 4 9-9L21 7.500z'), no: ic('M5.500 3 12 9.500 18.500 3 21 5.500 14.500 12l6.500 6.500-2.500 2.500-6.500-6.500L5.500 21 3 18.500 9.500 12 3 5.500z')
};
const badge = (c, d) => `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="${c}"/><path transform="translate(4.800 4.800) scale(.6)" fill="#fff" d="${d}"/></svg>`;
const B_OK = badge('#81b64c', 'M9.500 19 3 12.500l2.500-2.500 4 4 9-9L21 7.500z'), B_NO = badge('#fa412d', 'M5.500 3 12 9.500 18.500 3 21 5.500 14.500 12l6.500 6.500-2.500 2.500-6.500-6.500L5.500 21 3 18.500 9.500 12 3 5.500z');
const DIFF = { easy: ['Easy', 'wP', 'Short mates and quick wins'], normal: ['Normal', 'wN', 'Look two or three moves ahead'], hard: ['Hard', 'wQ', 'Sacrifices, quiet moves, long lines'] };
const THEMES = { green: ['#ebecd0', '#739552'], brown: ['#f0d9b5', '#b58863'], blue: ['#e9edf2', '#6f93b3'] };

/* ---------- saved state ---------- */
const KEY = 'chess-puzzles-v1', fresh = () => ({ rating: 1000, best: 1000, streak: 0, bestStreak: 0, hist: [1000], done: {}, set: { sound: true, vib: true, coords: true, theme: 'green' } });
let st = fresh();
try { const v = JSON.parse(localStorage.getItem(KEY)); if (v) st = { ...st, ...v, set: { ...st.set, ...v.set } }; } catch (e) { }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { } };
const applyTheme = () => { const [l, d] = THEMES[st.set.theme] || THEMES.green; document.documentElement.style.setProperty('--lt', l); document.documentElement.style.setProperty('--dk', d); };

/* ---------- sound: short synthesised wood clicks and chimes ---------- */
let ac;
function sound(k) {
  if (st.set.vib && navigator.vibrate) { try { navigator.vibrate({ move: 8, capture: 14, check: 18, good: [12, 50, 18], bad: 60 }[k] || 0); } catch (e) { } }
  if (!st.set.sound) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume();
    const t = ac.currentTime + .005;
    const knock = (at, f, vol) => { const n = ac.createBufferSource(), len = ac.sampleRate * .06 | 0, b = ac.createBuffer(1, len, ac.sampleRate), a = b.getChannelData(0); for (let i = 0; i < len; i++) a[i] = (Math.random() * 2 - 1) * Math.exp(-i / len * 9); n.buffer = b; const q = ac.createBiquadFilter(); q.type = 'bandpass'; q.frequency.value = f; q.Q.value = 1.4; const g = ac.createGain(); g.gain.value = vol; n.connect(q).connect(g).connect(ac.destination); n.start(t + at); };
    const tone = (at, f, d, vol, type = 'sine') => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t + at); g.gain.linearRampToValueAtTime(vol, t + at + .01); g.gain.exponentialRampToValueAtTime(.0001, t + at + d); o.connect(g).connect(ac.destination); o.start(t + at); o.stop(t + at + d); };
    ({ move() { knock(0, 900, 1.6); }, capture() { knock(0, 1500, 1.8); knock(.035, 700, 1.6); }, check() { knock(0, 1100, 1.6); tone(0, 620, .14, .12, 'triangle'); }, good() { tone(0, 659, .16, .16); tone(.1, 880, .3, .16); }, bad() { tone(0, 220, .16, .16, 'triangle'); tone(.11, 165, .25, .16, 'triangle'); } })[k]();
  } catch (e) { }
}

/* ---------- puzzle sets ---------- */
const byId = {}; PUZZLES.forEach(p => byId[p.id] = p);
const res = p => (st.done[p.id] || 0); // 1 solved clean, 2 solved with help, 3 failed
const solved = p => res(p) === 1 || res(p) === 2;
function setOf(key) {
  const [k, v] = key.split(':');
  if (k === 'level') return { title: DIFF[v][0], items: PUZZLES.filter(p => p.d === v) };
  if (k === 'theme') return { title: v, items: PUZZLES.filter(p => p.t.includes(v)) };
  if (k === 'game') return { title: GAMES[v].name, items: GAMES[v].ids.map(id => byId[id]) };
  return { title: 'Daily Puzzle', items: [daily()] };
}
const dayNo = () => { const d = new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };
function daily() { const a = PUZZLES.filter(p => p.d === 'normal'); return a[dayNo() * 37 % a.length]; }
const count = a => a.filter(solved).length;
const themeCounts = () => { const m = {}; PUZZLES.forEach(p => p.t.forEach(t => m[t] = (m[t] || 0) + 1)); return Object.entries(m).filter(x => x[1] >= 4).sort((a, b) => b[1] - a[1]); };

/* ---------- navigation ---------- */
let view = { n: 'home' }, stack = [], cur = null;
const app = $('#app'), tabs = $('#tabs');
function go(n, arg, push = true) { if (push) stack.push(view); view = { n, arg }; render(); }
function back() { if (!$('#modal').hidden) { closeModal(); return true; } if (stack.length) { view = stack.pop(); render(); return true; } if (view.n !== 'home') { view = { n: 'home' }; render(); return true; } return false; }
window.appBack = back; // called by the Android back button
function tab(n) { stack = []; view = { n }; render(); }
const bar = (title, right = '', b = true) => `<header class="bar">${b ? `<button class="ib" data-a="back" aria-label="Back">${I.back}</button>` : ''}<h1>${esc(title)}</h1>${right}</header>`;
function render() {
  if (cur) { cur.dead = true; cur = null; }
  tabs.hidden = view.n === 'puzzle';
  tabs.innerHTML = [['home', 'puzzle', 'Puzzles'], ['games', 'crown', 'Famous Games'], ['stats', 'chart', 'Stats'], ['settings', 'gear', 'Settings']].map(t => `<button data-tab="${t[0]}" class="${view.n === t[0] ? 'on' : ''}">${I[t[1]]}${t[2]}</button>`).join('');
  VIEWS[view.n](view.arg);
}
const mini = (p) => { const c = after(p), b = c.board(), f = c.turn() === 'b'; let h = `<svg viewBox="0 0 8 8" width="100%" height="100%" style="position:absolute"><path fill="var(--dk)" d="M0 0h8v8H0z"/><path fill="var(--lt)" d="${[...Array(64)].map((_, i) => ((i >> 3) + i) % 2 ? '' : `M${i % 8} ${i >> 3}h1v1h-1z`).join('')}"/></svg>`; b.forEach((r, y) => r.forEach((q, x) => { if (q) h += `<div class="${q.color}${q.type.toUpperCase()}" style="left:${(f ? 7 - x : x) * 12.5}%;top:${(f ? 7 - y : y) * 12.5}%"></div>`; })); return `<div class="mini">${h}</div>`; };
const uci = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
function after(p) { const c = new Chess(p.f); if (p.p) c.move(uci(p.p)); return c; }
const next = (items, from = -1) => { for (let i = 1; i <= items.length; i++) { const j = (from + i) % items.length; if (!solved(items[j])) return j; } return -1; };

const VIEWS = {
  home() {
    const d = daily();
    app.innerHTML = `<header class="bar"><h1>Puzzles</h1><span class="chip" title="Streak" style="color:${st.streak ? '#ff9b3d' : 'var(--mut)'}">${I.fire}${st.streak}</span><span class="chip" style="margin-right:8px">${I.puzzle}${st.rating}</span></header>
    <div class="scroll"><button class="daily" data-set="daily:0" data-i="0">${mini(d)}<div class="t"><b>Daily Puzzle</b><span>${after(d).turn() === 'w' ? 'White' : 'Black'} to move</span><i class="pill" style="font-style:normal">${solved(d) ? 'Solved' : 'Solve'}</i></div></button>
    <h2>Choose your level</h2>${Object.entries(DIFF).map(([k, v]) => { const s = setOf('level:' + k).items, n = count(s); return `<button class="card" data-open="level:${k}"><div class="sq ${k} ${v[1]}"></div><div class="t"><b>${v[0]}</b><span>${v[2]}</span><div class="prog"><i style="width:${n / s.length * 100}%"></i></div></div><span style="color:var(--mut);font-variant-numeric:tabular-nums">${n}/${s.length}</span></button>`; }).join('')}
    <h2>Practice a theme</h2><div class="chips">${themeCounts().map(t => `<button data-open="theme:${esc(t[0])}">${esc(t[0])}<small>${t[1]}</small></button>`).join('')}</div></div>`;
  },
  set(key) {
    const { title, items } = setOf(key), n = next(items), g = key.startsWith('game:') ? GAMES[key.slice(5)] : null;
    app.innerHTML = bar(title) + `<div class="scroll">${g ? `<div class="card" style="margin-top:16px"><div class="t"><b>${esc(g.white)}${g.black ? ' vs ' + esc(g.black) : ''}</b><span>${esc([g.event, g.year].filter(Boolean).join(', '))}</span><p style="margin:10px 0 0;font-size:14px">${esc(g.blurb)}</p></div></div>` : ''}
    <div style="margin:18px 0 0"><button class="btn go" data-set="${esc(key)}" data-i="${Math.max(n, 0)}">${n < 0 ? 'Play again' : count(items) ? 'Continue' : 'Start'}</button></div>
    <div class="grid">${items.map((p, i) => `<button data-set="${esc(key)}" data-i="${i}" aria-label="Puzzle ${i + 1}" class="${['', 'ok', 'ok', 'bad'][res(p)]} ${i === n ? 'cur' : ''}">${i + 1}</button>`).join('')}</div>
    <div class="legend"><span><i style="background:var(--green)"></i>Solved ${count(items)} of ${items.length}</span><span><i style="background:#8a3a30"></i>Missed</span></div></div>`;
  },
  games() {
    app.innerHTML = bar('Famous Games', '', false) + `<div class="scroll" style="padding-top:16px">${GAMES.map((g, i) => { const s = setOf('game:' + i).items, n = count(s); return `<button class="card" data-open="game:${i}"><div class="mini" style="width:76px;height:76px">${mini(s[0]).replace('<div class="mini">', '').replace(/<\/div>$/, '')}</div><div class="t"><b>${esc(g.name)}</b><span>${esc(g.white)}${g.black ? ' vs ' + esc(g.black) : ''}${g.year ? ', ' + esc(g.year) : ''}</span><span>${n} of ${s.length} ${s.length > 1 ? 'positions' : 'position'} solved</span></div>${n === s.length ? `<span style="color:var(--green)">${I.yes}</span>` : ''}</button>`; }).join('')}</div>`;
  },
  stats() {
    const v = Object.values(st.done), ok = v.filter(x => x === 1).length, h = st.hist.slice(-60), lo = Math.min(...h) - 10, hi = Math.max(...h) + 10;
    const pt = h.map((r, i) => `${(h.length > 1 ? i / (h.length - 1) : 0) * 300},${100 - (r - lo) / (hi - lo) * 100}`);
    app.innerHTML = bar('Stats', '', false) + `<div class="scroll"><div class="stats"><div><b>${st.rating}</b><span>Puzzle rating</span></div><div><b>${st.best}</b><span>Highest rating</span></div><div><b>${st.streak}</b><span>Current streak</span></div><div><b>${st.bestStreak}</b><span>Best streak</span></div><div><b>${v.filter(x => x < 3).length}/${PUZZLES.length}</b><span>Puzzles solved</span></div><div><b>${v.length ? Math.round(ok / v.length * 100) + '%' : '–'}</b><span>Solved without help</span></div></div>
    <h2>Rating over time</h2><div class="graph">${h.length > 1 ? `<svg viewBox="-34 -8 342 116"><g stroke="var(--line)"><path d="M0 0H300M0 50H300M0 100H300"/></g><g fill="var(--mut)" font-size="10" text-anchor="end"><text x="-5" y="4">${Math.round(hi)}</text><text x="-5" y="104">${Math.round(lo)}</text></g><polyline fill="none" stroke="var(--green)" stroke-width="2.500" stroke-linejoin="round" points="${pt.join(' ')}"/><circle cx="${pt[pt.length - 1].split(',')[0]}" cy="${pt[pt.length - 1].split(',')[1]}" r="4" fill="var(--green)"/></svg>` : '<span style="color:var(--mut)">Solve your first puzzle to start the graph.</span>'}</div>
    <h2>By level</h2>${Object.keys(DIFF).map(k => { const s = setOf('level:' + k).items, n = count(s); return `<div class="card"><div class="t"><b style="font-size:15px">${DIFF[k][0]}</b><div class="prog"><i style="width:${n / s.length * 100}%"></i></div></div><span>${n}/${s.length}</span></div>`; }).join('')}</div>`;
  },
  settings() {
    const t = (k, l) => `<button class="row" role="switch" aria-checked="${st.set[k]}" data-tog="${k}"><span>${l}</span><span class="tog"></span></button>`;
    app.innerHTML = bar('Settings', '', false) + `<div class="scroll" style="padding-top:16px">${t('sound', 'Sounds')}${t('vib', 'Vibration')}${t('coords', 'Board coordinates')}
    <div class="row" style="min-height:68px"><span>Board color</span><span class="sw">${Object.entries(THEMES).map(([k, c]) => `<button data-theme="${k}" aria-label="${k}" class="${st.set.theme === k ? 'on' : ''}" style="background:linear-gradient(135deg,${c[0]} 50%,${c[1]} 50%)"></button>`).join('')}</span></div>
    <h2>Progress</h2><button class="row" data-a="reset" style="color:#ff8a7c"><span>Reset all progress</span></button>
    <h2>About</h2><p style="color:var(--mut);font-size:14px;margin:0">${PUZZLES.length} puzzles from real games and classic studies, each checked with the Stockfish engine. Works offline. Rules by chess.js (BSD), Montserrat font (OFL). Not affiliated with Chess.com.</p></div>`;
  },
  puzzle({ key, i }) { const s = setOf(key); cur = new Play(s, key, i); }
};

/* ---------- solving ---------- */
class Play {
  constructor(set, key, i) {
    Object.assign(this, { set, key, i, p: set.items[i], timers: [] });
    app.innerHTML = bar(set.title + (set.items.length > 1 ? ` ${i + 1}/${set.items.length}` : ''), `<span class="chip" id="stk" style="margin-right:8px">${I.fire}<span>${st.streak}</span></span>`)
      + `<div class="pz"><div class="say" id="say" role="status"></div><div class="wrap"><div id="bd"></div></div><div class="info" id="info"></div><div class="foot" id="foot"></div></div>`;
    this.b = new Board($('#bd'), { onMove: (f, t, an) => this.user(f, t, an), legal: s => this.c.moves({ square: s, verbose: true }), owns: s => { const q = this.c.get(s); return q && q.color === this.me; }, canMove: () => this.turn, coords: st.set.coords });
    this.me = after(this.p).turn(); this.failed = false; this.helped = false; this.over = false; this.fit(); this.start(550);
  }
  later(f, ms) { this.timers.push(setTimeout(() => { if (!this.dead) f(); }, ms)); }
  fit() { const W = innerWidth, H = app.clientHeight; const land = W > H && innerHeight <= 600; const px = Math.floor((land ? Math.min(H - 56, W * .55) : Math.min(W, 640, H - 56 - 76 - 96 - 60)) / 8) * 8; this.b.size(Math.max(px, 200)); }
  start(ms) {
    this.timers.forEach(clearTimeout); this.k = 0; this.turn = false; this.hints = 0;
    this.c = new Chess(this.p.f); this.b.set(this.p.f, this.me === 'b'); this.ready(); this.foot();
    const begin = () => { this.turn = true; };
    if (this.p.p) this.later(() => { this.do(uci(this.p.p)); this.later(begin, 200); }, ms); else begin();
  }
  goal() { const g = this.p.g; return g === 'draw' ? 'Find the only way to draw' : g > 0 ? `Checkmate in ${g}` : 'Find the best move'; }
  say(cls, icon, t, s, d = '') { const e = $('#say'); e.className = 'say ' + cls; e.innerHTML = `<div class="ic ${icon.length < 4 ? icon : ''}">${icon.length < 4 ? '' : icon}</div><div><b>${t}</b><span>${s}</span></div>${d}`; }
  ready() { this.say('', this.me + 'K', (this.me === 'w' ? 'White' : 'Black') + ' to move', this.goal()); $('#info').innerHTML = `<div class="g">Puzzle rating <span style="color:#fff">${this.p.r}</span></div>`; }
  foot() {
    const n = this.over, f = $('#foot');
    f.innerHTML = n ? `<button class="btn sm" data-p="prev" aria-label="Previous move">${I.back}</button><button class="btn sm" data-p="fwd" aria-label="Next move">${I.fwd}</button><button class="btn go" data-p="next">${this.set.items.length > 1 ? 'Next' : 'Done'}</button>`
      : `<button class="btn" data-p="hint">${I.bulb}Hint</button>` + (this.failed || this.helped ? `<button class="btn" data-p="show">${I.eye}Solution</button>` : `<button class="btn" data-p="retry">${I.retry}Restart</button>`);
  }
  marks(m) { this.b.mark('hl', m ? [m.from, m.to] : []); this.b.mark('chk', this.c.inCheck() ? [this.king()] : []); }
  king() { for (const r of this.c.board()) for (const q of r) if (q && q.type === 'k' && q.color === this.c.turn()) return q.square; }
  do(mv, animate = true, quiet) { const m = this.c.move(mv); this.b.clear('badge', 'arrow', 'hint', 'dot', 'cap'); this.b.play(m, animate); this.marks(m); if (!quiet) sound(this.c.inCheck() ? 'check' : m.captured ? 'capture' : 'move'); return m; }
  user(f, t, animate) {
    const all = this.c.moves({ square: f, verbose: true }).filter(m => m.to === t); this.turn = false;
    if (all.length > 1) { this.b.promote(t, this.me, k => { if (this.dead) return; if (!k) { this.b.set(this.c.fen()); this.marks(this.lastMove()); this.turn = true; } else this.attempt(f, t, k, animate); }); }
    else this.attempt(f, t, undefined, animate);
  }
  lastMove() { const h = this.c.history({ verbose: true }); return h[h.length - 1]; }
  attempt(f, t, k, animate) {
    const want = this.p.l[this.k], m = this.do({ from: f, to: t, promotion: k }, animate);
    if (f + t + (k || '') === want || this.c.isCheckmate()) {
      this.b.badge(t, B_OK); this.k++; this.hints = 0;
      if (this.k >= this.p.l.length || this.c.isCheckmate()) { this.finish(true); return; }
      this.say('good', I.yes, 'Correct!', 'Keep going');
      this.later(() => { this.do(uci(this.p.l[this.k++])); this.later(() => { this.turn = true; }, 160); }, 550);
    } else if (this.p.a && this.p.a[this.k / 2].includes(f + t + (k || ''))) {
      // also wins, so it costs nothing: ask for the best move
      this.say('', this.me + 'K', 'Good move', 'That wins too, but there’s an even better one');
      this.later(() => this.takeBack(), 1100);
    } else {
      this.b.badge(t, B_NO); sound('bad'); $('#bd').classList.add('shake'); this.score(false);
      this.say('bad', I.no, 'Incorrect', `${esc(m.san)} isn’t it. Try again`, this.delta());
      this.failed = true; this.foot();
      this.later(() => { $('#bd').classList.remove('shake'); this.takeBack(); }, 850);
    }
  }
  takeBack() { this.c.undo(); this.b.set(this.c.fen()); this.marks(this.lastMove()); this.turn = true; }
  delta() { return this.d ? `<div class="d ${this.d < 0 ? 'neg' : ''}">${this.d > 0 ? '+' : '−'}${Math.abs(this.d)}</div>` : ''; }
  /* only the first attempt at a puzzle ever counts for rating */
  score(win) {
    const id = this.p.id, first = !st.done[id] && !this.scored; this.scored = true; this.d = 0;
    if (first && !(win && this.helped)) {
      const e = 1 / (1 + 10 ** ((this.p.r - st.rating) / 400)), k = st.hist.length < 15 ? 40 : 20;
      this.d = win ? Math.max(1, Math.round(k * (1 - e))) : -Math.max(1, Math.round(k * e)); this.d = Math.max(this.d, 100 - st.rating);
      st.rating += this.d; st.best = Math.max(st.best, st.rating); st.hist = [...st.hist, st.rating].slice(-300);
      st.streak = win ? st.streak + 1 : 0; st.bestStreak = Math.max(st.bestStreak, st.streak);
    }
    if (win) { if (st.done[id] !== 1) st.done[id] = this.failed || this.helped || st.done[id] ? 2 : 1; } else if (!solved(this.p)) st.done[id] = 3;
    const s = $('#stk span'); if (s) s.textContent = st.streak; save();
  }
  finish(win) {
    this.over = true; this.turn = false;
    if (win) { const was = this.scored; if (!was) this.score(true); else { this.d = 0; const id = this.p.id; if (!solved(this.p)) st.done[id] = 2; save(); } sound('good'); this.say('good', I.yes, this.failed || this.helped ? 'Solved' : 'Correct!', this.failed ? 'You found it in the end' : this.helped ? 'With a little help' : 'Puzzle solved', was ? '' : this.delta()); }
    else this.say('', this.me + 'K', 'Solution', 'Step through it with the arrows');
    const p = this.p, g = p.c != null ? GAMES[p.c] : null;
    $('#info').innerHTML = `<div class="g"><b>${esc(p.w)}${p.b ? ' vs ' + esc(p.b) : ''}</b>${esc([p.e, p.y].filter(Boolean).join(', '))}${p.s && p.s !== '*' ? ' · ' + esc(p.s.replace('1/2-1/2', '½–½').replace('-', '–')) : ''} · Rated ${p.r}</div>${g ? `<p>${esc(g.blurb)}</p>` : ''}<div class="tags">${p.t.map(t => `<i>${esc(t)}</i>`).join('')}</div>`;
    this.line = this.c.history(); this.pos = this.line.length; this.foot();
  }
  hint() {
    if (!this.turn) return; const w = uci(this.p.l[this.k]); this.helped = true; this.hints++; this.b.deselect();
    if (this.hints === 1) { this.b.mark('hint', [w.from]); this.say('', this.me + 'K', 'Hint', 'Move the highlighted piece'); } else { this.b.mark('hint', [w.from]); this.b.arrow(w.from, w.to); }
    this.foot();
  }
  show() {
    this.timers.forEach(clearTimeout); this.turn = false; $('#bd').classList.remove('shake'); if (!this.scored) this.score(false); this.failed = true;
    // a rejected move may still be on the board
    this.c = new Chess(this.p.f); if (this.p.p) this.c.move(uci(this.p.p)); for (let j = 0; j < this.k; j++) this.c.move(uci(this.p.l[j]));
    this.b.set(this.c.fen()); this.marks(this.lastMove()); $('#foot').innerHTML = ''; this.say('', this.me + 'K', 'Solution', 'Watch the moves');
    const step = () => { if (this.k >= this.p.l.length) { this.finish(false); return; } const mine = this.k % 2 === 0, u = uci(this.p.l[this.k++]); this.do(u); if (mine) this.b.badge(u.to, B_OK); this.later(step, 850); };
    this.later(step, 350);
  }
  step(d) {
    const n = this.pos + d; if (n < 0 || n > this.line.length) return;
    if (d < 0) { this.c.undo(); this.b.set(this.c.fen()); this.marks(this.lastMove()); } else this.do(this.line[this.pos]);
    this.pos = n;
  }
  act(a) {
    if (a === 'hint') this.hint(); else if (a === 'show') this.show(); else if (a === 'prev') this.step(-1); else if (a === 'fwd') this.step(1);
    else if (a === 'retry') this.start(300);
    else { const n = next(this.set.items, this.i); if (this.set.items.length < 2 || n < 0) back(); else { view = { n: 'puzzle', arg: { key: this.key, i: n } }; render(); } }
  }
}

/* ---------- input ---------- */
function modal(h) { const m = $('#modal'); m.innerHTML = `<div role="dialog" aria-modal="true">${h}</div>`; m.hidden = false; }
function closeModal() { $('#modal').hidden = true; }
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) { if (e.target.id === 'modal') closeModal(); return; } const d = b.dataset;
  if (d.tab) tab(d.tab); else if (d.open) go('set', d.open); else if (d.set) go('puzzle', { key: d.set, i: +d.i }); else if (d.p && cur) cur.act(d.p);
  else if (d.tog) { st.set[d.tog] = !st.set[d.tog]; b.setAttribute('aria-checked', st.set[d.tog]); save(); sound('move'); }
  else if (d.theme) { st.set.theme = d.theme; applyTheme(); save(); render(); }
  else if (d.a === 'back') back();
  else if (d.a === 'reset') modal('<h2>Reset all progress?</h2><p>Your rating, streak and solved puzzles will be cleared. This can’t be undone.</p><button class="btn" data-a="wipe" style="background:#c9513f">Reset progress</button><button class="btn" data-a="close">Keep my progress</button>');
  else if (d.a === 'close') closeModal(); else if (d.a === 'wipe') { const s = st.set; st = fresh(); st.set = s; save(); closeModal(); render(); }
});
addEventListener('resize', () => { if (cur) cur.fit(); });
applyTheme(); render();
