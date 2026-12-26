// The CSV filter's small query language (web/public/csv.js, TalixioCsv.filter).
'use strict';
const C = require('./load').app().window.TalixioCsv;
const { performance } = require('perf_hooks');
const rows = [
  ['Name', 'City', 'Amount', 'Date de vente', 'Note'],
  ['Alice', 'Paris', '1 200,50', '31/01/2027', 'Draft'],
  ['Bob', 'Lyon', '900', '2027-02-01', ''],
  ['Carol', 'paris', '1200.50', '2027-01-31', 'final'],
  ['Dan', 'Marseille', 'abc', '', '10:30 https://example.com'],
  ['Élodie', 'Lyon', '1 200', '15/03/2027', 'draft'],
];
const filter = (query, source = rows, header = true) => C.filter(source, header, query);

same('csv filter: an empty query shows every data row, never the header', filter('  '), [1, 2, 3, 4, 5]);
same('csv filter: a word ignores case', filter('ALICE'), [1]);
same('csv filter: a word ignores accents', filter('elodie'), [5]);
same('csv filter: every word must match', filter('lyon 900'), [2]);
same('csv filter: a quoted phrase is one word', filter('"10:30 https://example.com"'), [4]);
same('csv filter: a leading minus excludes a word', filter('-paris'), [2, 4, 5]);
same('csv filter: a quoted word can be excluded', filter('-"draft"'), [2, 3, 4]);
same('csv filter: words can be alternatives', filter('paris|lyon'), [1, 2, 3, 5]);

same('csv filter: a column contains text', filter('city:par'), [1, 3]);
same('csv filter: equals means the whole cell', filter('city=paris'), [1, 3]);
same('csv filter: equals does not mean contains', filter('city=par'), []);
same('csv filter: not equals is the complement', filter('city!=paris'), [2, 4, 5]);
same('csv filter: a negated column term', filter('-city:paris'), [2, 4, 5]);
same('csv filter: an empty column', filter('note:'), [2]);
same('csv filter: a nonempty column', filter('-note:'), [1, 3, 4, 5]);
same('csv filter: a quoted header with spaces', filter('"date de vente":2027'), [1, 2, 3, 5]);
same('csv filter: alternatives in a column', filter('city:paris|lyon'), [1, 2, 3, 5]);
same('csv filter: alternatives after equals', filter('city=paris|lyon'), [1, 2, 3, 5]);
same('csv filter: alternatives after not equals', filter('city!=paris|lyon'), [4]);

same('csv filter: a letter names a column when no header has that name', filter('B:paris'), [1, 3]);
same('csv filter: AA names the twenty-seventh column', filter('AA:needle', [Array(26).fill('').concat('needle')], false), [0]);
const headerFirst = [['B', 'A'], ['wrong', 'right'], ['right', 'wrong']];
same('csv filter: a header name wins over a column letter', filter('A:right', headerFirst), [1]);

same('csv filter: numeric greater than', filter('amount>1000'), [1, 3, 5]);
same('csv filter: numeric greater than or equal, with a quoted number', filter('amount>="1 200,50"'), [1, 3]);
same('csv filter: numeric greater than with a quoted decimal comma', filter('amount>"1 199,50"'), [1, 3, 5]);
same('csv filter: an unquoted decimal comma stays in the comparison', filter('amount>1200,49'), [1, 3]);
same('csv filter: numeric less than', filter('amount<1000'), [2]);
same('csv filter: numeric less than or equal', filter('amount<=900'), [2]);
same('csv filter: a space without quotes starts another word', filter('amount>1 200'), [1, 3, 5]);
same('csv filter: numeric equality uses toNum', filter('amount=1200.5'), [1, 3]);
same('csv filter: numeric inequality is exactly the complement', filter('amount!=1200.5'), [2, 4, 5]);
same('csv filter: an ordered comparison does not accept text', filter('amount>abc'), []);

same('csv filter: dates compare across ISO and French forms', filter('"date de vente">2027-01-31'), [2, 5]);
same('csv filter: dates greater than or equal', filter('"date de vente">=31/01/2027'), [1, 2, 3, 5]);
same('csv filter: dates less than', filter('"date de vente"<2027-02-01'), [1, 3]);
same('csv filter: dates less than or equal', filter('"date de vente"<=31/01/2027'), [1, 3]);
same('csv filter: date equality across forms', filter('"date de vente"=2027-01-31'), [1, 3]);
same('csv filter: date inequality includes empty and different cells', filter('"date de vente"!=2027-01-31'), [2, 4, 5]);

same('csv filter: an unknown column leaves the word as typed', filter('10:30'), [4]);
same('csv filter: a URL is not a column query', filter('https://example.com'), [4]);
same('csv filter: an unknown column can be excluded', filter('-10:30'), [1, 2, 3, 5]);
same('csv filter: an unknown column searches the whole word', filter('missing:paris', [['foo'], ['missing:paris'], ['paris']], false), [1]);
same('csv filter: an unfinished comparison is ignored', filter('amount>'), [1, 2, 3, 4, 5]);
same('csv filter: an unclosed quote runs to the end', filter('note:"draft'), [1, 5]);

const french = require('./load').app({ lang: 'fr' }).window;
check('csv filter: the examples have a French translation', french.t('Examples: "date de vente":2027, amount>1200, -draft') === 'Exemples : "date de vente":2027, amount>1200, -brouillon');

const many = Array.from({ length: 50000 }, (_, i) => Array.from({ length: 10 }, (_, c) =>
  c === 0 ? (i % 2 ? 'Paris' : 'Lyon') : c === 1 ? String(i % 2000) : `value ${i} ${c}`));
const started = performance.now();
const found = filter('A:paris B>1000 "value 49999"', many, false);
const elapsed = performance.now() - started;
same('csv filter: finds the expected row in 50,000 rows of 10 columns', found, [49999]);
check(`csv filter: 50,000 rows of 10 columns take under half a second (${elapsed.toFixed(1)} ms)`, elapsed < 500, elapsed.toFixed(1));
