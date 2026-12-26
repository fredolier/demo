// The filter box of the CSV table (web/public/csv.js, TalixioCsv.filter): a small query language.
'use strict';
const C = require('./load').app().window.TalixioCsv;
const rows = C.parse([
  'Name,City,amount,date de vente,Note',
  'Ana,Paris,"1 200,50",2027-01-31,rendez-vous 10:30',
  'Émile,Lyon,15,15/03/2026,see https://example.com',
  'Bob,PARIS,,2027-02-10,',
  'Zoé,Nice,1200.5,31/01/2027,x',
].join('\n'), ',').rows;
const f = q => Array.from(C.filter(rows, true, q));
same('filter: empty query shows all but the header', f(''), [1, 2, 3, 4]);
same('filter: header row is a row when there is no header', Array.from(C.filter(rows, false, '')), [0, 1, 2, 3, 4]);
same('filter: words, accents and case', f('emile'), [2]);
same('filter: every word', f('paris ana'), [1]);
same('filter: phrase and exclusion', [f('"rendez-vous 10"'), f('-paris')], [[1], [2, 4]]);
same('filter: alternatives', [f('lyon|nice'), f('city:lyon|nice'), f('city=paris|nice'), f('city!=paris|nice')], [[2, 4], [2, 4], [1, 3, 4], [2]]);
same('filter: column, whole cell, not', [f('city:ari'), f('city=ari'), f('city=paris'), f('city!=paris')], [[1, 3], [], [1, 3], [2, 4]]);
same('filter: empty and filled', [f('amount:'), f('-amount:'), f('note=')], [[3], [1, 2, 4], [3]]);
same('filter: quoted column and letter', [f('"date de vente":2027'), f('B:lyon'), f('b:lyon'), f('E:x')], [[1, 3, 4], [2], [2], [2, 4]]);
same('filter: header name wins over a letter', Array.from(C.filter([['b', 'a'], ['1', '2'], ['3', '4']], true, 'b:1')), [1]);
same('filter: numbers', [f('amount>1'), f('amount>"1 200,50"'), f('amount>=1200,50'), f('amount<100'), f('amount=1200.5'), f('amount!=1200.5')], [[1, 2, 4], [], [1, 4], [2], [1, 4], [2, 3]]);
same('filter: amount>1 200 is amount>1 and the word 200', f('amount>1 200'), [1, 4]);
same('filter: dates', [f('"date de vente">2027-01-01'), f('"date de vente"<=31/01/2027'), f('"date de vente"=31/01/2027'), f('"date de vente"!=2027-01-31')], [[1, 3, 4], [1, 2, 4], [1, 4], [2, 3]]);
same('filter: a cell not of the kind does not match', [f('city>1'), f('amount<5'), f('-amount<5')], [[], [], [1, 2, 3, 4]]);
same('filter: != is what = leaves out', f('amount!=15'), [1, 3, 4]);
same('filter: no such column is a word', [f('10:30'), f('https://example.com'), f('zz:x')], [[1], [2], []]);
same('filter: never fails while typing', [f('amount>'), f('amount>abc'), f('"rendez'), f('-'), f('city:"par'), f('|'), f('city!=')], [[1, 2, 3, 4], [1, 2, 3, 4], [1], [1, 2, 3, 4], [1, 3], [1, 2, 3, 4], [1, 2, 3, 4]]);
{
  const big = [['id', 'name', 'city', 'amount', 'date', 'a', 'b', 'c', 'd', 'e']];
  for (let i = 0; i < 50000; i++) big.push([String(i), 'Név ' + i, 'Ville' + (i % 90), String(i * 1.5), '2027-01-' + String(1 + (i % 28)).padStart(2, '0'), 'x', 'y', 'z', 'w', 'v']);
  const t = Date.now(), n = C.filter(big, true, 'nev -ville3 city:ville1|ville2 amount>100 date<=2027-01-15').length;
  check('filter: 50,000 rows in under half a second (' + (Date.now() - t) + ' ms, ' + n + ' rows)', Date.now() - t < 500 && n > 0);
}
const fr = require('./load').app({ lang: 'fr' }).window;
check('filter: the title has its French', Object.keys(fr.I18N.fr).some(k => k.startsWith('Words must all match')));
