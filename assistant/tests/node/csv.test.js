// What a CSV file holds (web/public/csv.js): read, written, filtered, its numbers.
'use strict';
const A = require('./load').app(), C = A.window.TalixioCsv;
same('csv: quotes, separators and line breaks inside quotes', C.parse('a;"b;c"\n"d ""e""\nf";g', ';').rows, [['a', 'b;c'], ['d "e"\nf', 'g']]);
check('csv: the separator is found', C.detect('a;b\n1,5;2') === ';' && C.detect('a\tb\n1\t2') === '\t');
check('csv: written back with quotes where needed', C.stringify([['a', 'b;c'], ['1', '']], { sep: ';' }) === 'a;"b;c"\n1;\n');
same('csv: numbers as they are written in French and in English', ['1 234,5', '1,234.5', '12 %', '-3'].map(C.toNum), [1234.5, 1234.5, 12, -3]);
check('csv: what is a number', C.isNum('1 200') && C.isNum('45 €') && !C.isNum('12 rue') && !C.isNum(''));

// The filter returns indexes in the source rows, not positions in a filtered copy.
const basic = [
  ['Name', 'City', 'Note'],
  ['Alpha', 'Paris', 'Café au lait'],
  ['Beta', 'Lyon', 'thé'],
  ['Alphabet', 'paris', 'CAFE'],
  ['Gamma', '', ''],
];
const found = (rows, header, query) => C.filter(rows, header, query);
same('csv filter: empty query shows all data rows, never the header', found(basic, true, '  '), [1, 2, 3, 4]);
same('csv filter: a word is a case- and accent-insensitive substring', found(basic, true, 'ALPHA café'), [1, 3]);
same('csv filter: all words must match', found(basic, true, 'beta thé'), [2]);
same('csv filter: a quoted phrase is one word', found(basic, true, '"CAFE AU LAIT"'), [1]);
same('csv filter: a minus excludes a word', found(basic, true, '-paris'), [2, 4]);
same('csv filter: words and alternatives combine', found(basic, true, 'paris|lyon -beta'), [1, 3]);
same('csv filter: the header is not searched', found(basic, true, 'city'), []);
same('csv filter: a column substring', found(basic, true, 'city:paris'), [1, 3]);
same('csv filter: column equality is the whole cell', found(basic, true, 'city=par'), []);
same('csv filter: column equality ignores case', found(basic, true, 'city=PARIS'), [1, 3]);
same('csv filter: column equality ignores accents', found(basic, true, 'city=parís'), [1, 3]);
same('csv filter: column inequality is the exact complement', found(basic, true, 'city!=paris'), [2, 4]);
same('csv filter: an empty column and a nonempty column', found(basic, true, 'city:'), [4]);
same('csv filter: a negated empty column', found(basic, true, '-city:'), [1, 2, 3]);
same('csv filter: alternatives in a column', found(basic, true, 'city:paris|lyon'), [1, 2, 3]);
same('csv filter: alternatives after equality', found(basic, true, 'city=paris|lyon'), [1, 2, 3]);
same('csv filter: alternatives after inequality', found(basic, true, 'city!=paris|lyon'), [4]);
same('csv filter: a column letter works without a header', found([['Paris', '1'], ['Lyon', '2']], false, 'A:paris'), [0]);
same('csv filter: without a header the first row is data too', found([['Paris'], ['Lyon']], false, ''), [0, 1]);
same('csv filter: a header name wins over a column letter', found([['B', 'A'], ['header B', 'letter A'], ['x', 'y']], true, 'B:header'), [1]);
same('csv filter: header names ignore case and accents', found([['Été'], ['oui'], ['non']], true, 'ETE:oui'), [1]);
const wide = [Array.from({ length: 27 }, (_, c) => c === 26 ? 'target' : c === 0 ? 'AB:target' : '')];
same('csv filter: AA names the twenty-seventh column', found(wide, false, 'AA:target'), [0]);
same('csv filter: a letter beyond the table is literal text', found(wide, false, 'AB:target'), [0]);

