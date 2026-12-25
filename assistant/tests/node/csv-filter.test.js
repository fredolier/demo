// The CSV filter's query language (web/public/csv.js, TalixioCsv.filter).
'use strict';
const { app } = require('./load');
const C = app().window.TalixioCsv;
check('csv filter: the examples in the title have a French text', app({ lang: 'fr' }).window.I18N.fr['Filter examples: "a phrase" -word; amount>1200; city:paris|lyon']?.startsWith('Exemples de filtre'));
const rows = [
  ['Name', 'City', 'Amount', 'Date de vente', 'Note', 'A'],
  ['Alice', 'Paris', '1 200,50', '2027-01-31', 'a phrase here', 'head A'],
  ['Bob', 'Lyon', '1200', '31/01/2027', 'other', 'x'],
  ['Chloé', 'Marseille', '', '', 'Paris', 'y'],
  ['David', 'paris', 'abc', '2027-02-01', '10:30 https://example.com missing:value foo>bar paris|lyon', 'z'],
  ['Émile', 'Lyon', '2 000', '15/02/2027', '', 'a'],
];
const filter = q => C.filter(rows, true, q);
const all = [1, 2, 3, 4, 5];

same('csv filter: an empty query shows the body, in order, without the header', filter('  '), all);
same('csv filter: without a header the first row is part of the body', C.filter([['a'], ['b']], false, ''), [0, 1]);
same('csv filter: the header is never a result', C.filter([['header'], ['header']], true, 'header'), [1]);
same('csv filter: case does not count', filter('ALICE'), [1]);
same('csv filter: an unaccented query ignores an accented cell', filter('CHLOE'), [3]);
same('csv filter: an accented query ignores an accented cell', filter('émile'), [5]);
same('csv filter: an accented cell ignores accents', filter('emile'), [5]);
same('csv filter: every space-separated word must match', filter('alice paris'), [1]);
same('csv filter: words may match different cells', filter('bob lyon'), [2]);
same('csv filter: a quoted phrase is one word', filter('"a phrase"'), [1]);
same('csv filter: an unclosed quote goes to the end', filter('"a phrase'), [1]);
same('csv filter: an unclosed quoted column value goes to the end', filter('note:"a phrase'), [1]);
same('csv filter: a leading minus leaves rows out', filter('-paris'), [2, 5]);
same('csv filter: alternatives work for words', filter('alice|bob'), [1, 2]);
same('csv filter: a quoted alternative separator is literal', filter('"paris|lyon"'), [4]);

same('csv filter: a column substring', filter('city:paris'), [1, 4]);
same('csv filter: column alternatives', filter('city:paris|lyon'), [1, 2, 4, 5]);
same('csv filter: exact equality is the whole cell', filter('city=paris'), [1, 4]);
same('csv filter: exact equality does not accept a substring', filter('city=par'), []);
same('csv filter: textual inequality', filter('city!=paris'), [2, 3, 5]);
same('csv filter: exact alternatives', filter('city=paris|lyon'), [1, 2, 4, 5]);
same('csv filter: inequality is the complement of equality with alternatives', filter('city!=paris|lyon'), [3]);
same('csv filter: an empty column value means an empty cell', filter('amount:'), [3]);
same('csv filter: a negated empty column value means a nonempty cell', filter('-amount:'), [1, 2, 4, 5]);
same('csv filter: missing cells are empty', C.filter([['a', 'b'], ['x'], ['', 'y']], false, 'B:'), [1]);
same('csv filter: a quoted header with spaces', filter('"date de vente"=31/01/2027'), [1, 2]);
same('csv filter: header names ignore case and accents', filter('"DATE DE VENTE":2027'), [1, 2, 4, 5]);
same('csv filter: a letter names a column when no header has that name', filter('B:lyon'), [2, 5]);
same('csv filter: a header named A wins over the letter A', filter('A:head'), [1]);
same('csv filter: letters work without a header', C.filter([['Alice', 'Paris'], ['Bob', 'Lyon']], false, 'A:alice'), [0]);
const wide = [Array(27).fill(''), Array(27).fill('')]; wide[1][26] = 'needle';
same('csv filter: two-letter column names', C.filter(wide, false, 'AA:needle'), [1]);

