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
check('merge: no conflict drops nothing', m.dropped.length === 0, JSON.stringify(m));
same('merge: the losing change stays visible', D.merge3('a\nb', 'a\nx', 'a\ny').dropped, [{ at: 1, del: ['b'], add: ['y'] }]);
same('merge: the other side can win and leave the first change visible', D.merge3('a\nb', 'a\nx', 'a\ny', 'theirs').dropped, [{ at: 1, del: ['b'], add: ['x'] }]);
same('merge: identical changes are not a conflict', D.merge3('a\nb', 'a\nx', 'a\nx'), { text: 'a\nx', conflicts: 0, dropped: [] });

const numbered = (n, prefix = 'L') => Array.from({ length: n }, (_, i) => prefix + i);
const large = numbered(5000), largeEdit = large.slice();
largeEdit[100] = 'first edit'; largeEdit[4000] = 'last edit';
same('diff: distant edits in a long text stay separate', D.hunks(large, largeEdit), [
  { at: 100, del: ['L100'], add: ['first edit'] },
  { at: 4000, del: ['L4000'], add: ['last edit'] },
]);

const thousand = numbered(3000), thousandEdit = thousand.map((line, i) => i % 3 === 0 ? 'X' + i : line);
const thousandHunks = D.hunks(thousand, thousandEdit);
check('diff: a thousand replacements still have the minimum size', thousandHunks.length === 1000
  && thousandHunks.reduce((n, h) => n + h.del.length + h.add.length, 0) === 2000, JSON.stringify(thousandHunks.slice(0, 3)));
check('diff: long-text changes have an unchanged line between them', thousandHunks.every((h, i) => !i
  || h.at > thousandHunks[i - 1].at + thousandHunks[i - 1].del.length));
check('diff: all long-text changes can be accepted', JSON.stringify(D.apply(thousand, thousandHunks, thousandHunks.map(() => true))) === JSON.stringify(thousandEdit));
check('diff: all long-text changes can be refused', JSON.stringify(D.apply(thousand, thousandHunks, thousandHunks.map(() => false))) === JSON.stringify(thousand));

const unrelatedA = numbered(2200, 'A'), unrelatedB = numbered(2200, 'B'), unrelated = D.hunks(unrelatedA, unrelatedB);
check('diff: a coarse large diff still accepts everything', JSON.stringify(D.apply(unrelatedA, unrelated, unrelated.map(() => true))) === JSON.stringify(unrelatedB));
check('diff: a coarse large diff still refuses everything', JSON.stringify(D.apply(unrelatedA, unrelated, unrelated.map(() => false))) === JSON.stringify(unrelatedA));

for (const size of [700, 2400]) {
  const before = numbered(size, 'w').join(' '), afterWords = numbered(size, 'w');
  afterWords[Math.floor(size / 2)] = 'changed';
  const [ra, rb] = D.words(before, afterWords.join(' '));
  same(`words: only the changed word is marked on the left (${size})`, ra.filter(x => x[1]), [['w' + Math.floor(size / 2), true]]);
  same(`words: only the changed word is marked on the right (${size})`, rb.filter(x => x[1]), [['changed', true]]);
}

const longBase = numbered(3000), longMine = longBase.slice(), longTheirs = longBase.slice();
longMine[100] = 'mine'; longTheirs[2500] = 'theirs';
const longMerge = D.merge3(longBase.join('\n'), longMine.join('\n'), longTheirs.join('\n'));
check('merge: distant edits in a long text are both kept', longMerge.conflicts === 0 && longMerge.dropped.length === 0
  && longMerge.text === longMine.map((line, i) => i === 2500 ? 'theirs' : line).join('\n'), JSON.stringify(longMerge).slice(0, 300));
const longConflictTheirs = longTheirs.slice(); longConflictTheirs[100] = 'their conflict'; longConflictTheirs[2000] = 'their other edit';
const longConflictMine = longMine.slice(); longConflictMine[2000] = 'my conflict';
const longConflict = D.merge3(longBase.join('\n'), longConflictMine.join('\n'), longConflictTheirs.join('\n'));
same('merge: long-text losses are reported in text order', longConflict.dropped, [
  { at: 100, del: ['L100'], add: ['their conflict'] },
  { at: 2000, del: ['L2000'], add: ['their other edit'] },
]);
check('merge: a long conflict keeps the winning and non-touching changes', longConflict.conflicts === 2
  && longConflict.text === longBase.map((line, i) => i === 100 ? 'mine' : i === 2000 ? 'my conflict' : i === 2500 ? 'theirs' : line).join('\n'));

const performanceBase = numbered(20000, 'P'), performanceEdit = performanceBase.slice();
for (let i = 0; i < 200; i++) { const at = (i * 97) % 20000; performanceEdit[at] = 'edit' + i; }
let started = Date.now();
const performanceHunks = D.hunks(performanceBase, performanceEdit);
const spreadMilliseconds = Date.now() - started;
check('diff: 200 changes in 20,000 lines take under 2 seconds', spreadMilliseconds < 2000, spreadMilliseconds + ' ms');
check('diff: the timed spread changes are all found', performanceHunks.length === 200
  && JSON.stringify(D.apply(performanceBase, performanceHunks, performanceHunks.map(() => true))) === JSON.stringify(performanceEdit));
started = Date.now();
const arbitraryHunks = D.hunks(performanceBase, numbered(20000, 'Q'));
const arbitraryMilliseconds = Date.now() - started;
check('diff: unrelated 20,000-line texts take under 6 seconds', arbitraryMilliseconds < 6000, arbitraryMilliseconds + ' ms');
check('diff: the timed arbitrary diff is reversible', JSON.stringify(D.apply(performanceBase, arbitraryHunks, arbitraryHunks.map(() => false))) === JSON.stringify(performanceBase)
  && JSON.stringify(D.apply(performanceBase, arbitraryHunks, arbitraryHunks.map(() => true))) === JSON.stringify(numbered(20000, 'Q')));
