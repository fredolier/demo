// The filter query of a CSV table (TalixioCsv.filter in web/public/csv.js).
'use strict';
const C = require('./load').app().window.TalixioCsv;
const F = C.filter;
const parseRows = (text, sep = '\t') => C.parse(text, sep).rows;

const main = parseRows(`name\tcity\tamount\twhen\tnote
Alice\tParis\t1 200,50\t2027-01-31\tok
Bob\tLyon\t1000\t15/03/2027\t
Chloé\tÉvian\t30\t2026-12-01\thello world
D\tTokyo\t\tnot a date\tx
E\t\t-5\t2027-02-01\t`);

// 1. words, phrases, exclusions
same('filter: empty query shows everything', F(main, true, ''), [1, 2, 3, 4, 5]);
same('filter: spaces only show everything', F(main, true, '   '), [1, 2, 3, 4, 5]);
same('filter: a word in any cell, case ignored', F(main, true, 'PARIS'), [1]);
same('filter: accents never count', F(main, true, 'evian'), [3]);
same('filter: accents on the query side too', F(main, true, 'CHLOÉ'), [3]);
same('filter: every word must match', F(main, true, 'alice paris'), [1]);
same('filter: every word must match, none when one misses', F(main, true, 'alice lyon'), []);
same('filter: a phrase in quotes is one word', F(main, true, '"hello world"'), [3]);
same('filter: a phrase does not cross cells', F(main, true, '"Alice Paris"'), []);
same('filter: a word left out with -', F(main, true, '-paris'), [2, 3, 4, 5]);
same('filter: the header row is never returned', F(main, true, 'name'), []);
same('filter: without a header the first row is data', F(parseRows('a\tb\nc\td'), false, 'a'), [0]);

// 2. columns: by header, by letter, empty cells, unknown columns
same('filter: column:text looks in that column only', F(main, true, 'city:paris'), [1]);
same('filter: column header ignores case', F(main, true, 'CITY:paris'), [1]);
same('filter: column=text is the whole cell', F(main, true, 'city=paris'), [1]);
same('filter: column=text does not take a part', F(main, true, 'name=Ali'), []);
same('filter: column!=text is not that cell', F(main, true, 'city!=paris'), [2, 3, 4, 5]);
same('filter: column: alone is an empty cell', F(main, true, 'note:'), [2, 5]);
same('filter: -column: is a cell with something in it', F(main, true, '-note:'), [1, 3, 4]);
same('filter: column= alone is an empty cell', F(main, true, 'note='), [2, 5]);
same('filter: column!= alone is a cell with something in it', F(main, true, 'note!='), [1, 3, 4]);
same('filter: column by letter', F(main, true, 'A:alice'), [1]);
same('filter: column by letter, exact value', F(main, true, 'C=-5'), [5]);
same('filter: a quoted column name with spaces', F(parseRows(`name\tdate de vente\tcity
A\t2027-01-31\tParis
B\t2026-12-01\tLyon
C\t2027-05-05\tParis`), true, '"date de vente":2027'), [1, 3]);
same('filter: a quoted column name with a comparison', F(parseRows(`name\tdate de vente
A\t2027-01-31
B\t2026-12-01
C\t2027-05-05`), true, '"date de vente">2027-01-31'), [3]);
same('filter: a quoted column name with =', F(parseRows(`name\tdate de vente
A\t2027-01-31
B\t2026-12-01`), true, '"date de vente"=31/01/2027'), [1]);
same('filter: a header named like a letter wins over the letter', F(parseRows('A\tB\nx\ty'), true, 'A:y'), []);
same('filter: another header named like a letter', F(parseRows('A\tB\nx\ty'), true, 'B:y'), [1]);
const wide = [
  Array.from({ length: 28 }, (_, i) => 'c' + i),
  Array.from({ length: 28 }, (_, i) => (i === 26 ? 'target' : 'x')),
  Array.from({ length: 28 }, (_, i) => 'x'),
];
same('filter: column AA past Z', F(wide, true, 'AA:target'), [1]);
same('filter: unknown column: 10:30 is looked for as typed', F(parseRows(`when\tlink
10:30\thttps://example.com
11:00\thttps://other.test`), true, '10:30'), [1]);
same('filter: unknown column: a URL is looked for as typed', F(parseRows(`when\tlink
10:30\thttps://example.com
11:00\thttps://other.test`), true, 'https://example.com'), [1]);
same('filter: a quoted 10:30 is a word', F(parseRows('when\tlink\n10:30\thttps://example.com'), true, '"10:30"'), [1]);
same('filter: unknown column with a letter out of range', F(parseRows('a\tb\n1\t2'), true, 'C:1'), []);

