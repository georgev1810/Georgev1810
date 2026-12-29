'use strict';
/* Touch chess board: DOM pieces moved only by GPU transforms. */
const FILES = 'abcdefgh';
class Board {
  constructor(el, { onMove, legal, owns, canMove, coords }) {
    Object.assign(this, { el, onMove, legal, owns, canMove });
    this.pieces = new Map(); this.flip = false; this.sel = null; this.coords = coords;
    el.classList.add('board');
    el.addEventListener('pointerdown', e => this.down(e));
    el.addEventListener('pointermove', e => this.move(e));
    el.addEventListener('pointerup', e => this.up(e));
    el.addEventListener('pointercancel', () => this.cancel());
  }
  size(px) { this.px = px; this.sq = px / 8; this.el.style.width = this.el.style.height = px + 'px'; this.el.style.setProperty('--sz', this.sq + 'px'); }
  xy(s) { let x = FILES.indexOf(s[0]), y = 8 - s[1]; return this.flip ? [7 - x, 7 - y] : [x, y]; }
  at(x, y) { x = Math.floor(x / this.sq); y = Math.floor(y / this.sq); if (x < 0 || y < 0 || x > 7 || y > 7) return null; if (this.flip) { x = 7 - x; y = 7 - y; } return FILES[x] + (8 - y); }
  // percent of own size, so it survives a resize
  tf(d, s) { const [x, y] = this.xy(s); d.style.transform = `translate(${x * 100}%,${y * 100}%)`; }
  background() {
    let r = '', t = '';
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if ((x + y) % 2 === 0) r += `M${x} ${y}h1v1h-1z`;
    if (this.coords) for (let i = 0; i < 8; i++) {
      const rank = this.flip ? i + 1 : 8 - i, file = FILES[this.flip ? 7 - i : i];
      t += `<text x=".05" y="${i + .25}" fill="var(--${i % 2 ? 'lt' : 'dk'})">${rank}</text><text x="${i + .95}" y="7.93" text-anchor="end" fill="var(--${i % 2 ? 'dk' : 'lt'})">${file}</text>`;
    }
    return `<svg class="bgd" viewBox="0 0 8 8"><path fill="var(--dk)" d="M0 0h8v8H0z"/><path fill="var(--lt)" d="${r}"/><g font-size=".22" font-weight="800">${t}</g></svg>`;
  }
  set(fen, flip = this.flip) {
    this.flip = flip; this.sel = null; this.drag = null;
    this.el.innerHTML = this.background(); this.pieces.clear();
    fen.split(' ')[0].split('/').forEach((row, r) => { let f = 0; for (const c of row) { if (c > '0' && c < '9') { f += +c; continue; } this.add(FILES[f++] + (8 - r), (c < 'a' ? 'w' : 'b') + c.toUpperCase()); } });
  }
  add(s, code) { const d = document.createElement('div'); d.className = 'p ' + code; d.code = code; this.tf(d, s); this.el.appendChild(d); this.pieces.set(s, d); }
  remove(s) { const d = this.pieces.get(s); if (d) { d.remove(); this.pieces.delete(s); } }
  /* m: chess.js verbose move */
  play(m, animate = true) {
    const go = (a, b) => { const d = this.pieces.get(a); if (!d) return; this.pieces.delete(a); this.remove(b); this.pieces.set(b, d); d.classList.toggle('an', animate); this.tf(d, b); };
    if (m.flags.includes('e')) this.remove(m.to[0] + m.from[1]);
    go(m.from, m.to);
    if (m.flags.includes('k')) go('h' + m.from[1], 'f' + m.from[1]);
    if (m.flags.includes('q')) go('a' + m.from[1], 'd' + m.from[1]);
    if (m.promotion) { const d = this.pieces.get(m.to); d.classList.remove(d.code); d.code = m.color + m.promotion.toUpperCase(); d.classList.add(d.code); }
  }
  mark(cls, squares) { this.clear(cls); for (const s of squares) if (s) { const d = document.createElement('div'); d.className = 's ' + cls; this.tf(d, s); this.el.appendChild(d); } }
  clear(...cls) { cls.forEach(c => this.el.querySelectorAll(c === 'arrow' ? '.arrow' : c === 'badge' ? '.badge' : '.s.' + c).forEach(e => e.remove())); }
  badge(s, svg) { this.clear('badge'); const d = document.createElement('div'), [x, y] = this.xy(s); d.className = 'badge' + (x === 7 ? ' r' : '') + (y === 0 ? ' t' : ''); d.innerHTML = svg; this.tf(d, s); this.el.appendChild(d); }
  arrow(a, b) {
    this.clear('arrow'); const [x1, y1] = this.xy(a), [x2, y2] = this.xy(b), dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy), r = Math.atan2(dy, dx) * 180 / Math.PI, e = l - .1;
    this.el.insertAdjacentHTML('beforeend', `<svg class="arrow" viewBox="0 0 8 8"><path fill="#ffaa00" transform="translate(${x1 + .5} ${y1 + .5}) rotate(${r})" d="M.3 -.11H${e - .36}V-.27L${e} 0L${e - .36} .27V.11H.3Z"/></svg>`);
  }
  select(s) { this.sel = s; const mv = this.legal(s); this.mark('dot', mv.filter(m => !m.captured).map(m => m.to)); this.mark('cap', mv.filter(m => m.captured).map(m => m.to)); this.mark('pick', [s]); this.el.querySelectorAll('.pick').forEach(e => e.classList.add('hl')); }
  deselect() { this.sel = null; this.clear('dot', 'cap', 'pick', 'over'); }
  pos(e) { const r = this.el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  down(e) {
    if (e.target.closest('.promo,.shade') || !this.canMove() || this.drag) return;
    const [x, y] = this.pos(e), s = this.at(x, y); if (!s) return;
    if (this.sel && this.sel !== s && this.legal(this.sel).some(m => m.to === s)) { const f = this.sel; this.deselect(); this.onMove(f, s, true); return; }
    if (!this.owns(s)) { this.deselect(); return; }
    this.drag = { s, was: this.sel === s, x, y, on: false, d: this.pieces.get(s), id: e.pointerId };
    this.el.setPointerCapture(e.pointerId); this.select(s);
  }
  move(e) {
    const g = this.drag; if (!g || e.pointerId !== g.id) return; const [x, y] = this.pos(e);
    if (!g.on) { if (Math.hypot(x - g.x, y - g.y) < 6) return; g.on = true; g.d.classList.remove('an'); g.d.classList.add('drag'); }
    const k = e.pointerType === 'mouse' ? 1 : 1.5; // lift the piece above the finger
    g.d.style.transform = `translate(${x - this.sq / 2}px,${y - this.sq * (k === 1 ? .5 : .85)}px) scale(${k})`;
    const o = this.at(x, y); if (o !== g.o) { g.o = o; this.mark('over', [o]); }
  }
  up(e) {
    const g = this.drag; if (!g || e.pointerId !== g.id) return; this.drag = null; this.clear('over'); g.d.classList.remove('drag');
    if (!g.on) { if (g.was) this.deselect(); return; }
    const t = this.at(...this.pos(e));
    if (t && t !== g.s && this.legal(g.s).some(m => m.to === t)) { this.deselect(); this.tf(g.d, t); this.onMove(g.s, t, false); }
    else { g.d.classList.add('an'); this.tf(g.d, g.s); }
  }
  cancel() { const g = this.drag; if (!g) return; this.drag = null; g.d.classList.remove('drag'); this.tf(g.d, g.s); this.deselect(); }
  promote(to, color, cb) {
    const [x, y] = this.xy(to), sh = document.createElement('div'), p = document.createElement('div'); sh.className = 'shade'; p.className = 'promo';
    p.style.left = x * 12.5 + '%'; p.style[y === 0 ? 'top' : 'bottom'] = 0;
    // the tap that opened this menu also ends in a click: only react once a new press starts here
    let armed = false; const arm = () => { armed = true; }, done = v => { if (!armed) return; sh.remove(); p.remove(); cb(v); };
    sh.onpointerdown = p.onpointerdown = arm;
    for (const k of 'qnrb') { const b = document.createElement('button'); b.className = color + k.toUpperCase(); b.setAttribute('aria-label', { q: 'Queen', n: 'Knight', r: 'Rook', b: 'Bishop' }[k]); b.onclick = () => done(k); p.appendChild(b); }
    sh.onclick = () => done(null); this.el.append(sh, p);
  }
}
