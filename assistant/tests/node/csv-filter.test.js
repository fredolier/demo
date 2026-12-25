// The filter query of the CSV table (TalixioCsv.filter): words, columns, comparisons, alternatives.
'use strict';
const C = require('./load').app().window.TalixioCsv;
const F = C.filter;

const rows = [
  ['name', 'city', 'amount', 'date de vente', 'note'],
  ['Alice', 'Paris', '1 200,50', '2027-01-31', 'first draft'],
  ['Bob', 'Lyon', '850', '31/01/2027', ''],
  ['Chloé', 'Marseille', '2 000 €', '2026-12-01', 'urgent'],
  ['Émile', 'paris', '', '2027-02-15', 'ok'],
  ['Dan', 'Nice', 'n/a', '', ''],
];
const f = (query, header = true, list = rows) => F(list, header, query);

// 1. words, phrases, negation, empty query
same('filter: empty query shows everything', f(''), [1, 2, 3, 4, 5]);
same('filter: spaces only is empty', f('   '), [1, 2, 3, 4, 5]);
same('filter: the header is never among the rows', f('city'), []);
same('filter: without a header row the first row is data', f('city', false), [0]);
same('filter: a word in any cell, case ignored', f('alice'), [1]);
same('filter: accents never count', f('CHLOE'), [3]);
same('filter: a word finds a cell anywhere in it', f('paris'), [1, 4]);
same('filter: every word must match', f('paris draft'), [1]);
same('filter: a word that misses leaves nothing', f('paris urgent'), []);
same('filter: a phrase in quotes is one word', f('"first draft"'), [1]);
same('filter: a phrase is not split', f('"draft first"'), []);
same('filter: -word leaves out the rows that have it', f('-paris'), [2, 3, 5]);
same('filter: -word ignores case and accents', f('-CHLOE'), [1, 2, 4, 5]);

// 2. columns by header, quoted header, or letter; =, :, != and empty cells
same('filter: column:text looks in that column', f('city:paris'), [1, 4]);
same('filter: column:text finds a part of the cell', f('city:mar'), [3]);
same('filter: column=text is the whole cell', f('city=paris'), [1, 4]);
same('filter: column=text is not a part', f('city=mar'), []);
same('filter: column=text ignores case', f('city=MARSEILLE'), [3]);
same('filter: a quoted value after =', f('city="paris"'), [1, 4]);
same('filter: column!=text is not that cell', f('city!=paris'), [2, 3, 5]);
same('filter: a column named by its header with spaces', f('"date de vente":2027'), [1, 2, 4]);
same('filter: a quoted header with a part of the cell', f('"date de vente":31/01'), [2]);
same('filter: a column named by its letter', f('A:alice'), [1]);
same('filter: a letter ignores case', f('a:alice'), [1]);
same('filter: a letter finds its column', f('B:lyon'), [2]);
same('filter: column: alone is an empty cell', f('amount:'), [4]);
same('filter: -column: is a cell with something in it', f('-amount:'), [1, 2, 3, 5]);
same('filter: empty note cells', f('note:'), [2, 5]);
same('filter: empty date cells', f('"date de vente":'), [5]);
same('filter: a letter only when no header has that name', f('A:x', true, [['A', 'B'], ['x', 'y']]), [1]);
same('filter: a header named B wins over the letter', f('B:y', true, [['A', 'B'], ['x', 'y']]), [1]);
const wide = [Array.from({ length: 27 }, (_, c) => 'c' + c), Array.from({ length: 27 }, (_, c) => (c === 26 ? 'last' : ''))];
same('filter: the letters go past Z (AA)', f('AA:last', true, wide), [1]);
same('filter: letters work without a header row', f('B:delta', false, [['alpha', 'beta'], ['gamma', 'delta']]), [1]);

