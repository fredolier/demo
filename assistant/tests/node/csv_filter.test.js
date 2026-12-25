// The filter box of the CSV table: TalixioCsv.filter(rows, header, query).
'use strict';
const F = require('./load').app().window.TalixioCsv;
const rows = F.parse([
  'name,city,amount,date de vente,note',
  'Zoé,Paris,"1 200,50",2027-01-31,call 10:30',
  'Émile,Lyon,300,15/02/2027,see https://example.com',
  'Anne,paris,,2026-12-31,',
  'Bob,New York,1200.5,31/01/2027,x',
].join('\n'), ',').rows;
const q = s => F.filter(rows, true, s);
same('filter: empty query shows all, no header', q(''), [1, 2, 3, 4]);
same('filter: no header row: all rows', F.filter(rows, false, ''), [0, 1, 2, 3, 4]);
same('filter: words, case and accents', q('zoe PARIS'), [1]);
same('filter: phrase', q('"new york"'), [4]);
same('filter: minus', q('paris -zoe'), [3]);
same('filter: alternatives', q('lyon|york'), [2, 4]);
same('filter: column contains', q('city:par'), [1, 3]);
same('filter: column whole cell', q('city=paris'), [1, 3]);
same('filter: column not', q('city!=paris'), [2, 4]);
same('filter: empty cell', q('amount:'), [3]);
same('filter: not empty', q('-amount:'), [1, 2, 4]);
same('filter: quoted column', q('"date de vente":2027'), [1, 2, 4]);
same('filter: letter', q('B=lyon'), [2]);
same('filter: letter beyond', q('Z:lyon'), []);
same('filter: number compare', q('amount>1200'), [1, 4]);
same('filter: number quoted', q('amount>"1 200,50"'), []);
same('filter: >=', q('amount>=1200,5'), [1, 4]);
same('filter: <', q('amount<1000'), [2]);
same('filter: = numbers', q('amount=1200,5'), [1, 4]);
same('filter: != is the rest of =', q('amount!=1200,5'), [2, 3]);
same('filter: dates both forms', q('"date de vente">=2027-01-31'), [1, 2, 4]);
same('filter: dates other form', q('"date de vente"<31/01/2027'), [3]);
same('filter: date =', q('"date de vente"=31/01/2027'), [1, 4]);
same('filter: alternatives after =', q('city=lyon|"new york"'), [2, 4]);
same('filter: unknown column is a word', q('10:30'), [1]);
same('filter: url', q('https://example.com'), [2]);
same('filter: incomplete', q('amount>'), [1, 2, 3, 4]);
same('filter: open quote', q('"new yo'), [4]);
same('filter: amount>1 200 is two terms', q('amount>1 200'), [1, 4]);
same('filter: header never shown', q('name'), []);
same('filter: header text with no header flag', F.filter(rows, false, 'name'), [0]);
// speed
const big = Array.from({ length: 50000 }, (_, i) => Array.from({ length: 10 }, (_, c) => `Cellule é${i % 97} ${c} ${i}`));
big.unshift(Array.from({ length: 10 }, (_, c) => 'h' + c));
const t0 = Date.now(); F.filter(big, true, 'cellule -zzz e5|e6 h3:9 h4>3'); F.filter(big, true, 'é12 "0 4"');
check('filter: 50,000 rows under half a second', Date.now() - t0 < 500, (Date.now() - t0) + ' ms');
