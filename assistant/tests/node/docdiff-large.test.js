// Large differences stay local, and a merge accounts for the changes it does not keep.
'use strict';
const D = require('./load').app().window.TalixioDiff;
const lines = (n, prefix = 'line') => Array.from({ length: n }, (_, i) => `${prefix}${i}`);
const roundTrip = (what, a, b, h) => {
  same(what + ': everything accepted', D.apply(a, h, h.map(() => true)), b);
  same(what + ': everything refused', D.apply(a, h, h.map(() => false)), a);
};

{
  const a = lines(3000), b = a.slice();
  b[100] = 'first change'; b[2800] = 'second change';
  const h = D.hunks(a, b);
  same('diff: distant changes in 3,000 lines stay separate', h, [
    { at: 100, del: ['line100'], add: ['first change'] },
    { at: 2800, del: ['line2800'], add: ['second change'] },
  ]);
  roundTrip('diff: distant changes', a, b, h);
}

{
  const a = lines(5000), b = a.slice();
  for (let i = 0; i < 1000; i++) { const at = i * 5; b[at] = `changed${i}`; }
  const h = D.hunks(a, b);
  check('diff: 1,000 replacements have the smallest change', h.length === 1000
    && h.every((x, i) => x.at === i * 5 && x.del.length === 1 && x.add.length === 1)
    && h.every((x, i) => !i || x.at > h[i - 1].at + h[i - 1].del.length),
    JSON.stringify(h.map(x => ({ at: x.at, del: x.del.length, add: x.add.length })).slice(0, 3)));
  roundTrip('diff: 1,000 replacements', a, b, h);
}

{
  const a = lines(2500), b = lines(2500, 'other');
  const h = D.hunks(a, b); // More than the exact large-diff budget: coarse is allowed, loss is not.
  roundTrip('diff: a coarse large change', a, b, h);
}

for (const count of [700, 3000]) {
  const A = Array.from({ length: count }, (_, i) => `word${i}`), B = A.slice(), at = count / 2;
  B[at] = 'changed';
  const x = A.join(' '), y = B.join(' '), [ra, rb] = D.words(x, y);
  same(`words: only the old word is marked in ${count} words`, ra.filter(p => p[1]).map(p => p[0]), [`word${at}`]);
  same(`words: only the new word is marked in ${count} words`, rb.filter(p => p[1]).map(p => p[0]), ['changed']);
  check(`words: marking keeps both ${count}-word lines`, ra.map(p => p[0]).join('') === x && rb.map(p => p[0]).join('') === y);
}

{
  const base = lines(3000), mine = base.slice(), theirs = base.slice();
  mine[100] = 'mine'; theirs[2800] = 'theirs';
  const m = D.merge3(base.join('\n'), mine.join('\n'), theirs.join('\n'));
  const wanted = base.slice(); wanted[100] = 'mine'; wanted[2800] = 'theirs';
  check('merge: distant changes in a long text are both kept', m.text === wanted.join('\n') && m.conflicts === 0,
    JSON.stringify({ conflicts: m.conflicts, dropped: m.dropped, length: m.text.length }));
  same('merge: no conflict means nothing was dropped', m.dropped, []);
}

{
  const base = lines(6), mine = base.slice(), theirs = base.slice();
  mine[0] = 'mine first'; mine[2] = 'mine conflict';
  theirs[2] = 'theirs conflict'; theirs[5] = 'theirs last';
  const m = D.merge3(base.join('\n'), mine.join('\n'), theirs.join('\n'), 'theirs');
  const wanted = base.slice(); wanted[0] = 'mine first'; wanted[2] = 'theirs conflict'; wanted[5] = 'theirs last';
  check('merge: the winning side and untouched changes are kept', m.text === wanted.join('\n') && m.conflicts === 1, JSON.stringify(m));
  same('merge: the losing change is reported in text order', m.dropped, [{ at: 2, del: ['line2'], add: ['mine conflict'] }]);
  const reverse = D.merge3(base.join('\n'), mine.join('\n'), theirs.join('\n'));
  same('merge: the other preference reports the other side', reverse.dropped, [{ at: 2, del: ['line2'], add: ['theirs conflict'] }]);
  const identical = D.merge3('a\nb', 'a\nx', 'a\nx');
  check('merge: an identical change is not a conflict', identical.text === 'a\nx' && identical.conflicts === 0, JSON.stringify(identical));
  same('merge: an identical change drops nothing', identical.dropped, []);
}

{
  const a = lines(20000), b = a.slice();
  for (let i = 0; i < 200; i++) b[i * 100] = `changed${i}`;
  const start = Date.now(), h = D.hunks(a, b), elapsed = Date.now() - start;
  check(`diff: 200 changes in 20,000 lines take under 2 seconds (${elapsed} ms)`, elapsed < 2000);
  check('diff: the timed changes stay separate', h.length === 200, String(h.length));
  roundTrip('diff: the timed changes', a, b, h);
}

{
  const a = lines(20000, 'old'), b = lines(20000, 'new');
  const start = Date.now(), h = D.hunks(a, b), elapsed = Date.now() - start;
  check(`diff: arbitrary 20,000-line texts take under 6 seconds (${elapsed} ms)`, elapsed < 6000);
  roundTrip('diff: arbitrary 20,000-line texts', a, b, h);
  const memory = process.memoryUsage().rss;
  check(`diff: the large comparison stays under 500 MB (${memory} bytes)`, memory < 500 * 1024 * 1024);
}
