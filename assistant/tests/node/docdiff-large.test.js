// Large differences and three-way merges (web/public/docdiff.js).
'use strict';
const D = require('./load').app().window.TalixioDiff;
const lines = (n, prefix = 'L') => Array.from({ length: n }, (_, i) => prefix + i);
const roundTrip = (name, a, b, h) => {
  check(name + ': everything accepted gives b', JSON.stringify(D.apply(a, h, h.map(() => true))) === JSON.stringify(b));
  check(name + ': everything refused gives a', JSON.stringify(D.apply(a, h, h.map(() => false))) === JSON.stringify(a));
};
const separated = h => h.every((x, i) => !i || h[i - 1].at + h[i - 1].del.length < x.at);

{
  const a = lines(5000), b = a.slice();
  b[100] = 'first change'; b[4900] = 'last change';
  const h = D.hunks(a, b);
  same('diff: two changes in 5000 lines stay separate', h, [
    { at: 100, del: ['L100'], add: ['first change'] },
    { at: 4900, del: ['L4900'], add: ['last change'] },
  ]);
  check('diff: long-text changes have an unchanged line between them', separated(h));
  roundTrip('diff: long text', a, b, h);
}

{
  // Unique lines make the shortest possible script exactly 1000 deletions plus 1000 insertions.
  const a = lines(5000), removed = new Set(Array.from({ length: 1000 }, (_, i) => i * 17 % a.length));
  const b = a.filter((_, i) => !removed.has(i));
  for (let i = 0; i < 1000; i++) b.splice(i * 19 % (b.length + 1), 0, 'N' + i);
  const h = D.hunks(a, b), changed = h.reduce((n, x) => n + x.del.length + x.add.length, 0);
  check('diff: 1000 removals and 1000 insertions have the shortest line count', changed === 2000, String(changed));
  check('diff: adjacent edits are one hunk and distinct hunks are separated', separated(h));
  roundTrip('diff: bounded shortest script', a, b, h);
}

{
  const a = lines(3000), b = lines(3000, 'R'), h = D.hunks(a, b);
  roundTrip('diff: very different long texts may be coarse', a, b, h);
}

function onlyWordChanged(name, x, y, oldWord, newWord) {
  const [ra, rb] = D.words(x, y);
  same(name + ': old side marks only the old word', ra.filter(x => x[1]).map(x => x[0]), [oldWord]);
  same(name + ': new side marks only the new word', rb.filter(x => x[1]).map(x => x[0]), [newWord]);
  check(name + ': every other token is unchanged on both sides', ra.length === rb.length
    && ra.every((x, i) => x[1] || !rb[i][1] && x[0] === rb[i][0]));
}
onlyWordChanged('words: one word in 700', lines(700, 'w').join(' '), lines(700, 'w').map((x, i) => i === 350 ? 'changed' : x).join(' '), 'w350', 'changed');
onlyWordChanged('words: one word beyond the line-table limit', lines(2500, 'w').join(' '), lines(2500, 'w').map((x, i) => i === 1200 ? 'changed' : x).join(' '), 'w1200', 'changed');

{
  const base = lines(3000), mine = base.slice(), theirs = base.slice(), expected = base.slice();
  mine[100] = expected[100] = 'mine'; theirs[2500] = expected[2500] = 'theirs';
  const m = D.merge3(base.join('\n'), mine.join('\n'), theirs.join('\n'));
  check('merge: distant changes in a long text are both kept', m.text === expected.join('\n') && m.conflicts === 0, JSON.stringify(m));
  same('merge: no conflict means nothing was dropped', m.dropped, []);
}

{
  const m = D.merge3('a\nb\nc\nd', 'a\nX\nc\nd', 'a\nY\nc\nd', 'theirs');
  check('merge: the requested side still wins', m.text === 'a\nY\nc\nd' && m.conflicts === 1, JSON.stringify(m));
  same('merge: the losing change remains visible', m.dropped, [{ at: 1, del: ['b'], add: ['X'] }]);
}

{
  const m = D.merge3('a\nb\nc\nd\ne', 'a\nX\nc\nY\ne', 'a\nZ\nc\nW\ne');
  same('merge: dropped changes are in text order', m.dropped, [
    { at: 1, del: ['b'], add: ['Z'] }, { at: 3, del: ['d'], add: ['W'] },
  ]);
}

{
  const m = D.merge3('a\nb', 'a\nX\nb', 'a\nY\nb', 'theirs');
  same('merge: a losing insertion is not silent either', m.dropped, [{ at: 1, del: [], add: ['X'] }]);
  const sameChange = D.merge3('a\nb', 'a\nx', 'a\nx');
  check('merge: an identical change is not a conflict', sameChange.text === 'a\nx' && sameChange.conflicts === 0);
  same('merge: an identical change drops nothing', sameChange.dropped, []);
}
