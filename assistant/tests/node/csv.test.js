// What a CSV file holds (web/public/csv.js): read, written, its numbers.
'use strict';
const C = require('./load').app().window.TalixioCsv;
same('csv: quotes, separators and line breaks inside quotes', C.parse('a;"b;c"\n"d ""e""\nf";g', ';').rows, [['a', 'b;c'], ['d "e"\nf', 'g']]);
check('csv: the separator is found', C.detect('a;b\n1,5;2') === ';' && C.detect('a\tb\n1\t2') === '\t');
check('csv: written back with quotes where needed', C.stringify([['a', 'b;c'], ['1', '']], { sep: ';' }) === 'a;"b;c"\n1;\n');
same('csv: numbers as they are written in French and in English', ['1 234,5', '1,234.5', '12 %', '-3'].map(C.toNum), [1234.5, 1234.5, 12, -3]);
check('csv: what is a number', C.isNum('1 200') && C.isNum('45 €') && !C.isNum('12 rue') && !C.isNum(''));

// The filter box's query language.
{
  const rows = C.parse('Name,City,Amount,date de vente,Note\nAnne,Paris,"1 200,50",2027-01-31,\nÉlodie,Lyon,300,15/02/2027,ok 10:30\nBob,Nice,,2026-12-01,see https://example.com\nCarl,paris,5,,x', ',').rows;
  const f = q => C.filter(rows, true, q);
  same('filter: empty query shows all, header never', f(''), [1, 2, 3, 4]);
  same('filter: words, accents, case', [f('elodie'), f('PARIS anne'), f('"ok 10"'), f('-paris')], [[2], [1], [2], [2, 3]]);
  same('filter: alternatives', [f('nice|lyon'), f('city=paris|lyon'), f('city!=paris|lyon')], [[2, 3], [1, 2, 4], [3]]);
  same('filter: columns', [f('city:ari'), f('city=PARIS'), f('city!=paris'), f('note:'), f('-note:'), f('b:lyon'), f('"date de vente":2027'), f('name:élodie')], [[1, 4], [1, 4], [2, 3], [1], [2, 3, 4], [2], [1, 2], [2]]);
  same('filter: numbers', [f('amount>10'), f('amount>"1 200,50"'), f('amount>=1200,50'), f('amount<=5'), f('amount=300'), f('amount!=300')], [[1, 2], [], [1], [4], [2], [1, 3, 4]]);
  same('filter: dates, both forms', [f('"date de vente">2027-02-01'), f('"date de vente"<=31/01/2027'), f('"date de vente"=2027-02-15'), f('"date de vente"!=15/02/2027')], [[2], [1, 3], [2], [1, 3, 4]]);
  same('filter: unknown column is a word, typing never fails', [f('10:30'), f('https://example.com'), f('amount>'), f('city:"par'), f('amount>abc'), f('-')], [[2], [3], [1, 2, 3, 4], [1, 4], [1, 2, 3, 4], [1, 2, 3, 4]]);
  same('filter: no header', [C.filter(rows, false, 'a:name'), C.filter(rows, false, 'c>100')], [[0], [1, 2]]);
  const big = Array.from({ length: 50000 }, (_, i) => Array.from({ length: 10 }, (_, c) => 'cell' + ((i * 7 + c) % 1000) + ' é'));
  const t0 = Date.now(); C.filter(big, true, 'cell5 -cell9 a:cell1|cell2 j>3 "é"');
  check('filter: 50,000 rows under half a second', Date.now() - t0 < 500);
}
