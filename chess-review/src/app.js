'use strict';

// ---------- Small helpers ----------
const $ = id => document.getElementById(id);
function h(tag, props = {}, ...children) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children.filter(c => c != null));
  return el;
}
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* storage is optional */ } },
};

const KINDS = {
  best: { icon: '★', name: 'Best' },
  excellent: { icon: '✓', name: 'Excellent' },
  good: { icon: '✓', name: 'Good' },
  forced: { icon: '→', name: 'Forced' },
  inaccuracy: { icon: '?!', name: 'Inaccuracy' },
  mistake: { icon: '?', name: 'Mistake' },
  blunder: { icon: '??', name: 'Blunder' },
};
const BAD = ['inaccuracy', 'mistake', 'blunder'];
function badge(kind) {
  const el = h('span', { className: 'badge', title: KINDS[kind].name }, KINDS[kind].icon);
  el.style.setProperty('--c', `var(--${kind})`);
  return el;
}

// ---------- Engine ----------
// Scores are always from White's point of view: { cp } or { mate }.
class Engine {
  constructor() {
    const prelude = `self.fetch = async () => new Response(
      Uint8Array.from(atob("${ENGINE_WASM}"), c => c.charCodeAt(0)),
      { headers: { 'Content-Type': 'application/wasm' } });\n`;
    Engine.url ??= URL.createObjectURL(new Blob([prelude, ENGINE_JS], { type: 'text/javascript' }));
    this.worker = new Worker(Engine.url);
    this.worker.onmessage = e => this.onLine(String(e.data));
    this.worker.onerror = e => { this.failed = new Error('The chess engine could not start: ' + e.message); this.job?.reject(this.failed); };
    this.last = Promise.resolve();
  }
  onLine(line) {
    const job = this.job;
    if (!job) return;
    if (line.startsWith('bestmove')) {
      this.job = null;
      job.resolve(job.result);
      return;
    }
    const m = line.match(/^info depth (\d+) .*?score (cp|mate) (-?\d+) (?!lowerbound|upperbound).*? pv (.+)$/);
    if (!m) return;
    const value = Number(m[3]) * (job.whiteToMove ? 1 : -1);
    job.result = { depth: Number(m[1]), [m[2]]: value, pv: m[4].trim().split(' ') };
    job.onInfo?.(job.result);
  }
  stop() { if (this.job) this.worker.postMessage('stop'); }
  // Runs one search at a time; later calls wait for earlier ones.
  search(startFen, moves, whiteToMove, depth, { onInfo, wanted = () => true } = {}) {
    const run = () => {
      if (this.failed) throw this.failed;
      if (!wanted()) return null;
      return new Promise((resolve, reject) => {
        this.job = { resolve, reject, onInfo, whiteToMove, result: null };
        this.worker.postMessage(`position fen ${startFen}${moves.length ? ' moves ' + moves.join(' ') : ''}`);
        this.worker.postMessage(`go depth ${depth}`);
      });
    };
    const result = this.last.then(run);
    this.last = result.catch(() => {});
    return result;
  }
}

