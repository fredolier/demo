// The CSV filter's query language (web/public/csv.js, TalixioCsv.filter).
'use strict';
const loaded = require('./load').app(), C = loaded.window.TalixioCsv;
const rows = [
  ['Name', 'City', 'Amount', 'Date', 'Date de vente', 'Note'],
  ['Alice', 'Paris', '1 200,50', '2027-01-31', '15/01/2027', 'Open Source'],
  ['Bob', 'Lyon', '800', '31/01/2027', '2026-12-31', 'draft'],
  ['Chloé', 'Marseille', '', '', '2027-01-31', 'open source'],
  ['David', 'Paris', '12 rue', 'not a date', '', '10:30 https://example.com'],
  ['Émile', 'Lyon', '1200,50', '01/02/2027', '31/01/2027', 'CAFÉ'],
];
const filter = (query, table = rows, header = true) => C.filter(table, header, query);
const all = [1, 2, 3, 4, 5];

same('csv filter: an empty query shows every data row, never the header', filter('  '), all);
same('csv filter: without a header the first row is data too', filter('', rows, false), [0, 1, 2, 3, 4, 5]);
same('csv filter: words are ANDed across all cells', filter('alice paris'), [1]);
same('csv filter: separate words may be in separate cells', filter('alice open'), [1]);
same('csv filter: case and accents do not count', filter('emile CAFE'), [5]);
same('csv filter: a quoted phrase is one word', filter('"open source"'), [1, 3]);
same('csv filter: an unclosed quote goes to the end', filter('"open source'), [1, 3]);
same('csv filter: a leading minus leaves rows out', filter('-draft'), [1, 3, 4, 5]);
same('csv filter: words accept alternatives', filter('paris|lyon'), [1, 2, 4, 5]);
same('csv filter: a negated alternative excludes both', filter('-paris|lyon'), [3]);

same('csv filter: a column contains text, ignoring case and accents', filter('CITY:PARIS'), [1, 4]);
same('csv filter: column equality is the whole cell', filter('name=ali'), []);
same('csv filter: column equality ignores case and accents', filter('name=EMILE'), [5]);
same('csv filter: column inequality is the complement of equality', filter('note!=cafe'), [1, 2, 3, 4]);
same('csv filter: a header with spaces is quoted', filter('"date de vente":2027'), [1, 3, 5]);
same('csv filter: a letter addresses a column when no header has that name', filter('B:lyon'), [2, 5]);
same('csv filter: alternatives work in a column', filter('city:paris|lyon'), [1, 2, 4, 5]);
same('csv filter: alternatives work after equality', filter('city=paris|lyon'), [1, 2, 4, 5]);
same('csv filter: inequality negates the whole set of alternatives', filter('city!=paris|lyon'), [3]);
same('csv filter: a colon alone finds an empty cell', filter('amount:'), [3]);
same('csv filter: a negated empty column finds a nonempty cell', filter('-amount:'), [1, 2, 4, 5]);

same('csv filter: numbers use toNum and greater than', filter('amount>800'), [1, 5]);
same('csv filter: numbers use greater than or equal', filter('amount>=800'), [1, 2, 5]);
same('csv filter: numbers use less than', filter('amount<1200,50'), [2]);
same('csv filter: numbers use less than or equal', filter('amount<="800"'), [2]);
same('csv filter: a quoted number may contain spaces', filter('amount>="1 200,50"'), [1, 5]);
same('csv filter: numeric equality compares the values', filter('amount=1200,50'), [1, 5]);
same('csv filter: numeric inequality includes empty and nonnumeric cells', filter('amount!="1 200,50"'), [2, 3, 4]);
same('csv filter: an unquoted space ends the numeric value', filter('amount>1 800'), [2]);
same('csv filter: an operator still being typed changes nothing', filter('amount>'), all);

same('csv filter: ISO and French dates compare together', filter('date=2027-01-31'), [1, 2]);
same('csv filter: a French date equals an ISO cell', filter('date=31/01/2027'), [1, 2]);
same('csv filter: date inequality is exactly the complement', filter('date!=2027-01-31'), [3, 4, 5]);
same('csv filter: dates use greater than', filter('date>2027-01-31'), [5]);
same('csv filter: dates use greater than or equal', filter('date>=31/01/2027'), [1, 2, 5]);
same('csv filter: dates use less than and reject other kinds', filter('date<2027-02-01'), [1, 2]);
same('csv filter: dates use less than or equal', filter('date<=31/01/2027'), [1, 2]);
same('csv filter: invalid calendar dates are not dates', filter('date>2027-02-30'), []);

same('csv filter: an unknown column leaves a time as a literal word', filter('10:30'), [4]);
same('csv filter: an unknown column leaves a URL as a literal word', filter('https://example.com'), [4]);
same('csv filter: a literal word can be negated', filter('-10:30'), [1, 2, 3, 5]);

const wide = Array.from({ length: 27 }, (_, i) => 'c' + i); wide[26] = 'target';
same('csv filter: AA addresses the twenty-seventh column', filter('AA:target', [wide], false), [0]);
const priority = [['B', 'A'], ['letter', 'header']];
same('csv filter: a real header named A wins over the letter A', filter('A:header', priority), [1]);
const quoted = [['City', 'Note'], ['New York', 'a|b'], ['Paris', 'x'], ['Lyon', 'y']];
same('csv filter: quoted alternatives may contain spaces', filter('city:"New York"|paris', quoted), [1, 2]);
same('csv filter: a quoted pipe is not an alternative', filter('"a|b"', quoted), [1]);

const title = 'Examples: "open source" -draft; city:paris|lyon; amount>"1 200,50"';
check('csv filter: the examples have a French translation', (loaded.window.I18N.fr[title] || '').startsWith('Exemples'));

const bigHeader = ['City', 'Amount', 'Date', 'C4', 'C5', 'C6', 'C7', 'C8', 'C9', 'C10'];
const big = [bigHeader];
for (let i = 0; i < 50000; i++) big.push([i % 3 === 0 ? 'Paris' : i % 3 === 1 ? 'Lyon' : 'Marseille', String(i), '2027-01-31', 'a', 'b', 'c', 'd', 'e', 'f', i % 2 ? 'draft' : 'ok']);
const started = process.hrtime.bigint(), shown = filter('city:paris|lyon amount>=1000 -draft', big);
const elapsed = Number(process.hrtime.bigint() - started) / 1e6;
check(`csv filter: 50,000 rows of 10 columns take less than 500 ms (${elapsed.toFixed(1)} ms)`, elapsed < 500 && shown.length > 0);
