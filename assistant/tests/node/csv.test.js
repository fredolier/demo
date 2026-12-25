// What a CSV file holds (web/public/csv.js): read, written, its numbers.
'use strict';
const C = require('./load').app().window.TalixioCsv;
same('csv: quotes, separators and line breaks inside quotes', C.parse('a;"b;c"\n"d ""e""\nf";g', ';').rows, [['a', 'b;c'], ['d "e"\nf', 'g']]);
check('csv: the separator is found', C.detect('a;b\n1,5;2') === ';' && C.detect('a\tb\n1\t2') === '\t');
check('csv: written back with quotes where needed', C.stringify([['a', 'b;c'], ['1', '']], { sep: ';' }) === 'a;"b;c"\n1;\n');
same('csv: numbers as they are written in French and in English', ['1 234,5', '1,234.5', '12 %', '-3'].map(C.toNum), [1234.5, 1234.5, 12, -3]);
check('csv: what is a number', C.isNum('1 200') && C.isNum('45 €') && !C.isNum('12 rue') && !C.isNum(''));

// the filter box's language
{
  const rows = [['Name', 'City', 'Amount', 'date de vente', 'Note'],
    ['Zoé', 'Paris', '1 200,50', '2027-01-31', 'at 10:30'], ['Bob', 'Lyon', '99', '15/02/2027', ''],
    ['Élodie', 'Paris', '', '', 'see https://example.com'], ['Al', 'Lille', '1200,5', '31/01/2027', 'x']];
  const f = q => C.filter(rows, true, q);
  same('filter: empty shows all, never the header', f(''), [1, 2, 3, 4]);
  same('filter: no header: all rows', C.filter(rows, false, '  '), [0, 1, 2, 3, 4]);
  same('filter: accents and case', f('ELODIE'), [3]);
  same('filter: words all must match', f('paris zoe'), [1]);
  same('filter: phrase, exclusion', [f('"at 10"'), f('-paris'), f('-"at 10"')], [[1], [2, 4], [2, 3, 4]]);
  same('filter: column', [f('city:par'), f('city=par'), f('city!=paris'), f('note:'), f('-note:')], [[1, 3], [], [2, 4], [2], [1, 3, 4]]);
  same('filter: quoted column and letter', [f('"date de vente":2027'), f('B=lyon'), f('b:lyon')], [[1, 2, 4], [2], [2]]);
  same('filter: header name wins over letter', C.filter([['B', 'x'], ['1', '2'], ['3', '4']], true, 'b=1'), [1]);
  same('filter: numbers', [f('amount>1200'), f('amount>"1 200,50"'), f('amount>=1200,5'), f('amount<100'), f('amount=1200,5')], [[1, 4], [], [1, 4], [2], [1, 4]]);
  same('filter: dates both forms', [f('"date de vente">=2027-01-31'), f('"date de vente"<01/02/2027'), f('"date de vente"=31/01/2027'), f('"date de vente"!=2027-01-31')], [[1, 2, 4], [1, 4], [1, 4], [2, 3]]);
  same('filter: != is the rest of =', f('amount!=99'), [1, 3, 4]);
  same('filter: alternatives', [f('paris|lyon'), f('city=lille|lyon'), f('city!=lille|lyon'), f('city:lil|lyo')], [[1, 2, 3], [2, 4], [1, 3], [2, 4]]);
  same('filter: unknown column is a word', [f('10:30'), f('https://example.com'), f('-10:30')], [[1], [3], [2, 3, 4]]);
  same('filter: unfinished queries', [f('amount>'), f('city:'), f('"par'), f('-'), f('amount>abc')], [[1, 2, 3, 4], [], [1, 3], [1, 2, 3, 4], []]);
  const big = Array.from({ length: 50001 }, (_, i) => i ? Array.from({ length: 10 }, (_, c) => c === 3 ? String(i * 3.5) : 'Valeur é' + ((i * (c + 7)) % 997)) : ['a', 'b', 'c', 'amt', 'e', 'f', 'g', 'h', 'i', 'j']);
  const t0 = Date.now(); C.filter(big, true, 'valeur -zzz c:va amt>1000 a|b'); const dt = Date.now() - t0;
  check('filter: 50,000 rows under half a second', dt < 500, dt + ' ms');
}
