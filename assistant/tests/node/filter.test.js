// The filter query of the CSV table (web/public/csv.js, TalixioCsv.filter).
'use strict';
const C = require('./load').app().window.TalixioCsv;

const rows = [
  ['name', 'city', 'amount', 'date de vente', 'note'],
  ['Alice', 'Paris', '1 200,50', '2027-01-31', 'draft'],
  ['Bob', 'Lyon', '900', '31/01/2027', 'sent'],
  ['Chloé', 'Marseille', '1500', '2027-02-15', ''],
  ['Émile', 'París', '', '01/03/2027', 'draft note'],
];
const f = q => C.filter(rows, true, q);

// 1. words, phrases, negation, empty query
same('filter: empty query shows every row, never the header', f(''), [1, 2, 3, 4]);
same('filter: blank query shows every row', f('   '), [1, 2, 3, 4]);
same('filter: a word, case and accents ignored', f('paris'), [1, 4]);
same('filter: every word must match', f('paris draft'), [1, 4]);
same('filter: words in any cell', f('marseille 1500'), [3]);
same('filter: two words that no row has', f('paris lyon'), []);
same('filter: -word leaves out the rows that have it', f('-draft'), [2, 3]);
same('filter: a quoted phrase is one word', C.filter([['note'], ['a phrase here'], ['a word here'], ['phrase a']], true, '"a phrase"'), [1]);
same('filter: no header, every row is a candidate', C.filter([['a', 'b'], ['x', 'a b']], false, 'b'), [0, 1]);

// 2. columns: contains, whole cell, not, empty, header name, letter
same('filter: column: contains in that column only', f('city:paris'), [1, 4]);
same('filter: column= is the whole cell', C.filter([['city'], ['paris'], ['paris 15'], ['París']], true, 'city=paris'), [1, 3]);
same('filter: column!= is not that cell', C.filter([['city'], ['paris'], ['lyon'], ['']], true, 'city!=paris'), [2, 3]);
same('filter: column: alone is an empty cell', f('amount:'), [4]);
same('filter: -column: is a cell with something in it', f('-amount:'), [1, 2, 3]);
same('filter: column named with quotes when it has spaces', f('"date de vente":2027'), [1, 2, 3, 4]);
same('filter: column by its letter', f('A:alice'), [1]);
same('filter: column letter, case ignored', f('b:lyon'), [2]);
same('filter: column letter AA', C.filter([Array.from({ length: 27 }, (_, i) => i === 26 ? 'AA' : 'c' + i), Array.from({ length: 27 }, (_, i) => i === 26 ? 'yes' : 'no')], true, 'AA:yes'), [1]);
same('filter: header name wins over a letter', C.filter([['B', 'x'], ['no', 'yes']], true, 'B:x' ), []);
same('filter: header name wins over its own letter', C.filter([['x', 'B'], ['no', 'yes']], true, 'B:yes'), [1]);
same('filter: empty column: with -', C.filter([['a', 'b'], ['', 'x'], ['y', '']], true, '-b:'), [1]);

// 3. comparisons: numbers as toNum reads them, dates in both forms
same('filter: amount> number', f('amount>1000'), [1, 3]);
same('filter: amount>= formatted number', f('amount>=1200,50'), [1, 3]);
same('filter: amount< number', f('amount<1000'), [2]);
same('filter: amount<= number', f('amount<=900'), [2]);
same('filter: amount> quoted formatted number', f('amount>"1 200,50"'), [3]);
same('filter: amount>1 200 is amount>1 and the word 200', f('amount>1 200'), [1]);
same('filter: date> ISO against either form', f('"date de vente">2027-01-31'), [3, 4]);
same('filter: date>= French form against ISO cells', f('"date de vente">=31/01/2027'), [1, 2, 3, 4]);
same('filter: date< ISO', f('"date de vente"<2027-02-15'), [1, 2]);
same('filter: date<= French form', f('"date de vente"<=15/02/2027'), [1, 2, 3]);
same('filter: an empty cell does not match a comparison', f('amount<100000'), [1, 2, 3]);
same('filter: a cell of another kind does not match a comparison', C.filter([['v'], ['12'], ['abc'], ['2027-01-02'], ['']], true, 'v>5'), [1]);
same('filter: = compares numbers when both sides are numbers', f('amount=1200,5'), [1]);
same('filter: = compares dates in either form', f('"date de vente"=31/01/2027'), [1, 2]);
same('filter: != shows the rows = leaves out', f('amount!=1200,50'), [2, 3, 4]);
same('filter: != shows empty cells = leaves out', C.filter([['v'], ['x'], [''], ['x ']], true, 'v=x'), [1, 3]);
same('filter: != leaves out exactly what = keeps', C.filter([['v'], ['x'], [''], ['x ']], true, 'v!=x'), [2]);

// 4. alternatives with |
same('filter: city:paris|lyon', f('city:paris|lyon'), [1, 2, 4]);
same('filter: city=paris|lyon', f('city=paris|lyon'), [1, 2, 4]);
same('filter: city!=paris|lyon', f('city!=paris|lyon'), [3]);
same('filter: words paris|lyon', f('paris|lyon'), [1, 2, 4]);
same('filter: -paris|lyon leaves out either', f('-paris|lyon'), [3]);
same('filter: empty cell in = alternatives', C.filter([['v'], [''], ['x'], ['y']], true, 'v=x|'), [1, 2]);

// 5. unknown column, unfinished query
const literal = [['when', 'link', 'text'], ['10:30', 'https://example.com', 'hello world']];
same('filter: 10:30 works as a word when no column is named 10', C.filter(literal, true, '10:30'), [1]);
same('filter: https://example.com works when no column is named https', C.filter(literal, true, 'https://example.com'), [1]);
same('filter: a column that does not exist looks for the word as typed', f('zzz:paris'), []);
same('filter: amount> alone changes nothing', f('amount>'), [1, 2, 3, 4]);
same('filter: an unclosed quote goes to the end', C.filter([['text'], ['hello world'], ['hello there'], ['world hello']], true, '"hello wor'), [1]);
same('filter: an unclosed quote after a column goes to the end', C.filter([['text'], ['hello world'], ['hello there']], true, 'text:"hello wor'), [1]);
same('filter: odd punctuation never throws', f('"" : > <= != || - -: amount>'), []);

// 6. 50,000 rows of 10 columns under half a second
const big = [Array.from({ length: 10 }, (_, i) => 'col' + i)];
for (let i = 0; i < 50000; i++) {
  const r = [];
  for (let c = 0; c < 10; c++) r.push(c === 1 ? (i % 2 ? 'Paris' : 'Lyon') : c === 2 ? String((i * 37) % 5000) : c === 3 ? (i % 3 ? 'draft' : 'sent') : 'value ' + i + ' ' + c);
  big.push(r);
}
const t0 = Date.now();
const found = C.filter(big, true, 'col1:paris -draft col2>1000');
const ms = Date.now() - t0;
check('filter: 50,000 rows of 10 columns under half a second', ms < 500, ms + 'ms');
check('filter: the big query found rows', found.length > 0 && found.every(i => i >= 1));
