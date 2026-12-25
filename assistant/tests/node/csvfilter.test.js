// The query language of the CSV box (TalixioCsv.filter).
'use strict';
const C = require('./load').app().window.TalixioCsv;
const rows = [
  ['Name', 'City', 'Amount', 'date de vente', 'Note'],
  ['Élodie', 'Paris', '1 200,50', '2027-01-31', 'vip'],
  ['Bob', 'Lyon', '300', '15/02/2027', ''],
  ['Chloé', 'Nice', '', '31/12/2026', 'call 10:30 https://example.com'],
  ['Dan', 'Paris', 'abc', '2027-01-31', 'red wine'],
  ['Eve', 'Lyon', '1,5', '', 'Wine'],
];
const f = q => C.filter(rows, true, q);
same('filter: empty shows all but the header', f(''), [1, 2, 3, 4, 5]);
same('filter: no header keeps row 0', C.filter(rows, false, 'name'), [0]);
same('filter: words, case and accents', f('elodie PARIS'), [1]);
same('filter: phrase', f('"red wine"'), [4]);
same('filter: minus', f('wine -red'), [5]);
same('filter: or', f('nice|bob'), [2, 3]);
same('filter: column contains', f('city:par'), [1, 4]);
same('filter: column whole cell', f('city=paris'), [1, 4]);
same('filter: column not', f('city!=paris'), [2, 3, 5]);
same('filter: empty cell', f('note:'), [2]);
same('filter: non-empty cell', f('-note:'), [1, 3, 4, 5]);
same('filter: quoted column', f('"date de vente":2027'), [1, 2, 4]);
same('filter: letter', f('B:lyon'), [2, 5]);
same('filter: header name beats letter', C.filter([['B', 'A'], ['x', 'y']], true, 'b:x'), [1]);
same('filter: number >', f('amount>299'), [1, 2]);
same('filter: number with space', f('amount>"1 200,50"'), []);
same('filter: number >=', f('amount>=1200,50'), [1]);
same('filter: amount>1 200 is amount>1 and the word 200', f('amount>1 200'), [1]);
same('filter: lower', f('amount<2'), [5]);
same('filter: date forms against either', f('"date de vente">=31/01/2027'), [1, 2, 4]);
same('filter: date iso value', f('"date de vente"<2027-01-01'), [3]);
same('filter: date =', f('"date de vente"=31/01/2027'), [1, 4]);
same('filter: number =', f('amount=300,0'), [2]);
same('filter: != is the rest of =', f('amount!=300'), [1, 3, 4, 5]);
same('filter: date != complement', f('"date de vente"!=2027-01-31'), [2, 3, 5]);
same('filter: or after =', f('city=paris|lyon'), [1, 2, 4, 5]);
same('filter: or after !=', f('city!=paris|lyon'), [3]);
same('filter: unknown column is a word', f('10:30'), [3]);
same('filter: url', f('https://example.com'), [3]);
same('filter: unfinished comparison changes nothing', f('amount>'), [1, 2, 3, 4, 5]);
same('filter: unclosed quote', f('"red wi'), [4]);
same('filter: bare minus', f('-'), [1, 2, 3, 4, 5]);
same('filter: negated column', f('-city:paris'), [2, 3, 5]);
// speed: 50,000 rows of 10 columns
const big = [Array.from({ length: 10 }, (_, c) => 'col' + c)];
for (let i = 0; i < 50000; i++) big.push(Array.from({ length: 10 }, (_, c) => (c === 2 ? String(i * 1.5) : c === 3 ? '2027-01-' + String(1 + i % 28).padStart(2, '0') : 'été ' + c + ' ' + i)));
for (const q of ['ete 7 49999', 'col2>100 col3<2027-01-10 -col1:9', 'col4=zzz|yyy', 'col0!=x col5:1|2|3 foo|bar']) {
  const t = Date.now(); C.filter(big, true, q);
  check('filter: 50,000 rows fast: ' + q, Date.now() - t < 500, Date.now() - t + ' ms');
}
