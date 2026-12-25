// The difference between two texts: long texts, long lines, merge and what it drops (web/public/docdiff.js).
'use strict';
const D = require('./load').app().window.TalixioDiff;
const lines = n => Array.from({ length: n }, (_, i) => 'line ' + i);
const eq = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const joined = a => JSON.stringify(a);

// The line-by-line table's own choice stays the same (it takes out the first line, then adds it at the end).
same('diff: a repeated line keeps the table\'s choice', D.hunks(['a', 'b'], ['b', 'a']), [{ at: 0, del: ['a'], add: [] }, { at: 2, del: [], add: ['a'] }]);

// 1. A long page changed in two distant places: two small changes, each separated by an unchanged line.
{
  const a = lines(3000), b = a.slice();
  b[100] = 'mine'; b[2500] = 'theirs';
  const h = D.hunks(a, b);
  same('diff long: two distant lines, two small changes', h, [{ at: 100, del: ['line 100'], add: ['mine'] }, { at: 2500, del: ['line 2500'], add: ['theirs'] }]);
  check('diff long: every change accepted gives b, every one refused gives a', eq(D.apply(a, h, h.map(() => true)), b) && eq(D.apply(a, h, h.map(() => false)), a));
}
{
  const a = lines(5000), b = a.slice();
  b[10] = 'x'; b[4900] = 'y';
  const h = D.hunks(a, b);
  check('diff long: a 5,000-line file changed twice stays two small changes', h.length === 2 && h.every(x => x.del.length === 1 && x.add.length === 1));
  check('diff long: 5,000-line changes apply both ways', eq(D.apply(a, h, h.map(() => true)), b) && eq(D.apply(a, h, h.map(() => false)), a));
}
{
  const a = lines(4000), b = [];
  for (let i = 0; i < a.length; i++) {
    if (i === 10) continue; // one line taken out
    if (2000 === i) b.push('inserted 1', 'inserted 2'); // two lines put in
    b.push(i === 3990 ? 'changed' : a[i]);
  }
  const h = D.hunks(a, b);
  same('diff long: insertions, a removal and a change are all found apart', h,
    [{ at: 10, del: ['line 10'], add: [] }, { at: 2000, del: [], add: ['inserted 1', 'inserted 2'] }, { at: 3990, del: ['line 3990'], add: ['changed'] }]);
  check('diff long: mixed changes apply both ways', eq(D.apply(a, h, h.map(() => true)), b) && eq(D.apply(a, h, h.map(() => false)), a));
}

// 2. Too many changes for the smallest list: one coarse change, still exact when applied.
{
  const a = lines(5000), b = a.map((_, i) => 'other ' + i);
  const h = D.hunks(a, b);
  check('diff long: a wholly different 5,000-line text stays right', eq(D.apply(a, h, h.map(() => true)), b) && eq(D.apply(a, h, h.map(() => false)), a));
}

// 3. Words of a long line: only the words that differ are marked.
{
  const w = Array.from({ length: 700 }, (_, i) => 'w' + i), w2 = w.slice();
  w2[350] = 'other';
  const [ra, rb] = D.words(w.join(' '), w2.join(' '));
  same('words long: only the changed word is marked on each side', [ra.filter(x => x[1]).map(x => x[0]), rb.filter(x => x[1]).map(x => x[0])], [['w350'], ['other']]);
  check('words long: every token of both lines is kept', ra.map(x => x[0]).join('') === w.join(' ') && rb.map(x => x[0]).join('') === w2.join(' '));
}
{
  const w = Array.from({ length: 1500 }, (_, i) => 'w' + i), w2 = w.slice();
  w2[10] = 'first'; w2[1490] = 'last';
  const [ra, rb] = D.words(w.join(' '), w2.join(' '));
  same('words long: two changed words far apart', [ra.filter(x => x[1]).map(x => x[0]), rb.filter(x => x[1]).map(x => x[0])], [['w10', 'w1490'], ['first', 'last']]);
}

// 4. merge3 on a long text keeps both sides where they do not touch, and says what it dropped.
{
  const base = lines(3000), mine = base.slice(), theirs = base.slice();
  mine[50] = 'mine 1'; mine[2950] = 'mine 2';
  theirs[500] = 'theirs 1'; theirs[2500] = 'theirs 2';
  const m = D.merge3(base.join('\n'), mine.join('\n'), theirs.join('\n'));
  const wanted = base.slice(); wanted[50] = 'mine 1'; wanted[500] = 'theirs 1'; wanted[2500] = 'theirs 2'; wanted[2950] = 'mine 2';
  check('merge long: both sides are kept where they do not touch', m.text === wanted.join('\n') && m.conflicts === 0, joined(m));
  same('merge long: nothing is dropped without a conflict', m.dropped, []);
}
{
  const base = 'a\nb\nc', mine = 'a\nx\nc', theirs = 'a\ny\nc';
  const m = D.merge3(base, mine, theirs, 'mine');
  check('merge conflict: the side asked for wins', m.text === mine && m.conflicts === 1);
  same('merge conflict: the other side\'s change is kept in dropped', m.dropped, [{ at: 1, del: ['b'], add: ['y'] }]);
  const t = D.merge3(base, mine, theirs, 'theirs');
  check('merge conflict: the other choice wins', t.text === theirs && t.conflicts === 1);
  same('merge conflict: dropped follows the side that did not win', t.dropped, [{ at: 1, del: ['b'], add: ['x'] }]);
}
{
  const base = 'a\nb\nc\nd\ne', mine = 'a\nB\nc\nD\ne', theirs = 'a\nT\nc\nU\ne';
  const m = D.merge3(base, mine, theirs);
  same('merge conflict: dropped changes are in the order of the text', m.dropped, [{ at: 1, del: ['b'], add: ['T'] }, { at: 3, del: ['d'], add: ['U'] }]);
  same('merge conflict: both changes of the winning side are kept', m.text, mine);
  check('merge conflict: two places, two conflicts', m.conflicts === 2);
}

// 5. Two texts of 20,000 lines: under 2 seconds with 200 changes spread, under 6 seconds whatever they are, under 500 MB.
require('./_bench')(D, check);
