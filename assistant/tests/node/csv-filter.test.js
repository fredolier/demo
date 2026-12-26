// The filter box's query language (web/public/csv.js, TalixioCsv.filter).
'use strict';
const C = require('./load').app().window.TalixioCsv;
const F = C.filter;

const rows = [
  ['name', 'city', 'amount', 'date', 'note'],
  ['Alice', 'Paris', '1 200,50', '2027-01-31', 'the quick brown fox'],
  ['Bob', 'Lyon', '900', '31/01/2027', '10:30 meeting'],
  ['Chloé', 'Zürich', '1200', '2027-02-01', 'see https://example.com'],
  ['David', '', '2 000 €', '01/02/2027', 'new york'],
  ['Eve', 'Paris 1er', '-5', '2026-12-31', ''],
  ['Faouzi', 'lyon', 'abc', '', 'red'],
];
const OF = (q, h = true) => F(rows, h, q);

same('filter: an empty query shows every data row, header never among them', OF(''), [1, 2, 3, 4, 5, 6]);
same('filter: spaces only, and no header row when header is false', OF('   '), [1, 2, 3, 4, 5, 6]);
same('filter: no data row', F([['a']], true, 'a'), []);

// 1. words, phrases, exclusion
same('filter: a word in any cell, case and accents ignored', OF('CHLOE'), [3]);
same('filter: accents ignored on either side', OF('zurich'), [3]);
same('filter: every word must match', OF('paris par'), [1, 5]);
same('filter: a phrase in quotes is one word', OF('"quick brown"'), [1]);
check('filter: a phrase is not two loose words', OF('"brown quick"').length === 0);
same('filter: -word leaves out the rows that have it', OF('-paris'), [2, 3, 4, 6]);
same('filter: -word after another word', OF('paris -1er'), [1]);
same('filter: a quoted phrase may be excluded', OF('-"quick brown"'), [2, 3, 4, 5, 6]);

// 2. columns
same('filter: column:text looks in that column only', OF('city:par'), [1, 5]);
same('filter: a word in another column does not match column:text', OF('note:paris'), []);
same('filter: a colon word in that column does not match', OF('city:10:30'), []);
same('filter: column is named by its header, case ignored', OF('CITY=paris'), [1]);
same('filter: column=text is the whole cell', OF('city=paris'), [1]);
same('filter: column=text does not match a longer cell', OF('city=paris -1er'), [1]);
same('filter: column!=text is what = leaves out', OF('city!=paris'), [2, 3, 4, 5, 6]);
same('filter: column: alone is an empty cell', OF('city:'), [4]);
same('filter: -column: is a cell with something in it', OF('-city:'), [1, 2, 3, 5, 6]);
same('filter: column named in quotes when it has spaces', OF('"date de vente":2027'), []);
same('filter: column by its letter', OF('A:ali'), [1]);
same('filter: letter is case-insensitive', OF('b=lyon'), [2, 6]);
same('filter: a header name wins over its letter', F([['B', 'A'], ['one', 'two'], ['x', 'y']], true, 'A=y'), [2]);
const wide = [Array.from({ length: 27 }, (_, c) => 'h' + c), Array.from({ length: 27 }, (_, c) => c === 26 ? 'last' : 'x')];
same('filter: AA is the 27th column', F(wide, true, 'AA:last'), [1]);
const spaced = [['date de vente', 'ville'], ['31/01/2027', 'Paris'], ['2027-02-01', 'Lyon']];
same('filter: quoted header with spaces', F(spaced, true, '"date de vente":2027-02'), [2]);
same('filter: quoted header with spaces, whole cell', F(spaced, true, '"date de vente"=31/01/2027'), [1]);
same('filter: a column that does not exist is a word as typed', F([['x'], ['10:30'], ['https://example.com'], ['a 10:30 b']], false, '10:30'), [1, 3]);
same('filter: a URL is looked for as typed', F([['x'], ['10:30'], ['https://example.com']], false, 'https://example.com'), [2]);

