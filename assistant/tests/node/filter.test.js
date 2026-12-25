// The query of the CSV filter (web/public/csv.js, TalixioCsv.filter).
'use strict';
const C = require('./load').app().window.TalixioCsv;

const text = [
  'name;city;amount;date de vente;note',
  'Alice;Paris;1 200,50 €;2027-01-31;à vérifier',
  'Bob;Lyon;900;31/01/2027;',
  'Chloé;Marseille;1500;15/12/2026;ok 10:30',
  'Émile;Paris;;2027-02-01;https://example.com',
  'Farid;;12;not a date;ok',
].join('\n');
const rows = C.parse(text, ';').rows;
const F = (q, h = true, r = rows) => C.filter(r, h, q);
const all = [1, 2, 3, 4, 5];

// 1. words, phrases, exclusion, empty query
same('filter: an empty query shows everything', F(''), all);
same('filter: spaces only show everything', F('   '), all);
same('filter: a word in any cell, anywhere in it', F('paris'), [1, 4]);
same('filter: case never counts', F('PARIS'), [1, 4]);
same('filter: accents never count', F('verifier'), [1]);
same('filter: accents never count in the other direction', F('chloe'), [3]);
same('filter: every word must match', F('paris verifier'), [1]);
same('filter: every word must match (none)', F('paris lyon'), []);
same('filter: a phrase in quotes is one word', F('"à vérifier"'), [1]);
same('filter: a phrase may hold digits and spaces', F('"not a date"'), [5]);
same('filter: -word leaves out the rows that have it', F('-paris'), [2, 3, 5]);
same('filter: -word with another word', F('-verifier paris'), [4]);

// 2. columns: :, =, !=, empty cell, header name, letter
same('filter: column:text looks in that column only', F('city:paris'), [1, 4]);
same('filter: column:text is a substring of the cell', F('city:mar'), [3]);
same('filter: column:text ignores case', F('city:LYON'), [2]);
same('filter: column:text does not look in other columns', F('name:paris'), []);
same('filter: column=text is the whole cell', F('city=paris'), [1, 4]);
same('filter: column=text is not a substring', F('city=par'), []);
same('filter: column!=text is the rows = leaves out', F('city!=paris'), [2, 3, 5]);
same('filter: a cell with a space in it, quoted value', F('note="ok 10:30"'), [3]);
same('filter: column: alone is an empty cell', F('city:'), [5]);
same('filter: column: another column', F('amount:'), [4]);
same('filter: -column: is a cell with something in it', F('-city:'), [1, 2, 3, 4]);
same('filter: -column: another column', F('-amount:'), [1, 2, 3, 5]);
same('filter: a header with spaces is quoted', F('"date de vente":2027'), [1, 2, 4]);
same('filter: quoted header with =', F('"date de vente"=15/12/2026'), [3]);
same('filter: a column by its letter', F('A:alice'), [1]);
same('filter: a column by its letter with =', F('B=lyon'), [2]);
same('filter: a column by its letter with >', F('C>1000'), [1, 3]);
const byHeader = [['b', 'x'], ['foo', 'z'], ['qux', 'foo']];
same('filter: a header named B wins over the letter B', C.filter(byHeader, true, 'B:foo'), [1]);
same('filter: a header named B, another value', C.filter(byHeader, true, 'B:qux'), [2]);
same('filter: without a header, letters still work', C.filter([['paris', 'x'], ['lyon', 'y']], false, 'A:lyon'), [1]);
same('filter: without a header, letter B is the second column', C.filter([['paris', 'x'], ['lyon', 'y']], false, 'B:x'), [0]);
same('filter: without a header, an empty query shows all', C.filter([['paris'], ['lyon']], false, ''), [0, 1]);
same('filter: an accented header name folds', C.filter([['Dépense'], ['100'], ['5']], true, 'depense>50'), [1]);
const wide = [Array.from({ length: 27 }, (_, c) => 'h' + (c + 1)), Array.from({ length: 27 }, (_, c) => (c === 26 ? 'last' : 'x'))];
same('filter: AA is the 27th column', C.filter(wide, true, 'AA:last'), [1]);
same('filter: a letter past the table is a word', C.filter(wide, true, 'AB:last'), []);

