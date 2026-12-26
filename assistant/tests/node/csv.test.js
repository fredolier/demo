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
  const rows = C.parse('Name,City,Amount,"Date de vente",Note\nAnn,Paris,"1 200,50",2027-01-31,\nBob,Lyon,950,15/02/2026,x\nÉlise,paris,12,2027-03-01,10:30 https://example.com\nCy,Nice,,,"a b"', ',').rows;
  const F = (q, h = true) => C.filter(rows, h, q).join();
  check('filter: empty shows all, header never', F('') === '1,2,3,4' && F('  ') === '1,2,3,4' && F('', false) === '0,1,2,3,4');
  check('filter: words, phrases, minus, accents', F('paris') === '1,3' && F('elise paris') === '3' && F('"a b"') === '4' && F('paris -ann') === '3' && F('PARIS|nice') === '1,3,4');
  check('filter: columns', F('city:par') === '1,3' && F('city=paris') === '1,3' && F('city=par') === '' && F('city!=paris') === '2,4' && F('"date de vente":2027') === '1,3' && F('C:950') === '2');
  check('filter: empty / not empty', F('amount:') === '4' && F('-amount:') === '1,2,3' && F('note:') === '1' && F('-note:') === '2,3,4');
  check('filter: numbers', F('amount>"1 200,50"') === '' && F('amount>=1200,50') === '1' && F('amount<1000') === '2,3' && F('amount=950') === '2' && F('amount!=950') === '1,3,4');
  check('filter: dates', F('"date de vente">2027-01-01') === '1,3' && F('"date de vente"<=31/01/2027') === '1,2' && F('"date de vente"=31/01/2027') === '1' && F('"date de vente"!=2027-01-31') === '2,3,4');
  check('filter: alternatives', F('city:paris|lyon') === '1,2,3' && F('city=paris|nice') === '1,3,4' && F('city!=paris|nice') === '2');
  check('filter: unknown column and typing', F('10:30') === '3' && F('https://example.com') === '3' && F('amount>') === '1,2,3,4' && F('"a b') === '4' && F('zzz>3') === '');
  const big = Array.from({ length: 50000 }, (_, i) => Array.from({ length: 10 }, (_, c) => (c === 2 ? String(i) : 'Cellule é' + ((i * 7 + c) % 97))));
  big.unshift(Array.from({ length: 10 }, (_, c) => 'col' + c));
  const t0 = Date.now(); C.filter(big, true, 'cellule col2>100 -"é5" col1:e|x'); C.filter(big, true, 'col0:zz');
  const ms = Date.now() - t0; check('filter: 50,000 rows fast (' + ms + ' ms for two queries)', ms < 500);
}
