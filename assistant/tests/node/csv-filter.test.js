// The CSV filter's small query language (web/public/csv.js).
'use strict';
const { app } = require('./load');
const A = app({ lang: 'fr' }), C = A.window.TalixioCsv;
const rows = [
  ['City', 'Amount', 'Date de vente', 'Note'],
  ['Paris', '1 200,50', '31/01/2027', 'Café au lait'],
  ['Lyon', '800', '2027-02-01', 'Thé'],
  ['paris', '1200.50', '2027-01-31', 'cafe AU LAIT'],
  ['Marseille', '', '', '10:30 https://example.com missing:value'],
  ['', '-3', '2026-12-31', ''],
];
const all = [1, 2, 3, 4, 5], filter = q => C.filter(rows, true, q);
same('csv filter: an empty query shows every data row, never the header', filter(''), all);
same('csv filter: whitespace is an empty query', filter('   '), all);
same('csv filter: words ignore case and accents', filter('CAFE'), [1, 3]);
same('csv filter: a quoted phrase is one word', filter('"cafe au lait"'), [1, 3]);
same('csv filter: all words must match', filter('paris cafe'), [1, 3]);
same('csv filter: words may be in different cells', filter('paris lyon'), []);
same('csv filter: words can be alternatives', filter('paris|lyon'), [1, 2, 3]);
same('csv filter: a minus excludes a word', filter('-paris'), [2, 4, 5]);
same('csv filter: a minus excludes a quoted phrase', filter('-"cafe au lait"'), [2, 4, 5]);
same('csv filter: a column substring', filter('city:paris'), [1, 3]);
same('csv filter: a whole cell', filter('city=paris'), [1, 3]);
same('csv filter: whole cell is not a substring', filter('city=par'), []);
same('csv filter: unequal cells are the complement of equal cells', filter('city!=paris'), [2, 4, 5]);
same('csv filter: an empty column value means an empty cell', filter('city:'), [5]);
same('csv filter: a negated empty column value means a nonempty cell', filter('-city:'), [1, 2, 3, 4]);
same('csv filter: a quoted header names a column', filter('"date de vente":2027'), [1, 2, 3]);
same('csv filter: a letter names a column', filter('A:paris'), [1, 3]);
same('csv filter: a letter works in a comparison', filter('B>1000'), [1, 3]);
same('csv filter: unknown columns remain literal words', filter('10:30'), [4]);
same('csv filter: URLs remain literal words', filter('https://example.com'), [4]);
same('csv filter: an unknown column with a value remains literal', filter('missing:value'), [4]);
same('csv filter: a negated literal unknown column', filter('-10:30'), [1, 2, 3, 5]);
same('csv filter: numeric greater than', filter('amount>800'), [1, 3]);
same('csv filter: numeric greater than or equal', filter('amount>=800'), [1, 2, 3]);
same('csv filter: numeric less than ignores empty cells', filter('amount<800'), [5]);
same('csv filter: numeric less than or equal', filter('amount<=800'), [2, 5]);
same('csv filter: an unquoted space starts another word', filter('amount>1 200'), [1, 3]);
same('csv filter: a quoted number can contain spaces', filter('amount>"1 200,50"'), []);
same('csv filter: a quoted number can be used with >=', filter('amount>="1 200,50"'), [1, 3]);
same('csv filter: a comma decimal needs no quotes', filter('amount>1200,50'), []);
same('csv filter: numeric equality uses toNum', filter('amount=1200.5'), [1, 3]);
same('csv filter: numeric inequality is the complement', filter('amount!=1200.5'), [2, 4, 5]);
same('csv filter: ISO and French dates compare together', filter('"date de vente">2027-01-31'), [2]);
same('csv filter: date greater than or equal', filter('"date de vente">=31/01/2027'), [1, 2, 3]);
same('csv filter: date less than', filter('"date de vente"<2027-02-01'), [1, 3, 5]);
same('csv filter: date less than or equal', filter('"date de vente"<=01/02/2027'), [1, 2, 3, 5]);
same('csv filter: date equality across forms', filter('"date de vente"=31/01/2027'), [1, 3]);
same('csv filter: date inequality is the complement', filter('"date de vente"!=2027-01-31'), [2, 4, 5]);
same('csv filter: alternatives work after a colon', filter('city:paris|lyon'), [1, 2, 3]);
same('csv filter: alternatives work after equals', filter('city=paris|lyon'), [1, 2, 3]);
same('csv filter: alternatives work after not equals', filter('city!=paris|lyon'), [4, 5]);
same('csv filter: numeric alternatives', filter('amount=800|1200.5'), [1, 2, 3]);
same('csv filter: an unfinished comparison changes nothing', filter('amount>'), all);
same('csv filter: an unfinished >= changes nothing', filter('amount>='), all);
same('csv filter: an unfinished < changes nothing', filter('amount<'), all);
same('csv filter: an unfinished quote reaches the end', filter('"cafe au lait'), [1, 3]);
same('csv filter: an unfinished quoted column value reaches the end', filter('city:"paris'), [1, 3]);
same('csv filter: text is not a numeric comparison', filter('amount>abc'), []);
same('csv filter: numbers and dates are different kinds', filter('amount>2027-01-31'), []);
same('csv filter: an invalid date does not match', filter('"date de vente">2027-02-30'), []);
same('csv filter: no header means every row is data', C.filter([['Paris', 'x'], ['Lyon', 'y']], false, ''), [0, 1]);
same('csv filter: letters work without a header', C.filter([['Paris', 'x'], ['Lyon', 'y']], false, 'A:paris'), [0]);
same('csv filter: a header name wins over a letter', C.filter([['A', 'B'], ['header', 'x'], ['letter', 'y']], true, 'A:header'), [1]);
same('csv filter: AA is the twenty-seventh column', C.filter([Array.from({ length: 27 }, (_, i) => i === 26 ? 'yes' : 'no')], false, 'AA:yes'), [0]);
check('csv filter: the help has a French translation', A.window.t('Examples: city:paris, amount>1200, "date de vente":2027').startsWith('Exemples'));

const many = [['H0', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'H7', 'H8', 'H9']];
for (let i = 0; i < 50000; i++) many.push(Array.from({ length: 10 }, (_, c) => `v${i}-${c}`));
const started = Date.now(), found = C.filter(many, true, 'v49999-9'), elapsed = Date.now() - started;
same('csv filter: a large table returns the right row', found, [50000]);
check(`csv filter: 50,000 rows of 10 columns stay under half a second (${elapsed} ms)`, elapsed < 500);
