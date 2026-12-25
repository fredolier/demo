// The CSV filter query language (web/public/csv.js, TalixioCsv.filter).
'use strict';
const fs = require('fs'), path = require('path');
const { app, ROOT } = require('./load');
const a = app({ lang: 'fr' }), C = a.window.TalixioCsv;
const rows = [
  ['Name', 'City', 'Amount', 'Date de vente', 'Note'],
  ['Alice', 'Paris', '1 200,50', '31/01/2027', 'a phrase here'],
  ['Bob', 'Lyon', '800', '2027-02-01', 'draft'],
  ['Chloé', 'Marseille', '', '2027-01-31', ''],
  ['Émile', 'Paris', 'abc', 'not a date', 'CAFÉ au lait'],
];
const filter = query => C.filter(rows, true, query);

same('csv filter: an empty query shows every data row, never the header', filter(''), [1, 2, 3, 4]);
same('csv filter: without a header the first row can be shown', C.filter(rows, false, ''), [0, 1, 2, 3, 4]);
same('csv filter: the header is not searchable', filter('Name'), []);
same('csv filter: accents do not count in a word', filter('chloe'), [3]);
same('csv filter: case and accents do not count in several words', filter('emile cafe'), [4]);
same('csv filter: all words must match', filter('paris alice'), [1]);
same('csv filter: a quoted phrase is one word', filter('"a phrase"'), [1]);
same('csv filter: an unclosed quote runs to the end', filter('"a phrase'), [1]);
same('csv filter: an unclosed quote also runs to the end in a column value', filter('note:"CAFÉ au'), [4]);
same('csv filter: a minus excludes a word', filter('-draft'), [1, 3, 4]);
same('csv filter: word alternatives', filter('paris|lyon'), [1, 2, 4]);
same('csv filter: a minus excludes every alternative', filter('-paris|lyon'), [3]);

same('csv filter: a column substring anywhere in the cell', filter('city:ari'), [1, 4]);
same('csv filter: whole-cell equality ignores case', filter('city=PARIS'), [1, 4]);
same('csv filter: whole-cell equality is not a substring', filter('city=par'), []);
same('csv filter: inequality', filter('city!=paris'), [2, 3]);
same('csv filter: column alternatives', filter('city:paris|lyon'), [1, 2, 4]);
same('csv filter: equality alternatives', filter('city=paris|lyon'), [1, 2, 4]);
same('csv filter: inequality alternatives are the complement of equality', filter('city!=paris|lyon'), [3]);
same('csv filter: an empty column', filter('note:'), [3]);
same('csv filter: a nonempty column', filter('-note:'), [1, 2, 4]);
same('csv filter: a quoted header with spaces', filter('"date de vente":2027'), [1, 2, 3]);
same('csv filter: a column letter', filter('B:lyon'), [2]);
const letterRows = [['B', 'A'], ['header', 'first'], ['x', 'header']];
same('csv filter: a header name wins over a column letter', C.filter(letterRows, true, 'A:header'), [2]);
const wide = [Array.from({ length: 27 }, (_, c) => c === 26 ? 'needle' : '')];
same('csv filter: AA names the twenty-seventh column', C.filter(wide, false, 'AA:needle'), [0]);

same('csv filter: numeric greater than', filter('amount>800'), [1]);
same('csv filter: numeric greater than or equal', filter('amount>=800'), [1, 2]);
same('csv filter: numeric less than skips empty and nonnumeric cells', filter('amount<1000'), [2]);
same('csv filter: numeric less than or equal', filter('amount<=800'), [2]);
same('csv filter: numeric equality uses toNum', filter('amount="1 200,50"'), [1]);
same('csv filter: a quoted number with a space can be compared', filter('amount>"1 199,50"'), [1]);
same('csv filter: a number with a space must be quoted', filter('amount>1 200'), [1]);
same('csv filter: numeric inequality includes empty and nonnumeric cells', filter('amount!=800'), [1, 3, 4]);
same('csv filter: an unfinished comparison changes nothing', filter('amount>'), [1, 2, 3, 4]);
same('csv filter: an unfinished comparison changes nothing without a header either', C.filter(rows, false, 'amount>'), [0, 1, 2, 3, 4]);

same('csv filter: dates compare across ISO and French forms', filter('D=2027-01-31'), [1, 3]);
same('csv filter: French date equality', filter('D=31/01/2027'), [1, 3]);
same('csv filter: date greater than', filter('D>2027-01-31'), [2]);
same('csv filter: date greater than or equal', filter('D>=31/01/2027'), [1, 2, 3]);
same('csv filter: date less than or equal', filter('D<=2027-01-31'), [1, 3]);
same('csv filter: date inequality is the complement of equality', filter('D!=2027-01-31'), [2, 4]);
same('csv filter: date alternatives', filter('D=2027-01-31|2027-02-01'), [1, 2, 3]);

const literals = [['10:30', 'https://example.com', 'missing:foo'], ['10', '30', 'foo']];
same('csv filter: an unknown column leaves a time as literal text', C.filter(literals, false, '10:30'), [0]);
same('csv filter: an unknown column leaves a URL as literal text', C.filter(literals, false, 'https://example.com'), [0]);
same('csv filter: any other unknown column is literal text', C.filter(literals, false, 'missing:foo'), [0]);

const title = 'Filter rows — examples: "a phrase", city:paris, amount>1200';
const source = fs.readFileSync(path.join(ROOT, 'public/csv.js'), 'utf8');
check('csv filter: the grid uses the query filter and explains it', source.includes('view = filterRows(rows, header, filterText)') && /<input class="csv-filter[^>]*title=/.test(source));
check('csv filter: the filter examples have French text', a.window.t(title) === 'Filtrer les lignes — exemples : "a phrase", city:paris, amount>1200');

const many = Array.from({ length: 50000 }, (_, r) => Array.from({ length: 10 }, (_, c) => `row ${r} column ${c} value ${(r * c) % 1000}`));
const start = performance.now(), found = C.filter(many, false, 'not-present'), elapsed = performance.now() - start;
check('csv filter: 50,000 rows of 10 columns take under half a second', found.length === 0 && elapsed < 500, `${elapsed.toFixed(1)} ms`);
