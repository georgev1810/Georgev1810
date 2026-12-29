// Plays every puzzle through the real UI in Chromium. usage: node ui_test.js [shotsDir]
const { chromium } = require('playwright'), path = require('path'), assert = require('assert');
const url = 'file://' + path.resolve(__dirname, '../app/src/main/assets/index.html'), shots = process.argv[2];
(async () => {
  const br = await chromium.launch(), errs = [];
  const ctx = o => br.newContext({ viewport: { width: 393, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: shots ? 2 : 1, ...o });
  const open = async o => { const p = await (await ctx(o)).newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text())); await p.goto(url); return p; };
  const shot = (p, n) => shots && p.screenshot({ path: `${shots}/${n}.png` });
  const xy = (p, s) => p.evaluate(s => { const [x, y] = cur.b.xy(s), r = cur.b.el.getBoundingClientRect(); return [r.x + (x + .5) * cur.b.sq, r.y + (y + .5) * cur.b.sq]; }, s);
  const tapMove = async (p, u) => { await p.touchscreen.tap(...await xy(p, u.slice(0, 2))); await p.touchscreen.tap(...await xy(p, u.slice(2, 4))); if (u[4]) await p.click(`.promo [aria-label=${{ q: 'Queen', r: 'Rook', n: 'Knight', b: 'Bishop' }[u[4]]}]`); };
  const ready = p => p.waitForFunction(() => cur && cur.turn);

  // 1. a person's path: home, level, wrong move, hint, solve, next
  let p = await open(); await shot(p, '1-home');
  await p.tap('[data-open="level:easy"]'); await shot(p, '2-level'); await p.tap('.btn.go'); await ready(p);
  let z = await p.evaluate(() => ({ l: cur.p.l, bad: cur.c.moves({ verbose: true }).find(m => m.from + m.to !== cur.p.l[0].slice(0, 4) && !m.promotion && !m.san.includes('#') && !(cur.p.a && cur.p.a[0].includes(m.from + m.to))) }));
  await p.touchscreen.tap(...await xy(p, z.l[0].slice(0, 2))); await shot(p, '3-selected'); await p.touchscreen.tap(...await xy(p, z.l[0].slice(0, 2)));
  await tapMove(p, z.bad.from + z.bad.to); await p.waitForTimeout(400); await shot(p, '4-wrong');
  assert(await p.evaluate(() => st.rating < 1000 && st.done[cur.p.id] === 3)); await ready(p);
  await p.tap('[data-p=hint]'); await p.tap('[data-p=hint]'); await shot(p, '5-hint');
  for (let i = 0; i < z.l.length; i += 2) { await ready(p); await tapMove(p, z.l[i]); }
  await p.waitForFunction(() => cur.over); assert.equal(await p.evaluate(() => st.done[cur.p.id]), 2); await p.waitForTimeout(400); await shot(p, '6-solved');
  await p.tap('[data-p=prev]'); await p.tap('[data-p=fwd]'); await p.tap('[data-p=next]'); await ready(p);
  assert.equal(await p.evaluate(() => cur.i), 1);
  // mouse drag, then solution, then rotation and back
  z = await p.evaluate(() => cur.p.l); let a = await xy(p, z[0].slice(0, 2)), b = await xy(p, z[0].slice(2, 4));
  await p.mouse.move(...a); await p.mouse.down(); await p.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { steps: 4 }); await p.mouse.move(...b, { steps: 4 }); await p.mouse.up();
  assert(await p.evaluate(() => cur.k > 0), 'drag plays a move');
  await p.evaluate(() => { appBack(); appBack(); }); assert.equal(await p.evaluate(() => view.n), 'home'); assert.equal(await p.evaluate(() => appBack()), false);
  await p.tap('[data-tab=games]'); await shot(p, '7-games'); await p.tap('[data-open="game:0"]'); await shot(p, '8-game'); await p.tap('.btn.go'); await ready(p);
  await p.tap('[data-p=hint]'); await p.tap('[data-p=show]'); await p.waitForFunction(() => cur.over); await p.waitForTimeout(300); await shot(p, '9-solution');
  await p.setViewportSize({ width: 780, height: 360 }); await p.waitForTimeout(200); await shot(p, '10-landscape');
  const fits = () => p.evaluate(() => { const r = $('#bd').getBoundingClientRect(), f = $('#foot').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && f.bottom <= innerHeight + 1 && $('#info').clientHeight > 20; });
  assert(await fits(), 'landscape fits');
  for (const [w, h] of [[320, 568], [360, 640], [412, 915], [800, 1200]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(100); assert(await fits(), `fits ${w}x${h}`); if (w === 320) await shot(p, '11-small'); }
  await p.setViewportSize({ width: 393, height: 780 });
  // progress survives a restart
  const r0 = await p.evaluate(() => JSON.stringify(st)); await p.reload(); assert.equal(await p.evaluate(() => JSON.stringify(st)), r0);
  await p.tap('[data-tab=settings]'); await p.tap('[data-theme=brown]'); await p.tap('[data-tog=sound]'); await shot(p, '12-settings');
  await p.tap('[data-a=reset]'); await shot(p, '13-reset'); await p.tap('[data-a=wipe]'); assert.equal(await p.evaluate(() => Object.keys(st.done).length), 0);

  // 2. every puzzle solves through the board, four pages at once, with timers sped up
  const n = await p.evaluate(() => PUZZLES.length), pages = await Promise.all([0, 1, 2, 3].map(() => open({ deviceScaleFactor: 1 })));
  await Promise.all(pages.map(async (q, w) => {
    await q.evaluate(() => { const T = setTimeout; window.setTimeout = (f, t) => T(f, t / 60); st.set.sound = false; });
    for (let i = w; i < n; i += 4) {
      const l = await q.evaluate(i => { const x = PUZZLES[i]; go('puzzle', { key: 'level:' + x.d, i: setOf('level:' + x.d).items.indexOf(x) }, false); return x.l; }, i);
      for (let k = 0; k < l.length; k += 2) { await q.waitForFunction(k => cur.turn && cur.k === k, k, { polling: 10, timeout: 5000 }).catch(() => { throw Error('stuck on puzzle ' + i); }); await tapMove(q, l[k]); }
      assert(await q.evaluate(() => cur.over && st.done[cur.p.id] === 1), 'puzzle ' + i + ' not credited');
    }
  }));
  await pages[0].tap('.ib'); await pages[0].tap('[data-tab=stats]').catch(() => { }); await pages[0].evaluate(() => tab('stats')); await shot(pages[0], '14-stats');
  assert.deepEqual(errs, []); console.log(`PASS: UI flow, 5 screen sizes, ${n}/${n} puzzles solved through the board`); await br.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
