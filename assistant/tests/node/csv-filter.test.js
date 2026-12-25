// The CSV filter's query language (web/public/csv.js), including its incomplete queries and its cost.
'use strict';
const { app } = require('./load');
const a = app({ lang: 'fr' }), C = a.window.TalixioCsv;
const filter = (rows, query, header = false) => C.filter(rows, header, query);

const basic = [
  ['Alpha', 'Paris'], ['beta', 'Lyon'], ['alphabet', 'Paris'], ['gamma', ''],
  ['Alpha beta', 'New York'], ['Élodie', 'CRÈME'], ['elodie', 'creme'],
];
same('csv filter: an empty query shows every row', filter(basic, ''), [0, 1, 2, 3, 4, 5, 6]);
same('csv filter: a word matches anywhere, without case', filter(basic, 'alpha'), [0, 2, 4]);
same('csv filter: all words must match', filter(basic, 'ALPHA paris'), [0, 2]);
same('csv filter: quotes make one phrase', filter(basic, '"alpha beta"'), [4]);
same('csv filter: a leading minus excludes a word', filter(basic, '-paris'), [1, 3, 4, 5, 6]);
same('csv filter: a leading minus excludes a phrase', filter(basic, '-"new york"'), [0, 1, 2, 3, 5, 6]);
same('csv filter: words accept alternatives', filter(basic, 'paris|lyon'), [0, 1, 2]);
same('csv filter: a quoted phrase can be an alternative', filter(basic, '"new york"|lyon'), [1, 4]);
same('csv filter: accents do not count', filter(basic, 'elodie creme'), [5, 6]);
same('csv filter: an unclosed quote runs to the end', filter(basic, '"alpha beta'), [4]);

const table = [
  ['name', 'city', 'amount', 'date de vente', 'A'],
  ['Alice', 'Paris', '1 200,50', '2027-01-31', 'head'],
  ['Bob', 'Paris Cedex', '1200,5', '31/01/2027', ''],
  ['Chloé', 'Lyon', '2 000', '01/02/2027', 'x'],
  ['David', '', 'abc', '', 'y'],
  ['Eve', ' paris ', '12', '15/02/2027', 'z'],
];
const f = query => filter(table, query, true);
same('csv filter: the header is never returned', filter([['name'], ['name'], ['other']], 'name', true), [1]);
same('csv filter: a column contains text, ignoring case and accents', f('CITY:PAR'), [1, 2, 5]);
same('csv filter: a quoted header with spaces', f('"date de vente":2027'), [1, 2, 3, 5]);
same('csv filter: a column letter', f('D:2027'), [1, 2, 3, 5]);
same('csv filter: a header named A wins over column letter A', f('A:head'), [1]);
same('csv filter: another column letter', f('E:z'), [5]);
const wide = [Array.from({ length: 27 }, (_, c) => 'h' + c), Array.from({ length: 27 }, (_, c) => c === 26 ? 'needle' : '')];
same('csv filter: two letters name column AA', filter(wide, 'AA:needle', true), [1]);
same('csv filter: equals requires the whole cell', f('city=paris'), [1]);
same('csv filter: not equals is the complement of equals', f('city!=paris'), [2, 3, 4, 5]);
same('csv filter: a colon alone finds empty cells', f('city:'), [4]);
same('csv filter: a negated empty colon finds nonempty cells', f('-city:'), [1, 2, 3, 5]);
same('csv filter: column alternatives', f('city:paris|lyon'), [1, 2, 3, 5]);
same('csv filter: equality alternatives', f('city=paris|lyon'), [1, 3]);
same('csv filter: inequality alternatives are the complement', f('city!=paris|lyon'), [2, 4, 5]);
for (const op of ['>', '>=', '<', '<=', '=', '!=']) same(`csv filter: a missing value after ${op} is ignored`, f('amount' + op), [1, 2, 3, 4, 5]);

same('csv filter: a quoted numeric value keeps its space', f('amount>"1 200,50"'), [3]);
same('csv filter: an unquoted decimal comma', f('amount>1200,50'), [3]);
same('csv filter: greater than or equal', f('amount>=1200,5'), [1, 2, 3]);
same('csv filter: less than rejects empty and nonnumeric cells', f('amount<1200,5'), [5]);
same('csv filter: less than or equal', f('amount<=12'), [5]);
same('csv filter: numeric equality uses toNum', f('amount=1200.5'), [1, 2]);
same('csv filter: numeric alternatives', f('amount>1500|100'), [1, 2, 3]);
same('csv filter: spaces still separate query words', filter([['amount', 'note'], ['1500', '200'], ['1500', ''], ['0.5', '200']], 'amount>1 200', true), [1]);

const numbers = [['n'], ['1'], ['1.0'], [''], ['abc'], ['2']];
same('csv filter: numeric equality includes equivalent forms', filter(numbers, 'n=1', true), [1, 2]);
same('csv filter: numeric inequality is exactly its complement', filter(numbers, 'n!=1', true), [3, 4, 5]);
same('csv filter: numeric comparison rejects other kinds', filter(numbers, 'n>0', true), [1, 2, 5]);

same('csv filter: dates compare across their two forms', f('"date de vente">2027-01-31'), [3, 5]);
same('csv filter: date equality crosses forms', f('"date de vente"=31/01/2027'), [1, 2]);
same('csv filter: date inequality is exactly its complement', f('"date de vente"!=31/01/2027'), [3, 4, 5]);
same('csv filter: date less than', f('"date de vente"<2027-02-01'), [1, 2]);
same('csv filter: date greater than or equal', f('"date de vente">=01/02/2027'), [3, 5]);
same('csv filter: an invalid date is not a date', filter([['d'], ['2027-02-29'], ['28/02/2027'], ['2027-01-01']], 'd>2027-01-01', true), [2]);

const literal = [['10:30', 'https://example.com'], ['10', '30'], ['https', 'example.com'], ['xx10:30yy', '']];
same('csv filter: an unknown column leaves a time as text', filter(literal, '10:30'), [0, 3]);
same('csv filter: an unknown column leaves a URL as text', filter(literal, 'https://example.com'), [0]);
same('csv filter: an unknown column can be negated', filter(literal, '-10:30'), [1, 2]);
same('csv filter: an unknown column searches its whole word', f('missing:paris'), []);
same('csv filter: an empty header does not name a column', filter([['', 'city'], [':paris', 'x'], ['', 'paris']], ':paris', true), [1]);
same('csv filter: missing cells are empty', filter([['a', 'b'], ['x'], ['', 'y']], 'B:'), [1]);
same('csv filter: missing cells are excluded by negated empty', filter([['a', 'b'], ['x'], ['', 'y']], '-B:'), [0, 2]);

check('csv filter: the examples in the title have French text', a.window.t('Filter rows — examples: city:paris, amount>1200, -"draft"').startsWith('Filtrer les lignes — exemples'));

const many = Array.from({ length: 50000 }, (_, r) => Array.from({ length: 10 }, (_, c) => `cell ${(r * 10 + c) % 100000}`));
const started = process.hrtime.bigint(), found = filter(many, 'not-present');
const elapsed = Number(process.hrtime.bigint() - started) / 1e6;
same('csv filter: the performance query finds nothing', found, []);
check('csv filter: 50,000 rows of 10 columns take under 500 ms', elapsed < 500, `${elapsed.toFixed(1)} ms`);
