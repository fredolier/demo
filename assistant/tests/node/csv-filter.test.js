// The CSV filter's query language (web/public/csv.js): words, columns, comparisons and alternatives.
'use strict';
const C = require('./load').app().window.TalixioCsv;
const all = n => Array.from({ length: n }, (_, i) => i + 1);

const basic = [
  ['Name', 'City', 'Note'],
  ['Alice', 'Paris', 'Café au lait'],
  ['Bob', 'Lyon', 'a phrase in quotes'],
  ['céline', 'Marseille', 'CAFE'],
  ['Ann', 'Paris', ''],
  ['Theo', '', '10:30'],
  ['Uma', '', 'https://example.com'],
];
same('csv filter: an empty query shows every body row in order', C.filter(basic, true, '  '), all(6));
same('csv filter: case and accents do not count', C.filter(basic, true, 'cafe'), [1, 3]);
same('csv filter: every word must match in any cell', C.filter(basic, true, 'ALICE paris'), [1]);
same('csv filter: a quoted phrase is one word', C.filter(basic, true, '"a phrase"'), [2]);
same('csv filter: an unclosed quote runs to the end', C.filter(basic, true, '"a phrase'), [2]);
same('csv filter: a leading minus excludes a word', C.filter(basic, true, '-paris'), [2, 3, 5, 6]);
same('csv filter: words can be alternatives', C.filter(basic, true, 'paris|lyon'), [1, 2, 4]);
same('csv filter: minus excludes all the alternatives', C.filter(basic, true, '-paris|lyon'), [3, 5, 6]);
same('csv filter: the header is never returned', C.filter(basic, true, 'name'), []);
same('csv filter: without a header the first row can be returned', C.filter(basic, false, 'name'), [0]);
same('csv filter: a time-like word stays literal', C.filter(basic, true, '10:30'), [5]);
same('csv filter: a URL stays literal', C.filter(basic, true, 'https://example.com'), [6]);

const literal = [['missing:30', 'x'], ['Z:needle', 'y']];
same('csv filter: an unknown header is searched as typed', C.filter(literal, false, 'missing:30'), [0]);
same('csv filter: an unknown column letter is searched as typed', C.filter(literal, false, 'Z:needle'), [1]);

const data = [
  ['Name', 'City', 'Amount', 'When', 'date de vente', 'A'],
  ['Alice', 'Paris', '1 200,50', '2027-01-31', '31/01/2027', 'first'],
  ['Bob', 'Lyon', '900', '01/02/2027', '2027-02-01', 'second'],
  ['Céline', 'Marseille', '', '', '', 'third'],
  ['David', 'Paris 15', '1200.5', '2027-01-30', '30/01/2027', 'fourth'],
  ['Eve', '', 'abc', 'not a date', '', 'fifth'],
  ['Farid', 'paris', '1200,50', '31/02/2027', '15/01/2027', 'sixth'],
  ['Gina', '   ', '500', '30/01/2027', '2027-01-30', 'seventh'],
];
same('csv filter: a column name limits a substring search', C.filter(data, true, 'CITY:PARIS'), [1, 4, 6]);
same('csv filter: = compares the whole cell', C.filter(data, true, 'city=paris'), [1, 6]);
same('csv filter: != is the complement of whole-cell =', C.filter(data, true, 'city!=paris'), [2, 3, 4, 5, 7]);
same('csv filter: a colon alone finds empty cells', C.filter(data, true, 'city:'), [5, 7]);
same('csv filter: a negated colon finds nonempty cells', C.filter(data, true, '-city:'), [1, 2, 3, 4, 6]);
same('csv filter: a quoted header can contain spaces', C.filter(data, true, '"DATE DE VENTE":2027'), [1, 2, 4, 6, 7]);
same('csv filter: accents do not count in a header name', C.filter([['Café'], ['crème']], true, 'cafe:crem'), [1]);
same('csv filter: a column letter works when no header has that name', C.filter(data, true, 'B:paris'), [1, 4, 6]);
same('csv filter: a header name takes precedence over its letter', C.filter(data, true, 'A:first'), [1]);
same('csv filter: alternatives work in a column substring', C.filter(data, true, 'city:paris|lyon'), [1, 2, 4, 6]);
same('csv filter: alternatives work after =', C.filter(data, true, 'city=paris|lyon'), [1, 2, 6]);
same('csv filter: != with alternatives is the complement of =', C.filter(data, true, 'city!=paris|lyon'), [3, 4, 5, 7]);