// 3. numbers and dates
same('filter: > on numbers', F(main, true, 'amount>1000'), [1]);
same('filter: >= on numbers', F(main, true, 'amount>=1000'), [1, 2]);
same('filter: < on numbers', F(main, true, 'amount<1000'), [3, 5]);
same('filter: <= on numbers', F(main, true, 'amount<=1000'), [2, 3, 5]);
same('filter: numbers as toNum reads them', F(main, true, 'amount>=1200,50'), [1]);
same('filter: a quoted number with a space', F(main, true, 'amount>="1 200,50"'), [1]);
same('filter: a strict comparison leaves out the equal one', F(main, true, 'amount>"1 200,50"'), []);
same('filter: amount>1 200 is amount>1 and the word 200', F(main, true, 'amount>1 200'), [1]);
same('filter: = compares numbers', F(main, true, 'amount=1200,50'), [1]);
same('filter: = compares formatted numbers', F(main, true, 'amount>"1 200,49"'), [1]);
same('filter: != is what = leaves out', F(main, true, 'amount!=1200,50'), [2, 3, 4, 5]);
same('filter: != keeps empty and text cells that = leaves out', F(main, true, 'amount!=1000'), [1, 3, 4, 5]);
same('filter: an empty cell does not match an ordering', F(main, true, 'amount>0'), [1, 2, 3]);
same('filter: a text cell does not match an ordering', F(main, true, 'amount<-0.5'), [5]);
same('filter: negative numbers compare', F(main, true, 'amount<-1'), [5]);
same('filter: > on dates, ISO against ISO', F(main, true, 'when>2027-01-31'), [2, 5]);
same('filter: > on dates, French against ISO', F(main, true, 'when>31/01/2027'), [2, 5]);
same('filter: >= on dates', F(main, true, 'when>=2027-02-01'), [2, 5]);
same('filter: <= on dates', F(main, true, 'when<=2026-12-01'), [3]);
same('filter: = on dates, either form', F(main, true, 'when=31/01/2027'), [1]);
same('filter: = on dates, the other form', F(main, true, 'when=2027-01-31'), [1]);
same('filter: != on dates leaves out only that day', F(main, true, 'when!=2027-01-31'), [2, 3, 4, 5]);
same('filter: a cell that is not a date does not match a date ordering', F(main, true, 'when>2020-01-01'), [1, 2, 3, 5]);
same('filter: a date comparison against a cell of another kind', F(main, true, 'when>2020-01-01 -when:2030'), [1, 2, 3, 5]);
same('filter: a value that is not a number nor a date compares with nothing', F(main, true, 'when>later'), []);

// 4. one of several with |
same('filter: column:text with |', F(main, true, 'city:paris|lyon'), [1, 2]);
same('filter: column=text with |', F(main, true, 'city=paris|lyon'), [1, 2]);
same('filter: column!=text with | is what = leaves out', F(main, true, 'city!=paris|lyon'), [3, 4, 5]);
same('filter: a word with |', F(main, true, 'paris|lyon'), [1, 2]);
same('filter: a word with |, left out with -', F(main, true, '-paris|lyon'), [3, 4, 5]);
same('filter: a pipe inside quotes is literal', F(main, true, '"paris|lyon"'), []);
same('filter: a quoted value after =', F(main, true, 'note="hello world"'), [3]);
same('filter: a quoted value after :', F(main, true, 'note:"hello world"'), [3]);

// 5. a query being typed never fails
same('filter: amount> alone changes nothing', F(main, true, 'amount>'), [1, 2, 3, 4, 5]);
same('filter: an unfinished term is ignored beside another', F(main, true, 'amount> city:paris'), [1]);
same('filter: a quote not closed goes to the end', F(main, true, '"hello world'), [3]);
same('filter: a quote not closed is one word', F(main, true, '"hello'), [3]);
same('filter: a lone - changes nothing', F(main, true, '-'), [1, 2, 3, 4, 5]);
same('filter: a quote pair that is empty changes nothing', F(main, true, '""'), [1, 2, 3, 4, 5]);

// 6. 50,000 rows of 10 columns, under half a second
const big = [['name', 'city', 'amount', 'date', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9']];
for (let i = 0; i < 50000; i++) {
  big.push(['row' + i, i % 2 ? 'Paris' : 'Lyon', String(i), i % 2 ? '2027-01-31' : '31/01/2027', 'a' + i, 'b', 'c', 'd', 'e', 'f']);
}
const queries = [['notfound', 0], ['city:paris -amount>25000', 12500], ['amount>=25000 name:row4', 10000]];
for (const [query, count] of queries) {
  const t0 = process.hrtime.bigint();
  const got = F(big, true, query);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  check('filter: 50,000 rows of 10 columns under half a second (' + query + ')', ms < 500, Math.round(ms) + 'ms');
  check('filter: 50,000 rows returns the right rows (' + query + ')', got.length === count && got.every(i => i >= 1), got.length + ' instead of ' + count);
}
