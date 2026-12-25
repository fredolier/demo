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
