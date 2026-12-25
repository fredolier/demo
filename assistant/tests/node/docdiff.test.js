// The difference between two texts (web/public/docdiff.js).
'use strict';
const D = require('./load').app().window.TalixioDiff;
const L = s => s.split('');
same('diff: a line changed', D.hunks(L('abc'), L('axc')), [{ at: 1, del: ['b'], add: ['x'] }]);
same('diff: a line added, another taken out', D.hunks(L('abcd'), L('aXbd')), [{ at: 1, del: [], add: ['X'] }, { at: 2, del: ['c'], add: [] }]);
same('diff: only the accepted changes', D.apply(L('abcd'), D.hunks(L('abcd'), L('aXbd')), [true, false]).join(''), 'aXbcd');
same('diff: the words that differ', D.words('one two', 'one six'), [[['one', false], [' ', false], ['two', true]], [['one', false], [' ', false], ['six', true]]]);
const m = D.merge3('a\nb\nc\nd', 'A\nb\nc\nd', 'a\nb\nc\nD');
check('merge: changes in different places are all kept', m.text === 'A\nb\nc\nD' && m.conflicts === 0 && Array.isArray(m.dropped) && m.dropped.length === 0, JSON.stringify(m));
check('merge: the same line changed twice, the side asked for wins', D.merge3('a\nb', 'a\nx', 'a\ny', 'theirs').text === 'a\ny' && D.merge3('a\nb', 'a\nx', 'a\ny').conflicts === 1);
check('merge: the losing side is kept in dropped', JSON.stringify(D.merge3('a\nb\nc', 'a\nX\nc', 'a\nY\nc', 'theirs').dropped) === JSON.stringify([{ at: 1, del: ['b'], add: ['X'] }])
  && JSON.stringify(D.merge3('a\nb\nc', 'a\nX\nc', 'a\nY\nc').dropped) === JSON.stringify([{ at: 1, del: ['b'], add: ['Y'] }]));
check('merge: both made the same change, nothing dropped', (() => { const r = D.merge3('a\nb', 'a\nx', 'a\nx'); return r.text === 'a\nx' && r.conflicts === 0 && r.dropped.length === 0; })());

const lines = n => Array.from({ length: n }, (_, i) => 'line-' + i);
// long text: two lines changed, each its own change; apply all gives b, none gives a
{
  const a = lines(2500), b = a.slice(); b[10] = 'ten'; b[2400] = 'end';
  const h = D.hunks(a, b);
  same('long diff: two separate one-line changes', h.map(x => [x.at, x.del.length, x.add.length]), [[10, 1, 1], [2400, 1, 1]]);
  check('long diff: apply all gives b', JSON.stringify(D.apply(a, h, h.map(() => true))) === JSON.stringify(b));
  check('long diff: apply none gives a', JSON.stringify(D.apply(a, h, h.map(() => false))) === JSON.stringify(a));
}
// long diff: 1,000 lines out and 1,000 in are still the smallest changes, spaced apart
{
  const a = lines(3000), b = [];
  for (let i = 0; i < 3000; i++) { if (i % 3 === 0) b.push('in-' + i); else b.push(a[i]); }
  const h = D.hunks(a, b);
  let del = 0, add = 0; for (const x of h) { del += x.del.length; add += x.add.length; }
  check('long diff: 1000 out and 1000 in minimal', del === 1000 && add === 1000 && h.length === 1000, JSON.stringify({ del, add, n: h.length }));
  check('long diff: changes are separated by an unchanged line', h.every((x, i) => i === 0 || h[i - 1].at + h[i - 1].del.length < x.at));
  check('long diff: apply all gives b', JSON.stringify(D.apply(a, h, h.map(() => true))) === JSON.stringify(b));
  check('long diff: apply none gives a', JSON.stringify(D.apply(a, h, h.map(() => false))) === JSON.stringify(a));
}
// 20,000 lines: fast enough, and many edits stay one change each
{
  const a = lines(20000), b = a.slice();
  for (let k = 0; k < 200; k++) b[Math.floor(k * 19999 / 199)] = 'changed-' + k;
  const t = Date.now(), h = D.hunks(a, b);
  check('long diff: 200 changes in 20000 lines', h.length === 200 && Date.now() - t < 2000, `${Date.now() - t}ms, ${h.length} changes`);
  check('long diff: 200 changes apply all gives b', JSON.stringify(D.apply(a, h, h.map(() => true))) === JSON.stringify(b));
}
// 20,000 lines, nothing in common: stays right and under the time limit
{
  const a = lines(20000), b = Array.from({ length: 20000 }, (_, i) => 'other-' + i);
  const t = Date.now(), h = D.hunks(a, b);
  check('long diff: unrelated 20000 lines under 6s', Date.now() - t < 6000, `${Date.now() - t}ms`);
  check('long diff: unrelated apply all gives b', JSON.stringify(D.apply(a, h, h.map(() => true))) === JSON.stringify(b));
  check('long diff: unrelated apply none gives a', JSON.stringify(D.apply(a, h, h.map(() => false))) === JSON.stringify(a));
}
// words: one word changed in a 700-word line marks only that word
{
  const x = Array.from({ length: 700 }, (_, i) => 'word' + i).join(' '), y = x.replace('word350', 'changed');
  const [ra, rb] = D.words(x, y);
  same('words: long line marks only the differing words', [ra.filter(w => w[1]).map(w => w[0]), rb.filter(w => w[1]).map(w => w[0])], [['word350'], ['changed']]);
  check('words: long line keeps both texts whole', ra.map(w => w[0]).join('') === x && rb.map(w => w[0]).join('') === y);
}
// merge of long texts: both sides' changes away from each other are kept
{
  const base = lines(3000), mine = base.slice(), theirs = base.slice();
  mine[100] = 'mine-edit'; theirs[2500] = 'theirs-edit';
  const r = D.merge3(base.join('\n'), mine.join('\n'), theirs.join('\n'));
  const out = r.text.split('\n');
  check('merge: long text keeps both sides', out[100] === 'mine-edit' && out[2500] === 'theirs-edit' && r.conflicts === 0 && r.dropped.length === 0, JSON.stringify({ conflicts: r.conflicts, dropped: r.dropped }));
}
// merge: two conflicts, the losing side's changes in text order
{
  const base = lines(2500), mine = base.slice(), theirs = base.slice();
  mine[100] = 'm1'; theirs[100] = 't1'; mine[2000] = 'm2'; theirs[2000] = 't2';
  const r = D.merge3(base.join('\n'), mine.join('\n'), theirs.join('\n'), 'theirs');
  check('merge: dropped lists each losing change in order', r.conflicts === 2 && r.dropped.length === 2 && r.dropped[0].at === 100 && r.dropped[1].at === 2000, JSON.stringify(r.dropped));
  check('merge: the favoured side wins each conflict', r.text.split('\n')[100] === 't1' && r.text.split('\n')[2000] === 't2');
}
