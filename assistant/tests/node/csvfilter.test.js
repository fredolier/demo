// The filter box's query language (web/public/csv.js, TalixioCsv.filter).
'use strict';
const C = require('./load').app().window.TalixioCsv;
const rows = C.parse([
  'Name,City,amount,date de vente,note',
  'Zoé,Paris,"1 200,50",2027-01-31,at 10:30 see https://example.com',
  'Alice,Lyon,50,15/02/2027,',
  'Bob,Paris,1200,31/01/2027,été',
  'Eve,Nice,,,x',
].join('\n'), ',').rows;
const f = (q, h = true) => C.filter(rows, h, q);
same('filter: empty shows all but the header', f('  '), [1, 2, 3, 4]);
same('filter: words, case and accents', f('ZOE paris'), [1]);
same('filter: phrase and exclusion', [f('"at 10:30"'), f('paris -zoe'), f('"unclosed pa')], [[1], [3], []]);
same('filter: column text, whole cell, not', [f('city:par'), f('city=par'), f('city=PARIS'), f('city!=paris')], [[1, 3], [], [1, 3], [2, 4]]);
same('filter: empty cell', [f('note:'), f('-note:'), f('amount:')], [[2], [1, 3, 4], [4]]);
same('filter: quoted column and letter', [f('"date de vente":2027'), f('B:lyon'), f('b=nice')], [[1, 2, 3], [2], [4]]);
same('filter: letters without header', f('A:zoe', false), [1]);
same('filter: numbers', [f('amount>1'), f('amount>"1 200,50"'), f('amount>=1200,50'), f('amount<100'), f('amount=1200.5'), f('amount!=1200,5')], [[1, 2, 3], [], [1], [2], [1], [2, 3, 4]]);
same('filter: dates in both forms', [f('"date de vente">2027-01-31'), f('"date de vente">=31/01/2027'), f('"date de vente"=2027-01-31'), f('"date de vente"!=31/01/2027')], [[2], [1, 2, 3], [1, 3], [2, 4]]);
same('filter: alternatives', [f('paris|lyon'), f('city:nice|lyon'), f('city=nice|lyon'), f('city!=nice|lyon')], [[1, 2, 3], [2, 4], [2, 4], [1, 3]]);
same('filter: unknown column is a word; typing never fails', [f('10:30'), f('https://example.com'), f('amount>'), f('"'), f('-'), f('city:')], [[1], [1], [1, 2, 3, 4], [1, 2, 3, 4], [1, 2, 3, 4], []]);
{
  const big = Array.from({ length: 50000 }, (_, i) => Array.from({ length: 10 }, (_, c) => (c === 2 ? String(i * 3) : c === 3 ? '2027-01-' + (1 + i % 28) : 'Été' + ((i * 7 + c) % 97))));
  big.unshift(Array.from({ length: 10 }, (_, c) => 'col' + c));
  const t = Date.now();
  C.filter(big, true, 'ete5 -ete9 col2>1000 col3>=2027-01-15 col0:ete1|ete2');
  check('filter: 50,000 rows under half a second', Date.now() - t < 500);
}