const wide = [Array(27).fill('')]; wide[0][26] = 'needle';
same('csv filter: AA names the twenty-seventh column', C.filter(wide, false, 'AA:needle'), [0]);

const typed = [
  ['Amount', 'When'],
  ['1 200,50', '2027-01-31'],
  ['1200.5', '31/01/2027'],
  ['900', '01/02/2027'],
  ['', '2027-02-01'],
  ['abc', 'not a date'],
  ['1200,50', '31/02/2027'],
  ['500', '30/01/2027'],
];
same('csv filter: > reads numbers as toNum does', C.filter(typed, true, 'amount>"1 200"'), [1, 2, 6]);
same('csv filter: an unquoted space ends the number and starts another word', C.filter(typed, true, 'amount>1 900'), [3]);
same('csv filter: >= includes the numeric equal value', C.filter(typed, true, 'amount>="1 200,50"'), [1, 2, 6]);
same('csv filter: < ignores empty and nonnumeric cells', C.filter(typed, true, 'amount<1000'), [3, 7]);
same('csv filter: <= compares numbers', C.filter(typed, true, 'amount<=900'), [3, 7]);
same('csv filter: numeric = ignores the written number format', C.filter(typed, true, 'amount=1200,50'), [1, 2, 6]);
same('csv filter: numeric != is exactly the complement of =', C.filter(typed, true, 'amount!=1200,50'), [3, 4, 5, 7]);
same('csv filter: text = still works when the values are not numeric', C.filter(typed, true, 'amount=abc'), [5]);
same('csv filter: an unfinished comparison changes nothing', C.filter(typed, true, 'amount>'), all(7));
same('csv filter: an unclosed quoted number runs to the end', C.filter(typed, true, 'amount>"1 200'), [1, 2, 6]);
same('csv filter: > compares dates across their two forms', C.filter(typed, true, 'when>2027-01-31'), [3, 4]);
same('csv filter: >= compares a French date to ISO cells', C.filter(typed, true, 'when>=31/01/2027'), [1, 2, 3, 4]);
same('csv filter: < compares ISO dates to French cells', C.filter(typed, true, 'when<2027-01-31'), [7]);
same('csv filter: <= compares dates and rejects invalid ones', C.filter(typed, true, 'when<=30/01/2027'), [7]);
same('csv filter: date = accepts an ISO query against a French cell', C.filter(typed, true, 'when=2027-01-31'), [1, 2]);
same('csv filter: date = accepts a French query against an ISO cell', C.filter(typed, true, 'when=31/01/2027'), [1, 2]);
same('csv filter: date != includes empty, text and invalid dates', C.filter(typed, true, 'when!=2027-01-31'), [3, 4, 5, 6, 7]);
same('csv filter: ordering requires the same kind on both sides', C.filter(typed, true, 'when>1200'), []);
same('csv filter: ordering the other way also requires the same kind', C.filter(typed, true, 'amount>2027-01-31'), []);
same('csv filter: a quoted text value can contain spaces', C.filter(typed, true, 'when="not a date"'), [5]);
same('csv filter: alternatives work with ordering', C.filter(typed, true, 'amount>1000|800'), [1, 2, 3, 6]);

const many = Array.from({ length: 50000 }, (_, i) => {
  const row = Array(10).fill('common'); row[0] = 'Name ' + i; row[1] = i % 2 ? 'Paris' : 'Lyon'; row[2] = String(i); return row;
});
const started = Date.now(), found = C.filter(many, false, 'not-present'), elapsed = Date.now() - started;
check('csv filter: 50,000 rows of 10 columns take less than 500 ms', found.length === 0 && elapsed < 500, elapsed + ' ms');

const french = require('./load').app({ lang: 'fr' }).window;
check('csv filter: the examples in the filter title have French', french.t('Filter examples: city:paris|lyon, amount>"1 200,50", -archive') === 'Exemples de filtre : city:paris|lyon, amount>"1 200,50", -archive');