// 3. numbers and dates
same('filter: number >', OF('amount>1200'), [1, 4]);
same('filter: number >=', OF('amount>=1200'), [1, 3, 4]);
same('filter: number <', OF('amount<1200'), [2, 5]);
same('filter: number <=', OF('amount<=1200'), [2, 3, 5]);
same('filter: number with a quoted space and comma', OF('amount>"1 200,50"'), [4]);
same('filter: number with a comma', OF('amount>1200,50'), [4]);
same('filter: amount>1 200 is amount>1 and the word 200', OF('amount>1 200'), [1, 3]);
same('filter: empty or other kind does not match >', OF('amount>-9999'), [1, 2, 3, 4, 5]);
same('filter: date > works across both forms', OF('date>31/01/2027'), [3, 4]);
same('filter: date >= on the same day, both forms', OF('date>=2027-01-31'), [1, 2, 3, 4]);
same('filter: date <', OF('date<01/02/2027'), [1, 2, 5]);
same('filter: date <= on the same day, both forms', OF('date<=2027-01-31'), [1, 2, 5]);
same('filter: date = works across both forms', OF('date=2027-01-31'), [1, 2]);
same('filter: date = with the French form too', OF('date=31/01/2027'), [1, 2]);
same('filter: date != is what = leaves out', OF('date!=2027-01-31'), [3, 4, 5, 6]);
same('filter: number = reads both sides as numbers', OF('amount=1200'), [3]);
same('filter: number = with a quoted space', OF('amount="1 200,50"'), [1]);
same('filter: number != is what = leaves out', OF('amount!=1200'), [1, 2, 4, 5, 6]);
same('filter: text = is the whole cell, folded', OF('city=ZURICH'), [3]);

// 4. alternatives
same('filter: column:text with alternatives', OF('city=paris|lyon'), [1, 2, 6]);
same('filter: column:text alternatives include a longer cell', OF('city:paris|lyon'), [1, 2, 5, 6]);
same('filter: column!=text with alternatives is what = leaves out', OF('city!=paris|lyon'), [3, 4, 5]);
same('filter: word alternatives', OF('paris|zurich'), [1, 3, 5]);
same('filter: -column:text with alternatives', OF('-city:paris|lyon'), [3, 4]);

// 5. queries being typed never fail
same('filter: an incomplete comparison changes nothing', OF('amount>'), [1, 2, 3, 4, 5, 6]);
same('filter: >= < <= incomplete change nothing too', OF('amount>= amount< amount<='), [1, 2, 3, 4, 5, 6]);
same('filter: a quotation not closed goes to the end', OF('"quick brown'), [1]);
same('filter: an unclosed quote in a value goes to the end', OF('city:"new y'), []);
const phraseRows = [['note'], ['the quick brown fox'], ['quick'], ['brown']];
same('filter: unclosed phrase keeps matching to the end', F(phraseRows, true, '"quick brown'), [1]);
const newYork = [['city'], ['New York'], ['Paris']];
same('filter: unclosed quoted value', F(newYork, true, 'city:"new y'), [1]);
same('filter: a trailing dash changes nothing', F(newYork, true, '-'), [1, 2]);

// 6. a big table stays fast
const big = [['name', 'city', 'amount', 'date', 'note', 'tag', 'score', 'v', 'flag', 'end']];
for (let i = 0; i < 50000; i++) big.push([
  'name' + i, 'City' + (i % 100), String(i * 10), i % 2 ? '2027-01-31' : '31/01/2027',
  'note ' + (i % 7), 'x' + (i % 13), String(100000 - i), 'v' + (i % 50), i % 3 ? 'yes' : 'no', 'end' + i,
]);
const t0 = Date.now();
const got = F(big, true, 'city=City5 amount>250000');
const ms = Date.now() - t0;
check('filter: 50,000 rows of 10 columns under half a second', ms < 500, ms + ' ms');
const t1 = Date.now();
const none = F(big, true, 'notfound');
const msWord = Date.now() - t1;
check('filter: a word over 50,000 rows of 10 columns under half a second', msWord < 500, msWord + ' ms');
same('filter: the big table returns the right rows', got.slice(0, 3), [25006, 25106, 25206]);
check('filter: the big table count', got.length === 250, String(got.length));
same('filter: the big table word finds nothing', none, []);
