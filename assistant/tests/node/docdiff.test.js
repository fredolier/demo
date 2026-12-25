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
  const mk = n => Array.from({ length: n }, (_, i) => 'line ' + i);
  const edit = (a, pos) => { const b = a.slice(); for (const p of pos) b[p] = 'X' + p; return b; };
  const a = mk(20000), pos = Array.from({ length: 200 }, (_, i) => i * 97 + 5), b = edit(a, pos);
  let t = Date.now(); const h = D.hunks(a, b);
  check('diff long: 200 separate changes', h.length === 200 && h.every(c => c.del.length === 1 && c.add.length === 1), h.length);
  check('diff long: fast', Date.now() - t < 2000, Date.now() - t);
  same('diff long: apply all', D.apply(a, h, h.map(() => true)), b);
  same('diff long: apply none', D.apply(a, h, h.map(() => false)), a);
  const c = a.map((_, i) => 'Z' + i); t = Date.now(); const h2 = D.hunks(a, c);
  check('diff long: all different, right and fast', Date.now() - t < 6000 && D.apply(a, h2, [true]).join() === c.join() && D.apply(a, h2, [false]).join() === a.join());
  const ins = a.slice(0, 10000).concat(['n1', 'n2'], a.slice(10000)); same('diff long: insertion', D.hunks(a, ins), [{ at: 10000, del: [], add: ['n1', 'n2'] }]);
  const w1 = Array.from({ length: 700 }, (_, i) => 'w' + i).join(' '), w2 = w1.replace('w350', 'zzz');
  const r = D.words(w1, w2); check('words: one word in a long line', r[0].filter(p => p[1]).map(p => p[0]).join() === 'w350' && r[1].filter(p => p[1]).map(p => p[0]).join() === 'zzz');
  const base = mk(3000).join('\n'), mi = edit(mk(3000), [10]).join('\n'), th = edit(mk(3000), [2500]).join('\n');
  const mg = D.merge3(base, mi, th); check('merge long: both kept', mg.conflicts === 0 && mg.text === edit(mk(3000), [10, 2500]).join('\n') && mg.dropped.length === 0);
  const cf = D.merge3('a\nb\nc', 'a\nx\nc', 'a\ny\nc'); same('merge: dropped', cf.dropped, [{ at: 1, del: ['b'], add: ['y'] }]);
}