// ---------- Judging moves ----------
// White's winning chances, 0-100, using the curve lichess fitted to real games.
function winPct(ev) {
  if (ev.mate !== undefined) return ev.mate > 0 ? 100 : 0;
  return 100 / (1 + Math.exp(-0.00368208 * ev.cp));
}
function finalEval(chess) {
  if (chess.isCheckmate()) return { mate: chess.turn() === 'b' ? 1 : -1, over: true, pv: [] };
  if (chess.isDraw()) return { cp: 0, over: true, pv: [] };
  return null;
}
function evalText(ev) {
  if (!ev) return '';
  if (ev.over && ev.mate) return '#';
  if (ev.mate !== undefined) return (ev.mate < 0 ? '-' : '') + 'M' + Math.abs(ev.mate);
  return (ev.cp > 0 ? '+' : '') + (ev.cp / 100).toFixed(1);
}
function judge(move, before, after) {
  const sign = move.color === 'w' ? 1 : -1;
  const chance = ev => (sign > 0 ? winPct(ev) : 100 - winPct(ev));
  const isBest = before.pv[0] === move.lan;
  const loss = isBest ? 0 : Math.max(0, chance(before) - chance(after));
  let kind;
  if (move.onlyMove) kind = 'forced';
  else if (isBest) kind = 'best';
  else if (loss < 2) kind = 'excellent';
  else if (loss < 5) kind = 'good';
  else if (loss < 10) kind = 'inaccuracy';
  else if (loss < 20) kind = 'mistake';
  else kind = 'blunder';
  const accuracy = Math.min(100, Math.max(0, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));
  return { kind, loss, accuracy, chanceBefore: chance(before), chanceAfter: chance(after) };
}
// The search after a move sees one move further than the search before it. Trust the
// later one when the two clearly disagree and the played move was either better than
// predicted or the engine's own first choice.
function settle(game) {
  const { raw, moves } = game;
  const evals = game.evals = raw.slice();
  game.verdicts = [];
  for (let i = moves.length - 1; i >= 0; i--) {
    const before = evals[i], after = evals[i + 1], move = moves[i];
    if (!before || !after) continue;
    const sign = move.color === 'w' ? 1 : -1;
    const gap = sign * (winPct(after) - winPct(before));
    if (gap > 5 || (gap < -5 && before.pv[0] === move.lan)) {
      const better = evals[i] = { depth: before.depth, pv: [move.lan, ...after.pv] };
      if (after.mate !== undefined) better.mate = after.over ? sign : after.mate + (after.mate * sign > 0 ? sign : 0);
      else better.cp = after.cp;
    }
    game.verdicts[i + 1] = judge(move, evals[i], after);
  }
}
function pvToSan(fen, pv, max = 6) {
  const c = new Chess(fen);
  const out = [];
  for (const uci of pv.slice(0, max)) {
    try { out.push(c.move(uci).san); } catch { break; }
  }
  return out;
}

// ---------- State ----------
const S = {
  user: '', archives: [], game: null, ply: 0, flipped: false,
  explore: null, selected: null, run: 0,
};
let reviewEngines = [];
let exploreEngine = null;

