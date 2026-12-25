// The CSV filter's small query language (web/public/csv.js, TalixioCsv.filter).
'use strict';
const a = require('./load').app({ lang: 'fr' }), C = a.window.TalixioCsv;
const examples = 'Examples: "date de vente":2027 · amount>"1 200,50" · city:paris|lyon';
check('csv filter: the examples title has French', a.window.t(examples).startsWith('Exemples :'));
const rows = [
  ['City', 'Date de vente', 'Amount', 'Note'],
  ['Paris', '31/01/2027', '1 200,50', 'Café au lait'],
  ['Lyon', '2027-02-01', '800', 'Thé'],
  ['paris', '2027-01-30', '', 'CAFE'],
  ['Mars', '', 'abc', '10:30 https://example.com'],
  ['', '2027-01-31', '1200.5', ''],
];
const all = [1, 2, 3, 4, 5];
const f = q => C.filter(rows, true, q);

same('csv filter: an empty query shows every data row, never the header', f('  '), all);
same('csv filter: without a header the first row is data too', C.filter(rows, false, ''), [0, 1, 2, 3, 4, 5]);
same('csv filter: case and accents do not count', f('cafe'), [1, 3]);
same('csv filter: all words must match', f('paris cafe'), [1, 3]);
same('csv filter: a quoted phrase is one word', f('"café au lait"'), [1]);
same('csv filter: a leading dash excludes a word', f('paris -lait'), [3]);
same('csv filter: alternatives in a word', f('lyon|mars'), [2, 4]);

same('csv filter: a column substring', f('city:par'), [1, 3]);
same('csv filter: a whole cell, not a substring', f('city=pari'), []);
same('csv filter: column alternatives', f('city:paris|lyon'), [1, 2, 3]);
same('csv filter: equality alternatives', f('city=paris|lyon'), [1, 2, 3]);
same('csv filter: inequality is the complement of equality', f('city!=paris|lyon'), [4, 5]);
same('csv filter: an empty column', f('city:'), [5]);
same('csv filter: a non-empty column', f('-city:'), [1, 2, 3, 4]);
same('csv filter: a quoted header with spaces', f('"date de vente":2027-02'), [2]);
same('csv filter: a column letter', f('A:paris'), [1, 3]);

same('csv filter: numbers use the CSV number reader', f('amount=1200.5'), [1, 5]);
same('csv filter: numeric inequality includes other kinds and empty cells', f('amount!=1200.5'), [2, 3, 4]);
same('csv filter: greater than', f('amount>1000'), [1, 5]);
same('csv filter: greater than or equal, with a quoted number', f('amount>="1 200,50"'), [1, 5]);
same('csv filter: less than rejects empty and non-numeric cells', f('amount<1000'), [2]);
same('csv filter: less than or equal', f('amount<=800'), [2]);
same('csv filter: an unquoted space separates words', f('amount>1 200'), [1, 5]);

same('csv filter: ISO and French dates compare together', f('"date de vente"=2027-01-31'), [1, 5]);
same('csv filter: date inequality is the complement of equality', f('"date de vente"!=31/01/2027'), [2, 3, 4]);
same('csv filter: dates greater than', f('"date de vente">31/01/2027'), [2]);
same('csv filter: dates greater than or equal', f('"date de vente">=2027-01-31'), [1, 2, 5]);
same('csv filter: dates less than', f('"date de vente"<01/02/2027'), [1, 3, 5]);
same('csv filter: dates less than or equal', f('"date de vente"<=2027-01-30'), [3]);
same('csv filter: an invalid date is not a date', f('"date de vente">2027-02-30'), []);

same('csv filter: an unknown column leaves a time as text', f('10:30'), [4]);
same('csv filter: an unknown column leaves a URL as text', f('https://example.com'), [4]);
same('csv filter: an unknown column can be excluded', f('-10:30'), [1, 2, 3, 5]);
same('csv filter: an incomplete comparison changes nothing', f('amount>'), all);
same('csv filter: other incomplete comparisons change nothing', f('amount>='), all);
same('csv filter: an incomplete equality changes nothing', f('amount='), all);
same('csv filter: an incomplete inequality changes nothing', f('amount!='), all);
same('csv filter: an unclosed quote runs to the end', f('"café au'), [1]);
same('csv filter: an unclosed quoted value runs to the end', f('city:"Par'), [1, 3]);
same('csv filter: a dash alone changes nothing', f('-'), all);

{
  const named = [['A', 'B'], ['header', 'letter'], ['x', 'y']];
  same('csv filter: a header name wins over a column letter', C.filter(named, true, 'A:header'), [1]);
  const wide = [Array.from({ length: 27 }, (_, i) => 'h' + i), Array.from({ length: 27 }, (_, i) => 'v' + i)];
  wide[0][0] = 'Name';
  same('csv filter: AA addresses the twenty-seventh column', C.filter(wide, true, 'AA:v26'), [1]);
  same('csv filter: a letter beyond the table is ordinary text', C.filter(wide, true, 'AB:v26'), []);
}
{
  const ragged = [['A', 'B'], ['x'], ['x', 'y']];
  same('csv filter: a missing cell is empty', C.filter(ragged, true, 'B:'), [1]);
}

{
  const many = [['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9']];
  for (let i = 0; i < 50000; i++) many.push(Array.from({ length: 10 }, (_, c) => c === 0 ? (i % 2 ? 'Paris' : 'Lyon') : c === 2 ? String(i) : 'value ' + i + ' column ' + c));
  const start = performance.now();
  const seen = C.filter(many, true, 'A:paris|lyon C>25000 -"value 1"');
  const elapsed = performance.now() - start;
  check('csv filter: 50,000 rows of 10 columns take less than half a second', elapsed < 500, elapsed.toFixed(1) + ' ms');
  check('csv filter: the large result stays in source order', seen.length > 0 && seen.every((r, i) => i === 0 || r > seen[i - 1]));
}