same('csv filter: an unknown column is searched as typed', filter('missing:value'), [4]);
same('csv filter: a time is not treated as a column', filter('10:30'), [4]);
same('csv filter: a URL is not treated as a column', filter('https://example.com'), [4]);
same('csv filter: an unknown comparison is searched as typed', filter('foo>bar'), [4]);
same('csv filter: an unknown column can be negated', filter('-missing:value'), [1, 2, 3, 5]);
same('csv filter: an unfinished comparison changes nothing', filter('amount>'), all);
check('csv filter: every unfinished comparison changes nothing', ['amount>=', 'amount<', 'amount<='].every(q => JSON.stringify(filter(q)) === JSON.stringify(all)));

const numbers = [
  ['n', 'd'],
  ['1 200,50', '2027-01-31'],
  ['1200', '31/01/2027'],
  ['999', ''],
  ['abc', '2027-02-30'],
  ['', '15/02/2027'],
];
const numeric = q => C.filter(numbers, true, q);
same('csv filter: numbers use toNum and >', numeric('n>1200'), [1]);
same('csv filter: numbers and >=', numeric('n>=1200'), [1, 2]);
same('csv filter: empty and nonnumeric cells do not match <', numeric('n<1200'), [3]);
same('csv filter: numbers and <=', numeric('n<=1200'), [2, 3]);
same('csv filter: a quoted number may contain spaces', numeric('n="1 200,50"'), [1]);
same('csv filter: a quoted spaced number in a comparison', numeric('n<="1 200,50"'), [1, 2, 3]);
same('csv filter: numeric equality', numeric('n=1200,00'), [2]);
same('csv filter: numeric inequality is exactly the complement', numeric('n!=1200'), [1, 3, 4, 5]);
same('csv filter: numeric alternatives', numeric('n=999|1200'), [2, 3]);
same('csv filter: numeric inequality with alternatives', numeric('n!=999|1200'), [1, 4, 5]);
same('csv filter: an unquoted spaced number is two query words', numeric('n>1 200'), [1, 2]);
same('csv filter: a nonnumeric comparison value matches nothing', numeric('n>abc'), []);

same('csv filter: ISO and French dates compare together with >', numeric('d>2027-01-31'), [5]);
same('csv filter: dates and >=', numeric('d>=31/01/2027'), [1, 2, 5]);
same('csv filter: dates and <', numeric('d<2027-02-15'), [1, 2]);
same('csv filter: dates and <=', numeric('d<=15/02/2027'), [1, 2, 5]);
same('csv filter: equal dates in either form', numeric('d=2027-01-31'), [1, 2]);
same('csv filter: date inequality is exactly the complement', numeric('d!=31/01/2027'), [3, 4, 5]);
same('csv filter: an invalid date is not a comparison value', numeric('d>2027-02-30'), []);

// A full ten-column scan is the slow case: no early cell can satisfy this word.
const many = [['Name', 'City', 'Amount', 'Date', 'C5', 'C6', 'C7', 'C8', 'C9', 'C10']];
for (let i = 0; i < 50000; i++) many.push([`Name ${i}`, i % 2 ? 'Paris' : 'Lyon', String(i), '2027-01-31', 'é', '5', '6', '7', '8', '9']);
const started = Date.now(), found = C.filter(many, true, 'not-present'), elapsed = Date.now() - started;
same('csv filter: a full scan of 50,000 rows returns the right rows', found, []);
check(`csv filter: 50,000 rows of 10 columns take under 500 ms (${elapsed} ms)`, elapsed < 500);