// ---------- chess.com ----------
async function getJson(url) {
  let res;
  try { res = await fetch(url); }
  catch { throw new Error('Could not reach chess.com. Check your connection, or paste the game below.'); }
  if (res.status === 404) throw new Error('chess.com has no player with that username.');
  if (!res.ok) throw new Error(`chess.com answered with an error (${res.status}). Try again in a minute.`);
  return res.json();
}
let listRun = 0;
async function loadPlayer(name) {
  const run = ++listRun;
  S.user = name.toLowerCase();
  S.archives = [];
  $('games').replaceChildren();
  $('older').hidden = true;
  $('status').textContent = 'Loading games…';
  try {
    const data = await getJson(`https://api.chess.com/pub/player/${encodeURIComponent(S.user)}/games/archives`);
    if (run !== listRun) return;
    S.archives = data.archives;
    store.set('chess-review-user', name);
    await loadOlder();
  } catch (e) { if (run === listRun) $('status').textContent = e.message; }
}
// Loads whole months, newest first, until at least ten more games are listed.
async function loadOlder() {
  const run = listRun;
  $('older').disabled = true;
  let added = 0;
  try {
    while (added < 10 && S.archives.length) {
      const { games } = await getJson(S.archives.at(-1));
      if (run !== listRun) return;
      S.archives.pop();
      const playable = games.filter(g => g.rules === 'chess' && g.pgn).reverse();
      $('games').append(...playable.map(gameRow));
      added += playable.length;
    }
    $('status').textContent = $('games').children.length ? 'Pick a game to review.' : 'No standard chess games found for this player.';
  } catch (e) { if (run === listRun) $('status').textContent = e.message; }
  if (run !== listRun) return;
  $('older').disabled = false;
  $('older').hidden = !S.archives.length;
}
function gameRow(g) {
  const mine = g.white.username.toLowerCase() === S.user ? 'white' : 'black';
  const me = g[mine];
  const them = g[mine === 'white' ? 'black' : 'white'];
  const result = me.result === 'win' ? 'Won' : them.result === 'win' ? 'Lost' : 'Draw';
  const date = new Date(g.end_time * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  return h('button', { className: 'game', onclick: () => openGame(g.pgn) },
    h('span', { className: 'result ' + result }, result),
    h('span', {}, `vs ${them.username} `, h('small', {}, `(${them.rating}), you played ${mine}`)),
    h('small', {}, `${g.time_class} · ${date}`));
}

// ---------- Reviewing a game ----------
function openGame(pgn) {
  const chess = new Chess();
  try { chess.loadPgn(pgn); }
  catch { $('status').textContent = 'That game could not be read. Make sure you copied the whole PGN.'; return; }
  const moves = chess.history({ verbose: true });
  if (!moves.length) { $('status').textContent = 'That game has no moves to review.'; return; }
  const replay = new Chess(moves[0].before);
  const terminal = [null];
  for (const m of moves) {
    m.onlyMove = replay.moves().length === 1;
    replay.move(m.lan);
    terminal.push(finalEval(replay));
  }
  const head = chess.getHeaders();
  const side = c => ({ name: head[c] || c, elo: head[c + 'Elo'] });
  S.game = { moves, terminal, start: moves[0].before, white: side('White'), black: side('Black'), result: head.Result || '*', raw: [], evals: [], verdicts: [] };
  S.me = !S.user ? null : S.game.white.name.toLowerCase() === S.user ? 'w' : S.game.black.name.toLowerCase() === S.user ? 'b' : null;
  S.flipped = S.me === 'b';
  S.ply = 0;
  S.explore = S.selected = null;
  $('status').textContent = '';
  $('picker').hidden = true;
  $('review').hidden = false;
  document.body.classList.add('reviewing');
  // Lets the phone's Back button or gesture return to the list of games.
  history.pushState({ review: true }, '');
  scrollTo(0, 0);
  buildMoveList();
  render();
  analyse();
}
async function analyse() {
  const run = ++S.run;
  const game = S.game;
  const depth = Number($('depth').value);
  game.raw = [];
  settle(game);
  reviewEngines.forEach(e => e.stop());
  const total = game.moves.length + 1;
  let nextIndex = 0, done = 0;
  const wanted = () => run === S.run;
  const progress = () => { $('progress').textContent = done < total ? `Analysing… ${Math.round(100 * done / total)}%` : 'Analysis complete'; };
  progress();
  render();
  const lans = game.moves.map(m => m.lan);
  const startsWhite = game.start.split(' ')[1] === 'w';
  async function work(engine) {
    while (wanted() && nextIndex < total) {
      const i = nextIndex++;
      const ev = game.terminal[i] ??
        await engine.search(game.start, lans.slice(0, i), (i % 2 === 0) === startsWhite, depth, { wanted });
      if (!wanted()) return;
      game.raw[i] = ev;
      done++;
      settle(game);
      progress();
      render();
    }
  }
  try {
    const count = Math.min(4, Math.max(1, Math.floor((navigator.hardwareConcurrency || 2) / 2)));
    while (reviewEngines.length < count) reviewEngines.push(new Engine());
    await Promise.all(reviewEngines.map(work));
  } catch (e) {
    if (!wanted()) return;
    S.run++;
    reviewEngines.forEach(x => x.worker.terminate());
    reviewEngines = [];
    $('progress').textContent = e.message;
  }
}

// ---------- Trying out other moves ----------
function explore(ply, moves) {
  S.selected = null;
  const chess = new Chess(plyFen(ply));
  const sans = moves.map(m => chess.move(m).san);
  const x = S.explore = { ply, moves, sans, chess, ev: finalEval(chess) };
  exploreEngine?.stop();
  render();
  if (x.ev) return;
  exploreEngine ??= new Engine();
  const wanted = () => S.explore === x;
  const show = ev => { if (ev && wanted()) { x.ev = ev; render(); } };
  exploreEngine.search(plyFen(ply), moves, chess.turn() === 'w', 18, { wanted, onInfo: ev => { if (ev.depth >= 10) show(ev); } })
    .then(show, e => { $('progress').textContent = e.message; });
}
function plyFen(ply) { return ply ? S.game.moves[ply - 1].after : S.game.start; }
function currentChess() { return S.explore?.chess ?? new Chess(plyFen(S.ply)); }
function clickSquare(sq) {
  const chess = currentChess();
  if (S.selected) {
    const move = chess.moves({ square: S.selected, verbose: true }).find(m => m.to === sq);
    if (move) {
      // Promotions always become a queen.
      const uci = move.from + move.to + (move.promotion ? 'q' : '');
      const base = S.explore ?? { ply: S.ply, moves: [] };
      explore(base.ply, [...base.moves, uci]);
      return;
    }
  }
  S.selected = chess.get(sq)?.color === chess.turn() && sq !== S.selected ? sq : null;
  render();
}

// ---------- Navigation ----------
function go(ply) {
  if (!S.game) return;
  S.ply = Math.max(0, Math.min(S.game.moves.length, ply));
  S.explore = S.selected = null;
  exploreEngine?.stop();
  render();
}
function step(d) {
  const x = S.explore;
  if (!x) return go(S.ply + d);
  if (d > 0) return;
  if (x.moves.length > 1) explore(x.ply, x.moves.slice(0, -1)); else go(S.ply);
}
function mistakes() {
  return S.game.moves.map((m, i) => i + 1).filter(p =>
    BAD.includes(S.game.verdicts[p]?.kind) && (!S.me || S.game.moves[p - 1].color === S.me));
}

// ---------- Drawing ----------
const PIECE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const COLOR = { w: 'white', b: 'black' };

function render() {
  if (!S.game || $('review').hidden) return;
  drawBoard();
  drawEvalBar();
  drawPlayers();
  drawCoach();
  drawGraph();
  drawSummary();
  drawMoveMarks();
  $('next-mistake').disabled = !mistakes().length;
  $('next-mistake').textContent = S.me ? 'My next mistake' : 'Next mistake';
}
function drawBoard() {
  const chess = currentChess();
  const last = S.explore ? S.explore.chess.history({ verbose: true }).at(-1) : S.game.moves[S.ply - 1];
  const verdict = S.explore ? null : S.game.verdicts[S.ply];
  const targets = S.selected ? chess.moves({ square: S.selected, verbose: true }).map(m => m.to) : [];
  const focused = document.activeElement?.dataset?.sq;
  const squares = [];
  for (let i = 0; i < 64; i++) {
    const row = S.flipped ? 7 - (i >> 3) : i >> 3;
    const col = S.flipped ? 7 - (i & 7) : i & 7;
    const sq = 'abcdefgh'[col] + (8 - row);
    const piece = chess.get(sq);
    const el = h('button', { className: `sq ${(row + col) % 2 ? 'dark' : 'light'}`, onclick: () => clickSquare(sq) });
    el.dataset.sq = sq;
    el.setAttribute('aria-label', sq + (piece ? ` ${COLOR[piece.color]} ${PIECE[piece.type]}` : ''));
    if (last && (sq === last.from || sq === last.to)) {
      el.classList.add('hl');
      if (verdict) el.style.setProperty('--hl', `var(--${verdict.kind})`);
    }
    if (sq === S.selected) el.classList.add('selected');
    if (targets.includes(sq)) el.classList.add('target');
    if ((i & 7) === 0) el.append(h('span', { className: 'coord rank' }, sq[1]));
    if (i >= 56) el.append(h('span', { className: 'coord file' }, sq[0]));
    if (piece) el.append(h('span', { className: `piece ${PIECE[piece.type]} ${COLOR[piece.color]}` }));
    if (verdict && sq === last.to) el.append(badge(verdict.kind));
    squares.push(el);
  }
  $('board').replaceChildren(...squares);
  if (focused) $('board').querySelector(`[data-sq="${focused}"]`)?.focus();

  // Green arrow: what should have been played, or the best move when trying things out.
  let best = null;
  if (S.explore) best = S.explore.ev?.pv[0];
  else if (verdict && !['best', 'forced'].includes(verdict.kind)) best = S.game.evals[S.ply - 1].pv[0];
  drawArrow(best);
}
function drawArrow(uci) {
  if (!uci) { $('arrows').innerHTML = ''; return; }
  const at = sq => {
    const x = sq.charCodeAt(0) - 97 + .5, y = 8.5 - Number(sq[1]);
    return S.flipped ? [8 - x, 8 - y] : [x, y];
  };
  const [x1, y1] = at(uci.slice(0, 2)), [x2, y2] = at(uci.slice(2, 4));
  const len = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / len, uy = (y2 - y1) / len;
  const bx = x2 - ux * .4, by = y2 - uy * .4;
  $('arrows').innerHTML = `<g opacity=".85" style="fill:var(--best);stroke:var(--best)">
    <line x1="${x1}" y1="${y1}" x2="${bx}" y2="${by}" stroke-width=".16" stroke-linecap="round"/>
    <polygon stroke="none" points="${x2},${y2} ${bx - uy * .24},${by + ux * .24} ${bx + uy * .24},${by - ux * .24}"/></g>`;
}
function drawEvalBar() {
  const ev = S.explore ? S.explore.ev : S.game.evals[S.ply];
  const pct = ev ? winPct(ev) : 50;
  const fill = $('eval-fill'), text = $('eval-text');
  fill.style.height = pct + '%';
  fill.style.top = S.flipped ? '0' : 'auto';
  fill.style.bottom = S.flipped ? 'auto' : '0';
  text.textContent = evalText(ev);
  // The number sits at the end that belongs to whoever is ahead.
  const atBottom = (pct >= 50) !== S.flipped;
  text.style.top = atBottom ? 'auto' : '3px';
  text.style.bottom = atBottom ? '3px' : 'auto';
  text.style.color = pct >= 50 ? '#23221f' : '#fff';
}
function drawPlayers() {
  const { white, black } = S.game;
  const fill = (el, p, colour) => el.replaceChildren(h('span', {}, p.name, ' ', h('small', {}, p.elo ? `(${p.elo}) ` : '', colour)));
  fill($(S.flipped ? 'top-player' : 'bottom-player'), white, 'White');
  fill($(S.flipped ? 'bottom-player' : 'top-player'), black, 'Black');
}
function lineRow(title, ply, pv, kind) {
  const sans = pvToSan(plyFen(ply), pv);
  if (!sans.length) return null;
  const row = h('div', { className: 'line' }, h('b', {}, title),
    ...sans.map((san, i) => h('button', { title: 'Show on the board', onclick: () => explore(ply, pv.slice(0, i + 1)) }, san)));
  row.style.setProperty('--c', `var(--${kind})`);
  return row;
}
function drawCoach() {
  const g = S.game;
  let content;
  if (S.explore) {
    const x = S.explore;
    const best = x.ev?.pv.length ? pvToSan(x.chess.fen(), x.ev.pv, 5).join(' ') : '';
    const status = x.chess.isCheckmate() ? 'Checkmate.' : x.ev?.over ? 'Draw.' : x.ev ? `Evaluation ${evalText(x.ev)}. Best continuation: ${best}` : 'Thinking…';
    content = [h('h2', {}, 'Trying out moves'), h('p', {}, x.sans.join(' ')), h('p', {}, status),
      h('button', { className: 'primary', onclick: () => go(S.ply) }, 'Back to the game')];
  } else if (!S.ply) {
    content = [h('h2', {}, 'Start of the game'),
      h('p', {}, 'Step through with ▶ or the arrow keys, or jump straight to a mistake. The green arrow shows the best move.'),
      h('p', {}, 'You can also move the pieces yourself to test an idea, and the engine will evaluate it.')];
  } else {
    const m = g.moves[S.ply - 1], v = g.verdicts[S.ply];
    if (!v) content = [h('h2', {}, m.san), h('p', {}, 'Still analysing this move…')];
    else {
      const before = g.evals[S.ply - 1], after = g.evals[S.ply];
      const who = S.me ? (m.color === S.me ? 'You' : 'Your opponent') : m.color === 'w' ? 'White' : 'Black';
      const sign = m.color === 'w' ? 1 : -1;
      const bad = BAD.includes(v.kind);
      const mateBefore = (before.mate ?? 0) * sign, mateAfter = (after.mate ?? 0) * sign;
      let why;
      if (after.over) why = m.san.endsWith('#') ? 'Checkmate.' : 'The game is drawn.';
      else if (mateBefore > 0 && mateAfter <= 0) why = `${who} missed a forced checkmate in ${mateBefore}.`;
      else if (mateAfter < 0 && mateBefore >= 0) why = `This allows a forced checkmate in ${-mateAfter}.`;
      else if (bad) why = `Winning chances fell from ${Math.round(v.chanceBefore)}% to ${Math.round(v.chanceAfter)}%.`;
      else if (v.kind === 'forced') why = 'This was the only legal move.';
      else if (v.kind === 'best') why = `The engine's first choice. Evaluation ${evalText(after)}.`;
      else why = `Close to the best move. Evaluation ${evalText(after)}.`;
      content = [h('h2', {}, badge(v.kind), `${m.san}: ${KINDS[v.kind].name}`), h('p', {}, why),
        ['best', 'forced'].includes(v.kind) ? null : lineRow('Best was (click to play it out)', S.ply - 1, before.pv, 'best'),
        bad && after.pv.length ? lineRow('How it gets punished', S.ply, after.pv, v.kind) : null];
    }
  }
  $('coach').replaceChildren(...content.filter(Boolean));
}
function drawGraph() {
  const g = S.game, n = g.moves.length;
  let known = '';
  let lastPct = 50;
  for (let i = 0; i <= n; i++) {
    if (g.evals[i]) lastPct = winPct(g.evals[i]);
    known += ` ${i},${100 - lastPct}`;
  }
  $('graph').innerHTML = `<svg viewBox="0 0 ${n} 100" preserveAspectRatio="none"><polygon fill="#f5f4ef" points="0,100${known} ${n},100"/>
    <line x1="0" x2="${n}" y1="50" y2="50" stroke="#8a867b" vector-effect="non-scaling-stroke"/></svg>`;
  g.verdicts.forEach((v, p) => {
    if (v.kind !== 'mistake' && v.kind !== 'blunder') return;
    const dot = h('i');
    dot.style.cssText = `left:${100 * p / n}%;top:${Math.min(94, Math.max(6, 100 - winPct(g.evals[p])))}%;--c:var(--${v.kind})`;
    $('graph').append(dot);
  });
  const cursor = h('div', { className: 'cursor' });
  cursor.style.left = 100 * S.ply / n + '%';
  $('graph').append(cursor);
}
function drawSummary() {
  const g = S.game;
  const by = { w: [], b: [] };
  g.verdicts.forEach((v, p) => by[g.moves[p - 1].color].push(v));
  const acc = vs => vs.length ? (vs.reduce((s, v) => s + v.accuracy, 0) / vs.length).toFixed(1) : '–';
  const row = (label, f, className = '') => h('tr', { className }, h('td', {}, ...label), h('td', {}, f(by.w)), h('td', {}, f(by.b)));
  $('summary').replaceChildren(h('table', {},
    h('tr', {}, h('td'), h('th', {}, g.white.name), h('th', {}, g.black.name)),
    row(['Accuracy'], acc, 'acc'),
    ...Object.keys(KINDS).filter(k => k !== 'forced').map(k =>
      row([badge(k), ' ' + KINDS[k].name], vs => String(vs.filter(v => v.kind === k).length)))));
}
function buildMoveList() {
  const cells = [];
  S.game.moves.forEach((m, i) => {
    const number = m.before.split(' ')[5];
    if (m.color === 'w' || i === 0) cells.push(h('span', { className: 'no' }, number + '.'));
    if (m.color === 'b' && i === 0) cells.push(h('span', {}, '…'));
    const b = h('button', { onclick: () => go(i + 1) }, m.san);
    b.dataset.ply = i + 1;
    cells.push(b);
  });
  $('moves').replaceChildren(...cells);
}
function drawMoveMarks() {
  for (const b of $('moves').querySelectorAll('button')) {
    const ply = Number(b.dataset.ply), v = S.game.verdicts[ply];
    b.querySelector('.badge')?.remove();
    if (v && (BAD.includes(v.kind) || v.kind === 'best')) b.append(badge(v.kind));
    const current = ply === S.ply;
    if (current && !b.classList.contains('current')) {
      const box = $('moves');
      box.scrollTop = b.offsetTop - box.clientHeight / 2;
    }
    b.classList.toggle('current', current);
  }
}

// ---------- Wiring ----------
$('user-form').onsubmit = e => {
  e.preventDefault();
  if (S.game) history.back();
  loadPlayer($('username').value.trim());
};
$('older').onclick = loadOlder;
$('pgn-form').onsubmit = e => { e.preventDefault(); openGame($('pgn').value); };
$('sample').onclick = () => openGame(`[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`);
function closeReview() {
  S.run++;
  S.game = S.explore = null;
  reviewEngines.forEach(e => e.stop());
  exploreEngine?.stop();
  $('review').hidden = true;
  $('picker').hidden = false;
  document.body.classList.remove('reviewing');
}
$('back').onclick = () => history.back();
addEventListener('popstate', e => {
  // Forward would land on a game that is no longer loaded, so only Back does anything.
  if (S.game && !e.state?.review) closeReview();
});
if (history.state?.review) history.replaceState(null, '');
$('depth').onchange = () => { store.set('chess-review-depth', $('depth').value); analyse(); };
$('first').onclick = () => go(0);
$('prev').onclick = () => step(-1);
$('next').onclick = () => step(1);
$('last').onclick = () => go(S.game.moves.length);
$('flip').onclick = () => { S.flipped = !S.flipped; render(); };
$('next-mistake').onclick = () => { const all = mistakes(); go(all.find(p => p > S.ply) ?? all[0]); };
$('graph').onclick = e => {
  const r = $('graph').getBoundingClientRect();
  go(Math.round((e.clientX - r.left) / r.width * S.game.moves.length));
};
document.addEventListener('keydown', e => {
  if (!S.game || e.target.matches('input, textarea, select')) return;
  const act = { ArrowLeft: () => step(-1), ArrowRight: () => step(1), Home: () => go(0), End: () => go(S.game.moves.length) }[e.key];
  if (act) { e.preventDefault(); act(); }
});

const savedDepth = store.get('chess-review-depth');
if (savedDepth) $('depth').value = savedDepth;
const savedUser = store.get('chess-review-user');
if (savedUser) { $('username').value = savedUser; loadPlayer(savedUser); }
else $('username').focus();