const dated = [
  ['date de vente', 'amount'],
  ['2027-01-31', '1 200,50'],
  ['31/01/2027', '800'],
  ['2027-02-01', '1 200'],
  ['', ''],
  ['abc', 'abc'],
];
same('csv filter: a quoted header with spaces', found(dated, true, '"date de vente":2027'), [1, 2, 3]);
same('csv filter: numbers use toNum and ordering', found(dated, true, 'amount>800'), [1, 3]);
same('csv filter: greater than or equal', found(dated, true, 'amount>=800'), [1, 2, 3]);
same('csv filter: less than rejects empty and nonnumeric cells', found(dated, true, 'amount<1200'), [2]);
same('csv filter: less than or equal', found(dated, true, 'amount<=800'), [2]);
same('csv filter: numeric equality uses toNum on both sides', found(dated, true, 'amount=1200'), [3]);
same('csv filter: numeric inequality includes empty and wrong-kind cells', found(dated, true, 'amount!=1200'), [1, 2, 4, 5]);
same('csv filter: a quoted number can contain spaces', found(dated, true, 'amount>="1 200,50"'), [1]);
same('csv filter: a decimal comma needs no quotes', found(dated, true, 'amount>=1200,50'), [1]);
same('csv filter: an unquoted spaced number is two words', found(dated, true, 'amount>1 200'), [1, 3]);
same('csv filter: an ordering value of the wrong kind matches nothing', found(dated, true, 'amount>abc'), []);
same('csv filter: ISO and French dates compare across forms', found(dated, true, '"date de vente"=2027-01-31'), [1, 2]);
same('csv filter: date inequality is the complement of equality', found(dated, true, '"date de vente"!=2027-01-31'), [3, 4, 5]);
same('csv filter: dates order across forms', found(dated, true, '"date de vente">31/01/2027'), [3]);
same('csv filter: dates greater than or equal', found(dated, true, '"date de vente">=2027-01-31'), [1, 2, 3]);
same('csv filter: dates less than', found(dated, true, '"date de vente"<2027-02-01'), [1, 2]);
same('csv filter: dates less than or equal', found(dated, true, '"date de vente"<=31/01/2027'), [1, 2]);
check('csv filter: impossible days and other date spellings are not dates', found(dated, true, '"date de vente">2027-02-30').length === 0 && found(dated, true, '"date de vente">1/01/2027').length === 0);

const literal = [
  ['when', 'url', 'other'],
  ['10:30', 'https://example.com', ''],
  ['later', 'https://example.com/a', 'missing:value'],
];
same('csv filter: a time is not a column query', found(literal, true, '10:30'), [1]);
same('csv filter: a URL is not a column query', found(literal, true, 'https://example.com'), [1, 2]);
same('csv filter: an unknown column is searched as typed', found(literal, true, 'missing:value'), [2]);
same('csv filter: an incomplete operator is ignored', found(dated, true, 'amount>'), [1, 2, 3, 4, 5]);
same('csv filter: other terms still apply beside an incomplete operator', found(dated, true, 'amount> amount<=800'), [2]);
same('csv filter: an unclosed quote runs to the end', found(basic, true, '"café au'), [1]);
same('csv filter: an unclosed quoted number runs to the end', found(dated, true, 'amount>"1 200'), [1]);
same('csv filter: a minus alone is an incomplete query', found(basic, true, '-'), [1, 2, 3, 4]);

const help = 'Filter rows — examples: city:paris|lyon, amount>1200,50, "date de vente":2027';
check('csv filter: the grid help has its French text', A.window.I18N.fr[help] === 'Filtrer les lignes — exemples : city:paris|lyon, amount>1200,50, "date de vente":2027');

// Kept as a real measurement: half a million cells must not make typing in the grid wait.
const many = Array.from({ length: 50000 }, (_, r) => Array.from({ length: 10 }, (_, c) => `row ${r} cell ${c} café`));
const started = performance.now(), manyFound = found(many, false, 'row 49999'), elapsed = performance.now() - started;
same('csv filter: finds the last of 50,000 rows', manyFound, [49999]);
check(`csv filter: 50,000 rows of 10 columns in under 500 ms (${elapsed.toFixed(1)} ms)`, elapsed < 500);
