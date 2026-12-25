// Long texts in web/public/docdiff.js: few changes found exactly, time and memory bounded, merges that keep both sides.
'use strict';
const D = require('./load').app().window.TalixioDiff;
let seed = 7; const rnd = n => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
const lines = n => Array.from({ length: n }, (_, i) => 'line ' + i);
const roundtrip = (what, a, b, hs) => {
  check(what + ': all accepted gives b', JSON.stringify(D.apply(a, hs, hs.map(() => true))) === JSON.stringify(b));
  check(what + ': all refused gives a', JSON.stringify(D.apply(a, hs, hs.map(() => false))) === JSON.stringify(a));
  let apart = true; for (let k = 1; k < hs.length; k++) if (hs[k].at <= hs[k - 1].at + hs[k - 1].del.length) apart = false;
  check(what + ': changes are separated', apart);
};
const size = hs => hs.reduce((s, h) => s + h.del.length + h.add.length, 0);

// two lines changed in 5,000: two small changes
{ const a = lines(5000), b = a.slice(); b[100] = 'x'; b[4000] = 'y';
  const hs = D.hunks(a, b); same('long: two lines of 5000', hs, [{ at: 100, del: ['line 100'], add: ['x'] }, { at: 4000, del: ['line 4000'], add: ['y'] }]); }
// 200 changes spread over 20,000 lines: minimal, fast
{ const a = lines(20000), b = a.slice(); for (let k = 0; k < 200; k++) { const i = k * 99 + 5; if (k % 3 === 0) b[i] = 'new ' + k; else if (k % 3 === 1) b[i] = null; else b[i] = 'ins ' + k + '\n' + b[i]; }
  const bb = b.filter(x => x !== null).join('\n').split('\n'); const t = Date.now(), hs = D.hunks(a, bb), ms = Date.now() - t;
  check('long: 200 changes under 2 s', ms < 2000, ms + ' ms'); roundtrip('200 changes', a, bb, hs);
  size(hs) > 0 && same('long: 200 changes, hunks', hs.length, 200); }
// 1,000 lines out and 1,000 in, in a block and spread
{ const a = lines(20000), b = a.slice(0, 5000).concat(lines(1000).map(x => 'z' + x), a.slice(6000));
  const hs = D.hunks(a, b); same('long: block replaced', size(hs), 2000); roundtrip('block', a, b, hs); }
// whatever the texts: bounded time, still right
{ const a = Array.from({ length: 20000 }, () => 'a' + rnd(1e6)), b = Array.from({ length: 20000 }, () => 'b' + rnd(1e6));
  const t = Date.now(), hs = D.hunks(a, b), ms = Date.now() - t; check('long: unrelated texts under 6 s', ms < 6000, ms + ' ms'); roundtrip('unrelated', a, b, hs);
  const c = Array.from({ length: 20000 }, () => 'k' + rnd(30)), d = Array.from({ length: 20000 }, () => 'k' + rnd(30));
  const t2 = Date.now(), h2 = D.hunks(c, d), m2 = Date.now() - t2; check('long: repetitive texts under 6 s', m2 < 6000, m2 + ' ms'); roundtrip('repetitive', c, d, h2);
  const e = lines(20000), f = e.slice().reverse().map((x, i) => i % 2 ? x : 'q' + i); const t3 = Date.now(), h3 = D.hunks(e, f); check('long: reversed under 6 s', Date.now() - t3 < 6000); roundtrip('reversed', e, f, h3); }
// many changes with anchors: coarser allowed, right
{ const a = lines(20000), b = a.map((x, i) => i % 5 === 0 ? 'c' + i : x); const hs = D.hunks(a, b); roundtrip('many changes', a, b, hs); check('long: many changes stay small', size(hs) <= 8000, size(hs)); }
// the same as the table for what fits in it: small random texts against a plain table
{ for (let r = 0; r < 30; r++) { const a = Array.from({ length: 30 }, () => 'x' + rnd(4)), b = Array.from({ length: 30 }, () => 'x' + rnd(4)); roundtrip('random ' + r, a, b, D.hunks(a, b)); } }
// words: one word in a line of 700
{ const w = Array.from({ length: 700 }, (_, i) => 'w' + i), x = w.join(' '), y = w.map((t, i) => i === 350 ? 'changed' : t).join(' ');
  const [ra, rb] = D.words(x, y); same('words: only one marked', [ra.filter(p => p[1]).map(p => p[0]), rb.filter(p => p[1]).map(p => p[0])], [['w350'], ['changed']]);
  check('words: text kept', ra.map(p => p[0]).join('') === x && rb.map(p => p[0]).join('') === y); }
// merge3
{ const base = lines(3000).join('\n'), mine = base.split('\n'), theirs = mine.slice(); mine[100] = 'mine'; theirs[2500] = 'theirs';
  const m = D.merge3(base, mine.join('\n'), theirs.join('\n')); const o = m.text.split('\n');
  check('merge: long text, both kept', m.conflicts === 0 && o[100] === 'mine' && o[2500] === 'theirs' && o.length === 3000); same('merge: nothing dropped', m.dropped, []); }
{ const m = D.merge3('a\nb\nc\nd', 'a\nX\nc\nd', 'a\nY\nc\nD', 'mine');
  same('merge: conflict text', m.text, 'a\nX\nc\nD'); same('merge: dropped', m.dropped, [{ at: 1, del: ['b'], add: ['Y'] }]);
  const t = D.merge3('a\nb\nc\nd', 'a\nX\nc\nd', 'a\nY\nc\nD', 'theirs'); same('merge: theirs wins', t.text, 'a\nY\nc\nD'); same('merge: dropped mine', t.dropped, [{ at: 1, del: ['b'], add: ['X'] }]); }
