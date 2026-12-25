// The difference between two texts (web/public/docdiff.js).
'use strict';
const D = require('./load').app().window.TalixioDiff;
const L = s => s.split('');
same('diff: a line changed', D.hunks(L('abc'), L('axc')), [{ at: 1, del: ['b'], add: ['x'] }]);
same('diff: a line added, another taken out', D.hunks(L('abcd'), L('aXbd')), [{ at: 1, del: [], add: ['X'] }, { at: 2, del: ['c'], add: [] }]);
same('diff: only the accepted changes', D.apply(L('abcd'), D.hunks(L('abcd'), L('aXbd')), [true, false]).join(''), 'aXbcd');
same('diff: the words that differ', D.words('one two', 'one six'), [[['one', false], [' ', false], ['two', true]], [['one', false], [' ', false], ['six', true]]]);
const m = D.merge3('a\nb\nc\nd', 'A\nb\nc\nd', 'a\nb\nc\nD');
check('merge: changes in different places are all kept', m.text === 'A\nb\nc\nD' && m.conflicts === 0, JSON.stringify(m));
check('merge: the same line changed twice, the side asked for wins', D.merge3('a\nb', 'a\nx', 'a\ny', 'theirs').text === 'a\ny' && D.merge3('a\nb', 'a\nx', 'a\ny').conflicts === 1);
// long texts
{
  const rnd = (() => { let x = 12345; return () => (x = (x * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; })();
  const mk = n => Array.from({ length: n }, (_, i) => 'line ' + i);
  const ok = (a, b, h) => D.apply(a, h, h.map(() => true)).join('\n') === b.join('\n') && D.apply(a, h, h.map(() => false)).join('\n') === a.join('\n');
  const a = mk(20000), b = a.slice();
  for (let i = 0; i < 100; i++) b[100 + i * 190] = 'changed ' + i;
  let t = Date.now(), h = D.hunks(a, b);
  check('diff: 200 spread changes, fast and minimal', Date.now() - t < 2000 && h.length === 100 && ok(a, b, h), Date.now() - t);
  const c = a.slice(); c.splice(5, 0, 'x'); c.splice(15000, 3); c[2500] = 'y';
  h = D.hunks(a, c);
  check('diff: few changes in 20000 lines', h.length === 3 && ok(a, c, h));
  const x = Array.from({ length: 20000 }, () => 'a' + Math.floor(rnd() * 1e6)), y = Array.from({ length: 20000 }, () => 'b' + Math.floor(rnd() * 1e6));
  t = Date.now(); h = D.hunks(x, y);
  check('diff: unrelated texts, bounded time, still right', Date.now() - t < 6000 && ok(x, y, h), Date.now() - t);
  const z = a.slice(); for (let i = 0; i < 3000; i++) z[Math.floor(rnd() * 20000)] = 'r' + i;
  t = Date.now(); h = D.hunks(a, z);
  check('diff: many changes, still right', Date.now() - t < 6000 && ok(a, z, h), Date.now() - t);
  const w1 = Array.from({ length: 700 }, (_, i) => 'w' + i).join(' '), w2 = w1.replace('w350', 'zzz');
  const wr = D.words(w1, w2);
  check('words: one word in a long line', wr[0].filter(p => p[1]).map(p => p[0]).join('') === 'w350' && wr[1].filter(p => p[1]).map(p => p[0]).join('') === 'zzz');
  const base = mk(3000).join('\n'), ml = mk(3000), tl = mk(3000); ml[100] = 'M'; tl[2900] = 'T';
  const mg = D.merge3(base, ml.join('\n'), tl.join('\n'));
  check('merge: long text, both kept', mg.conflicts === 0 && mg.dropped.length === 0 && mg.text.includes('M') && mg.text.includes('\nT'));
  tl[100] = 'T2';
  const mc = D.merge3(base, ml.join('\n'), tl.join('\n'));
  same('merge: dropped', mc.dropped, [{ at: 100, del: ['line 100'], add: ['T2'] }]);
}
