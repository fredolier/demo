// What a CSV file holds (web/public/csv.js): read, written, its numbers.
'use strict';
const C = require('./load').app().window.TalixioCsv;
same('csv: quotes, separators and line breaks inside quotes', C.parse('a;"b;c"\n"d ""e""\nf";g', ';').rows, [['a', 'b;c'], ['d "e"\nf', 'g']]);
check('csv: the separator is found', C.detect('a;b\n1,5;2') === ';' && C.detect('a\tb\n1\t2') === '\t');
check('csv: written back with quotes where needed', C.stringify([['a', 'b;c'], ['1', '']], { sep: ';' }) === 'a;"b;c"\n1;\n');
same('csv: numbers as they are written in French and in English', ['1 234,5', '1,234.5', '12 %', '-3'].map(C.toNum), [1234.5, 1234.5, 12, -3]);
check('csv: what is a number', C.isNum('1 200') && C.isNum('45 €') && !C.isNum('12 rue') && !C.isNum(''));

// The filter's query language.
{
  const rows = [['Name', 'City', 'Amount', 'date de vente', 'Note'], ['Ann', 'Paris', '1 200,50', '2027-01-31', ''], ['Bob', 'Lyon', '99', '15/02/2027', 'à 10:30 https://example.com'], ['Éva', 'Nice', '', '31/01/2027', 'ok'], ['Zed', 'Paris', '5 €', 'n/a', 'x']];
  const f = q => C.filter(rows, true, q);
  same('filter: empty shows all, never the header', f('  '), [1, 2, 3, 4]);
  same('filter: no header: the first row is a row', C.filter(rows, false, 'name'), [0]);
  same('filter: words, accents and case', [f('eva'), f('PARIS 1 200'), f('"à 10"'), f('-paris')], [[3], [1], [2], [2, 3]]);
  same('filter: column', [f('city:par'), f('city=par'), f('city=PARIS'), f('city!=paris'), f('note:'), f('-note:')], [[1, 4], [], [1, 4], [2, 3], [1], [2, 3, 4]]);
  same('filter: quoted column, letter', [f('"date de vente":2027'), f('B:lyon'), f('b=nice')], [[1, 2, 3], [2], [3]]);
  same('filter: numbers', [f('amount>1'), f('amount>"1 200,50"'), f('amount>=1200,50'), f('amount<100'), f('amount=5'), f('amount!=5')], [[1, 2, 4], [], [1], [2, 4], [4], [1, 2, 3]]);
  same('filter: dates in both forms', [f('"date de vente">=2027-01-31'), f('"date de vente"=31/01/2027'), f('"date de vente"<2027-02-01'), f('"date de vente"!=2027-01-31')], [[1, 2, 3], [1, 3], [1, 3], [2, 4]]);
  same('filter: alternatives', [f('city:paris|lyon'), f('nice|lyon'), f('city=nice|lyon'), f('city!=nice|lyon'), f('-nice|lyon')], [[1, 2, 4], [2, 3], [2, 3], [1, 4], [1, 4]]);
  same('filter: unknown column is a word; typing never fails', [f('10:30'), f('https://example.com'), f('amount>'), f('"city:par'), f('-'), f('city:|')], [[2], [2], [1, 2, 3, 4], [], [1, 2, 3, 4], [1, 2, 3, 4]]);
  const big = Array.from({ length: 50000 }, (_, i) => Array.from({ length: 10 }, (_, c) => (c === 2 ? String(i * 3) : 'Café ' + c + ' ligne ' + i)));
  big.unshift(Array.from({ length: 10 }, (_, c) => 'col' + c));
  const t0 = Date.now(); C.filter(big, true, 'cafe -zzz col2>1000 ligne|x col1:49');
  check('filter: 50,000 rows under half a second', Date.now() - t0 < 500);
}
