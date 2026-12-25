// The query language of the CSV filter (web/public/csv.js, TalixioCsv.filter).
'use strict';
const C = require('./load').app().window.TalixioCsv;
const F = C.filter;
const rows = [
  ['name', 'amount', 'city', 'date de vente', 'note'],
  ['Alice', '1 200,50', 'Paris', '31/01/2027', ''],
  ['Bob', '200', 'Lyon', '2027-02-15', 'to check'],
  ['Chloé', '90', 'Marseille', '01/03/2027', ''],
  ['Émile', '1 500', 'Paris', '2027-03-20', 'ok'],
];
const show = (q, r = rows, header = true) => F(r, header, q);

// 1. words, phrases, negation, empty query
same('filter: empty query shows all data rows', show(''), [1, 2, 3, 4]);
same('filter: a blank query shows all data rows', show('   '), [1, 2, 3, 4]);
same('filter: every word must match, case ignored', show('paris 2027'), [1, 4]);
same('filter: accents ignored in the query and in the cells', show('chloe'), [3]);
same('filter: accents ignored both ways', show('ÉMILE'), [4]);
same('filter: the header row is never shown', show('name amount'), []);
same('filter: a quoted phrase is one word', show('"1 200"'), [1]);
same('filter: a phrase in the wrong order matches nothing', show('"check to"'), []);
same('filter: -word leaves out the rows that have it', show('-paris'), [2, 3]);
same('filter: -"phrase" leaves out the rows with the phrase', show('-"to check"'), [1, 3, 4]);
same('filter: words and an excluded word together', show('paris -lyon'), [1, 4]);

// 2. columns, whole cell, empty cell, header names and letters
same('filter: column:text looks in that column only', show('city:paris'), [1, 4]);
same('filter: column:text is a part of the cell', show('city:ari'), [1, 4]);
same('filter: column=text is the whole cell', show('city=paris'), [1, 4]);
same('filter: column=text refuses a part of the cell', show('city=par'), []);
same('filter: column!=text is the rows that column=text leaves out', show('city!=paris'), [2, 3]);
same('filter: column: alone is an empty cell', show('note:'), [1, 3]);
same('filter: -column: is a cell with something in it', show('-note:'), [2, 4]);
same('filter: a quoted column name with spaces', show('"date de vente":31/01/2027'), [1]);
same('filter: a quoted column name with a number inside', show('"date de vente":2027'), [1, 2, 3, 4]);
same('filter: a column by its letter, in either case', show('d:2027-02'), [2]);
same('filter: a column by its letter A', show('A:alice'), [1]);
same('filter: a column named like a letter wins over the letter', F([['x', 'A'], ['1', 'a'], ['2', 'b']], true, 'A:a'), [1]);
const wide = [Array.from({ length: 27 }, (_, i) => 'c' + i), [...Array.from({ length: 26 }, () => ''), 'last'], [...Array.from({ length: 26 }, () => ''), 'other']];
same('filter: the 27th column is AA', F(wide, true, 'AA:last'), [1]);
same('filter: a column by letter works without a header row', F([['x', 'y'], ['x', 'z']], false, 'A:x'), [0, 1]);

// 3. numbers, dates, comparisons, = and !=
same('filter: amount>1000 compares numbers', show('amount>1000'), [1, 4]);
same('filter: a quoted number with a space and a comma', show('amount>"1 200,50"'), [4]);
same('filter: a bare French comma number', show('amount>=1200,5'), [1, 4]);
same('filter: amount>1 200 is amount>1 then the word 200', show('amount>1 200'), [1, 2]);
const mix = [
  ['name', 'v'],
  ['n1', '10'], ['n2', ''], ['n3', 'abc'], ['n4', '2'], ['n5', '1 000'],
  ['n6', '01/02/2027'], ['n7', '2027-01-31'], ['n8', '31/01/2027'], ['n9', '03/02/2027'],
];
const sm = q => F(mix, true, q);
same('filter: an empty cell or another kind does not match >', sm('v>5'), [1, 5]);
same('filter: <= keeps numbers at most 2', sm('v<=2'), [4]);
same('filter: = compares two numbers as toNum reads them', sm('v=1000'), [5]);
same('filter: != shows exactly the rows = leaves out', sm('v!=10'), [2, 3, 4, 5, 6, 7, 8, 9]);
same('filter: a date compared as 2027-01-31', sm('v>2027-01-31'), [6, 9]);
same('filter: both date forms compare with either', sm('v=31/01/2027'), [7, 8]);
same('filter: != on a date leaves out both forms', sm('v!=31/01/2027'), [1, 2, 3, 4, 5, 6, 9]);
same('filter: >= a date in the other form', sm('v>=01/02/2027'), [6, 9]);
same('filter: < a date', sm('v<2027-02-01'), [7, 8]);
same('filter: text compares with text in the same kind', sm('name>n5'), [6, 7, 8, 9]);

// 4. alternatives with |
same('filter: city:a|b is one or the other', show('city:paris|lyon'), [1, 2, 4]);
same('filter: alternatives after =', show('city=paris|lyon'), [1, 2, 4]);
same('filter: alternatives after !=', show('city!=paris|lyon'), [3]);
same('filter: alternatives in a plain word', show('paris|marseille'), [1, 3, 4]);
same('filter: an excluded alternative word', show('-paris|lyon'), [3]);

// 5. unknown column, query being typed, quote not closed
const misc = [['when', 'url'], ['10:30', 'https://example.com'], ['11:00', 'http://other.test']];
same('filter: an unknown column, the word 10:30 as it is typed', F(misc, true, '10:30'), [1]);
same('filter: an unknown column, an address as it is typed', F(misc, true, 'https://example.com'), [1]);
same('filter: an operator alone changes nothing', show('amount>'), [1, 2, 3, 4]);
same('filter: = alone changes nothing and leaves the other words', show('city= paris'), [1, 4]);
same('filter: a quote not closed goes to the end', show('city:lyon "to check'), [2]);
same('filter: a quoted column value with a space', show('note:"to check"'), [2]);
same('filter: works without a header row', F([['a', 'b'], ['c', 'a']], false, 'a'), [0, 1]);

// 6. 50,000 rows of 10 columns under half a second
const big = [['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9']];
for (let i = 0; i < 50000; i++) {
  const r = [];
  for (let j = 0; j < 10; j++) r.push(j === 0 ? (i % 3 ? 'Paris' : 'Lyon') : j === 1 ? String((i * 37) % 5000) : 'value ' + j + ' ' + i);
  big.push(r);
}
for (const q of ['paris', 'c0:lyon c1>4000', 'paris -c1>4000']) {
  const t0 = process.hrtime.bigint();
  const got = F(big, true, q);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  check(`filter: 50,000 rows under half a second (${q}): ${ms.toFixed(0)} ms`, got.length > 0 && ms < 500);
}
