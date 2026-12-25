// What a CSV file holds (web/public/csv.js): read, written, its numbers.
'use strict';
const C = require('./load').app().window.TalixioCsv;
same('csv: quotes, separators and line breaks inside quotes', C.parse('a;"b;c"\n"d ""e""\nf";g', ';').rows, [['a', 'b;c'], ['d "e"\nf', 'g']]);
check('csv: the separator is found', C.detect('a;b\n1,5;2') === ';' && C.detect('a\tb\n1\t2') === '\t');
check('csv: written back with quotes where needed', C.stringify([['a', 'b;c'], ['1', '']], { sep: ';' }) === 'a;"b;c"\n1;\n');
same('csv: numbers as they are written in French and in English', ['1 234,5', '1,234.5', '12 %', '-3'].map(C.toNum), [1234.5, 1234.5, 12, -3]);
check('csv: what is a number', C.isNum('1 200') && C.isNum('45 €') && !C.isNum('12 rue') && !C.isNum(''));

// the filter's query language
{
  const R = [['name', 'city', 'amount', 'date de vente', 'note'], ['Élodie', 'Paris', '1 200,50', '2027-01-31', 'at 10:30'], ['Bob', 'Lyon', '99', '15/02/2027', ''], ['Chloé', 'Nice', '', '', 'see https://example.com'], ['Dan', 'Paris', '5', '01/01/2026', 'x']];
  const f = q => C.filter(R, true, q);
  same('filter: empty and words', [f(''), f('  '), f('elodie'), f('paris -dan'), f('"see https"'), f('paris|nice')], [[1, 2, 3, 4], [1, 2, 3, 4], [1], [1], [3], [1, 3, 4]]);
  same('filter: columns', [f('city:par'), f('city=par'), f('city!=paris'), f('note:'), f('-note:'), f('"date de vente":2027'), f('C:5'), f('city=lyon|nice'), f('city!=lyon|nice')], [[1, 4], [], [2, 3], [2], [1, 3, 4], [1, 2], [1, 4], [2, 3], [1, 4]]);
  same('filter: numbers and dates', [f('amount>1'), f('amount>"1 200,50"'), f('amount>=1200,50'), f('amount<10'), f('amount=99'), f('amount!=99'), f('"date de vente">2027-01-31'), f('"date de vente"<=31/01/2027'), f('"date de vente"=31/01/2027'), f('"date de vente"!=31/01/2027')], [[1, 2, 4], [], [1], [4], [2], [1, 3, 4], [2], [1, 4], [1], [2, 3, 4]]);
  same('filter: unknown columns and unfinished queries', [f('10:30'), f('https://example.com'), f('amount>'), f('city:"par'), f('"paris'), f('-')], [[1], [3], [1, 2, 3, 4], [1, 4], [1, 4], [1, 2, 3, 4]]);
  same('filter: no header', [C.filter(R, false, 'name'), C.filter(R, false, 'B:lyon')], [[0], [2]]);
  const big = Array.from({ length: 50000 }, (_, i) => Array.from({ length: 10 }, (_, c) => 'cell' + ((i * 7 + c) % 977) + ' é'));
  big.unshift(Array.from({ length: 10 }, (_, c) => 'col' + c));
  const t0 = Date.now(); C.filter(big, true, 'cell5 -cell9 col1:cell3|cell4 col2>3'); C.filter(big, true, 'zzz');
  check('filter: 50,000 rows under half a second (' + (Date.now() - t0) + ' ms)', Date.now() - t0 < 500);
}