// 3. numbers and dates
same('filter: > on numbers as toNum reads them', F('amount>1000'), [1, 3]);
same('filter: >= on numbers', F('amount>=1500'), [3]);
same('filter: < on numbers', F('amount<900'), [5]);
same('filter: <= on numbers', F('amount<=900'), [2, 5]);
same('filter: a French decimal in the query', F('amount>1200,50'), [3]);
same('filter: a French decimal with >=', F('amount>=1200,50'), [1, 3]);
same('filter: a number with spaces and symbol, quoted', F('amount>"1 200,50"'), [3]);
same('filter: a number written the English way', F('amount>"1,200.50"'), [3]);
same('filter: = on numbers compares values', F('amount=1200,50'), [1]);
same('filter: = on numbers with a quoted value', F('amount="1 200,50"'), [1]);
same('filter: != on numbers is not =', F('amount!=1200,50'), [2, 3, 4, 5]);
same('filter: the spec example: amount>1 is a term, 200 a word', F('amount>1 200'), [1]);
same('filter: an empty cell never matches >', F('amount>5'), [1, 2, 3, 5]);
same('filter: dates in both forms against either', F('"date de vente">2027-01-15'), [1, 2, 4]);
same('filter: dates <= a French date', F('"date de vente"<=31/01/2027'), [1, 2, 3]);
same('filter: dates >= an ISO date', F('"date de vente">=2027-01-31'), [1, 2, 4]);
same('filter: dates < an ISO date', F('"date de vente"<2027-01-01'), [3]);
same('filter: = on dates, either form', F('"date de vente"=31/01/2027'), [1, 2]);
same('filter: != on dates is not =', F('"date de vente"!=31/01/2027'), [3, 4, 5]);
same('filter: a cell that is not a date never matches a date', F('"date de vente">1900-01-01'), [1, 2, 3, 4]);
same('filter: an invalid date is not a date', C.filter([['d'], ['31/02/2027'], ['01/03/2027']], true, 'd>2027-01-01'), [2]);
const mixed = [['v'], ['5'], ['abc'], [''], ['2027-01-01'], ['7']];
same('filter: only numbers match a number comparison', C.filter(mixed, true, 'v>3'), [1, 5]);
same('filter: only dates match a date comparison', C.filter(mixed, true, 'v>=2027-01-01'), [4]);
same('filter: = a number leaves out other kinds', C.filter(mixed, true, 'v=5'), [1]);
same('filter: != is exactly what = leaves out', C.filter(mixed, true, 'v!=5'), [2, 3, 4, 5]);

// 4. alternatives
same('filter: a|b in a column:text', F('city:paris|lyon'), [1, 2, 4]);
same('filter: a|b with =', F('city=paris|lyon'), [1, 2, 4]);
same('filter: a|b with != is the complement', F('city!=paris|lyon'), [3, 5]);
same('filter: a|b for words', F('paris|lyon'), [1, 2, 4]);
same('filter: a|b negated', F('-paris|lyon'), [3, 5]);
same('filter: a|b on another column', F('name=alice|bob'), [1, 2]);

// 5. unknown columns, partial queries
same('filter: an unknown column is a word as typed (time)', F('10:30'), [3]);
same('filter: an unknown column is a word as typed (url)', F('https://example.com'), [4]);
same('filter: the same url in a real column', F('note:https://example.com'), [4]);
same('filter: an unknown column with = is a word', F('zzz:1'), []);
same('filter: amount> alone changes nothing', F('amount>'), all);
check('filter: an incomplete query never throws', ['amount>', '"', 'city:"', '"date de vente', '-', '|', ':', '=', '!=', '>', 'city:', '-city:', 'a:b:c', '""', '-""', '  '].every(q => Array.isArray(F(q))));
same('filter: a quote not closed goes to the end', F('"à vér'), [1]);
same('filter: an unclosed quote after a column', F('city:"par'), [1, 4]);
same('filter: an empty phrase changes nothing', F('"'), all);
check('filter: the header is never returned', C.filter([['a', 'b'], ['1', '2']], true, '1').every(i => i !== 0));
same('filter: no header, the first row can match', C.filter([['paris'], ['lyon']], false, 'paris'), [0]);

// 6. 50,000 rows of 10 columns
const cities = ['Paris', 'Lyon', 'Marseille', 'Bordeaux', 'Évry', 'Nîmes'];
const big = [['name', 'city', 'amount', 'date', 'c5', 'c6', 'c7', 'c8', 'c9', 'c10']];
for (let i = 0; i < 50000; i++) {
  big.push([
    'Name ' + i, cities[i % cities.length], String((i * 7) % 100000) + ',50',
    String((i % 28) + 1).padStart(2, '0') + '/01/2027', 'text ' + i, 'x' + (i % 97),
    '1 ' + (200 + (i % 800)) + ',00 €', (i % 2 ? 'oui' : 'non'), 'a' + i + '@example.com', 'note ' + (i % 13),
  ]);
}
const bigF = q => {
  const t0 = process.hrtime.bigint();
  const r = C.filter(big, true, q);
  return { ms: Number(process.hrtime.bigint() - t0) / 1e6, r };
};
for (const q of ['zzzznotfound', 'paris', 'city=lyon', 'amount>50000', 'date>=2027-01-20 -note 3', 'name=Name 12345']) {
  const { ms, r } = bigF(q);
  check(`filter: 50,000 rows under half a second (${q})`, ms < 500, ms.toFixed(1) + ' ms, ' + r.length + ' rows');
}