// 3. numbers and dates, comparisons, = and !=
same('filter: = reads numbers as toNum does', f('amount=850'), [2]);
same('filter: = compares numbers, not their writing', f('amount=1200,50'), [1]);
same('filter: = with a quoted number', f('amount="1 200,50"'), [1]);
same('filter: = reads a currency amount', f('amount=2000'), [3]);
same('filter: = on numbers is not a part', f('amount=1200'), []);
same('filter: != is what = leaves out', f('amount!=2000'), [1, 2, 4, 5]);
same('filter: > compares numbers', f('amount>1000'), [1, 3]);
same('filter: >= compares numbers', f('amount>=850'), [1, 2, 3]);
same('filter: < compares numbers', f('amount<1000'), [2]);
same('filter: <= compares numbers', f('amount<=2000'), [1, 2, 3]);
same('filter: a cell that is not a number never matches >', f('amount>1000 n/a'), []);
same('filter: a quoted number with a space', f('amount>"1 200,50"'), [3]);
same('filter: a number with a comma', f('amount>1200,50'), [3]);
same('filter: >= on the same number', f('amount>=1200,50'), [1, 3]);
same('filter: amount>1 200 is amount>1 then the word 200', f('amount>1 200'), [1]);
same('filter: > compares dates in either form', f('"date de vente">2027-01-15'), [1, 2, 4]);
same('filter: > compares a day-first date', f('"date de vente">15/01/2027'), [1, 2, 4]);
same('filter: >= on a date', f('"date de vente">=2027-01-31'), [1, 2, 4]);
same('filter: >= on a day-first date', f('"date de vente">=31/01/2027'), [1, 2, 4]);
same('filter: < on a date', f('"date de vente"<2027-01-31'), [3]);
same('filter: <= on a day-first date', f('"date de vente"<=31/01/2027'), [1, 2, 3]);
same('filter: = on dates, the two forms against each other', f('"date de vente"=2027-01-31'), [1, 2]);
same('filter: = on a day-first date against a year-first cell', f('"date de vente"=31/01/2027'), [1, 2]);
same('filter: != on dates leaves out the equal rows', f('"date de vente"!=2027-01-31'), [3, 4, 5]);
same('filter: a text cell never matches a date comparison', f('note>2027-01-01'), []);
same('filter: an empty cell never matches a comparison', f('amount>0'), [1, 2, 3]);

// 4. alternatives
same('filter: alternatives on :', f('city:paris|lyon'), [1, 2, 4]);
same('filter: alternatives are negated together', f('-city:paris|lyon'), [3, 5]);
same('filter: alternatives on =', f('city=paris|lyon'), [1, 2, 4]);
same('filter: alternatives on != are what = leaves out', f('city!=paris|lyon'), [3, 5]);
same('filter: alternatives for words', f('paris|lyon'), [1, 2, 4]);
same('filter: alternatives for a negative word', f('-paris|lyon'), [3, 5]);
same('filter: a pipe in quotes is not a separator', f('city:"paris|lyon"'), []);

// 5. columns that are not there, incomplete queries, unclosed quotes
const urls = [['ref', 'time', 'addr'], ['1', '10:30', 'https://example.com'], ['2', '11:15', 'http://example.org']];
same('filter: a missing column leaves 10:30 as it is typed', f('10:30', true, urls), [1]);
same('filter: a missing column leaves a URL as it is typed', f('https://example.com', true, urls), [1]);
same('filter: another URL', f('http://example.org', true, urls), [2]);
same('filter: an existing column before a time still splits', f('time:10:30', true, urls), [1]);
same('filter: a missing column with an operator is one word', f('nope:10:30', true, urls), []);
same('filter: amount> alone changes nothing', f('amount>'), [1, 2, 3, 4, 5]);
same('filter: amount>= alone changes nothing', f('amount>='), [1, 2, 3, 4, 5]);
same('filter: amount< alone changes nothing', f('amount<'), [1, 2, 3, 4, 5]);
same('filter: a lone - changes nothing', f('-'), [1, 2, 3, 4, 5]);
same('filter: a lone pipe changes nothing', f('|'), [1, 2, 3, 4, 5]);
same('filter: empty quotes change nothing', f('""'), [1, 2, 3, 4, 5]);
same('filter: an unclosed quote goes to the end', f('"first draft'), [1]);
same('filter: an unclosed quote after a column', f('city:"par'), [1, 4]);
same('filter: an unclosed quoted header is a word', f('"date de vente:2027'), []);

// 6. 50,000 rows of 10 columns: under half a second
const many = [['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9']];
for (let i = 0; i < 50000; i++) {
  const r = [];
  for (let c = 0; c < 10; c++) r.push(c === 3 ? 'ville' + (i % 500) : c === 7 ? String(i * 13) : 'valeur ' + i + ' ' + c);
  many.push(r);
}
let t = Date.now();
const wordHits = F(many, true, 'ville42');
const tWord = Date.now() - t;
t = Date.now();
const numHits = F(many, true, 'c7>600000');
const tNum = Date.now() - t;
same('filter: 50,000 rows, a word', wordHits.length, 1100);
same('filter: 50,000 rows, a comparison', numHits.length, 3846);
check('filter: 50,000 rows of 10 columns under half a second (word)', tWord < 500, tWord + 'ms');
check('filter: 50,000 rows of 10 columns under half a second (number)', tNum < 500, tNum + 'ms');
