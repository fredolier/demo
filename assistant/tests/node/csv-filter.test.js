// The filter query of the CSV table (web/public/csv.js, TalixioCsv.filter).
'use strict';
const W = require('./load').app().window;
const C = W.TalixioCsv;
check('csv filter: the filter box title has its French', W.I18N.fr['For example: city:paris, amount>1000, -draft'] === 'Par exemple : city:paris, amount>1000, -draft');
const rows = [
  ['name', 'city', 'amount', 'date de vente', 'note'],
  ['Alice', 'Paris', '1 200,50', '31/01/2027', ''],
  ['Bob', 'Lyon', '900', '2027-02-15', 'draft'],
  ['Chloé', 'Genève', '1 200,50', '2027-01-31', 'https://example.com'],
  ['Émile', 'Paris', '', '31/12/2026', 'hello world'],
  ['Fatou', 'Nice', '50', '2027-03-01', 'call at 10:30'],
];
const ok = (what, query, wanted, rs = rows, header = true) => same('csv filter: ' + what, C.filter(rs, header, query), wanted);

// 1. words, phrases, negation, empty query
ok('an empty query shows everything', '', [1, 2, 3, 4, 5]);
ok('a blank query shows everything', '   ', [1, 2, 3, 4, 5]);
ok('a missing query shows everything', undefined, [1, 2, 3, 4, 5]);
ok('a word in any cell', 'paris', [1, 4]);
ok('case and accents never count', 'PARIS emile geneve chloe', []);
ok('an accentless word finds the accented cell', 'emile', [4]);
ok('an accented query finds the plain cell', 'chloé', [3]);
ok('every word must match', 'alice bob', []);
ok('words combine in any cell', 'alice paris', [1]);
ok('a phrase in quotes is one word', '"hello world"', [4]);
ok('a phrase is not matched backwards', '"world hello"', []);
ok('words apart match in the row', 'hello world', [4]);
ok('-word leaves out the rows that have it', '-paris', [2, 3, 5]);
ok('-word combines with words', 'paris -emile', [1]);

// 2. columns, =, !=, empty cells, letter names
ok('column:text looks in that column only', 'city:paris', [1, 4]);
ok('column:text is anywhere in the cell', 'city:par', [1, 4]);
ok('column=text is the whole cell', 'city=paris', [1, 4]);
ok('column=text is not a part of the cell', 'city=par', []);
ok('column!=text leaves out that cell', 'city!=paris', [2, 3, 5]);
ok('column: alone is an empty cell', 'note:', [1]);
ok('-column: is a cell with something in it', '-note:', [2, 3, 4, 5]);
ok('a header with spaces is quoted', '"date de vente":2027', [1, 2, 3, 5]);
ok('a column by its letter', 'A:alice', [1]);
ok('a column by its letter with =', 'B=lyon', [2]);
ok('a letter column reads a header with spaces', 'D=2027-01-31', [1, 3]);
const named = [['B', 'A'], ['x', 'hello'], ['hello', 'y']];
ok('a header name wins over a letter', 'A:hello', [1], named);
const wide = [Array.from({ length: 27 }, (_, i) => 'c' + i), Array(27).fill(''), Array(27).fill(''), Array(27).fill('')];
wide[1][26] = 'yes'; wide[2][26] = 'no'; wide[3][0] = 'yes';
ok('the letter AA is the 27th column', 'AA:yes', [1], wide);
ok('AA= is the whole 27th cell', 'AA=no', [2], wide);
ok('a letter past the last column is a word', 'AB:yes', [], wide);

// 3. numbers and dates
ok('numbers compare as toNum reads them', 'amount>1000', [1, 3]);
ok('numbers with >=', 'amount>=900', [1, 2, 3]);
ok('numbers with <', 'amount<900', [5]);
ok('numbers with <=', 'amount<=900', [2, 5]);
ok('a number in quotes with a space', 'amount>="1 200,50"', [1, 3]);
ok('a number in quotes is not smaller than itself', 'amount>"1 200,50"', []);
ok('a decimal comma', 'amount>=1200,5', [1, 3]);
ok('a decimal dot', 'amount=1200.50', [1, 3]);
ok('a space splits terms after =', 'amount=1 200', []);
ok('= reads the cell as a number too', 'amount="1 200,50"', [1, 3]);
ok('= reads a comma decimal value', 'amount=1200,5', [1, 3]);
ok('an empty cell does not match >', 'amount>0', [1, 2, 3, 5]);
ok('an empty cell does not match <', 'amount<100000', [1, 2, 3, 5]);
ok('dates in either form compare', '"date de vente">2027-01-31', [2, 5]);
ok('dates with >=', '"date de vente">=31/01/2027', [1, 2, 3, 5]);
ok('dates with <', '"date de vente"<2027-02-01', [1, 3, 4]);
ok('dates with <=', '"date de vente"<=2027-01-31', [1, 3, 4]);
ok('dates with the other form on the left', '"date de vente">31/01/2027', [2, 5]);
ok('a date and a value of another kind do not compare', '"date de vente">2020', []);
ok('a number and a date value do not compare', 'amount>2027-01-31', []);
ok('= matches a date written in the other form', '"date de vente"=2027-01-31', [1, 3]);
ok('= matches a date in French form', '"date de vente"=31/01/2027', [1, 3]);
ok('!= shows exactly the rows = leaves out', 'amount=900', [2]);
ok('!= includes an empty cell', 'amount!=900', [1, 3, 4, 5]);
ok('!= on a text cell is the exact opposite', 'note!=draft', [1, 3, 4, 5]);
const split = [['amount', 'label'], ['2', '200'], ['200', 'x'], ['0.5', '200']];
ok('amount>1 200 is amount>1 then the word 200', 'amount>1 200', [1, 2], split);

// 4. alternatives
ok('city:a|b is one or the other', 'city:paris|lyon', [1, 2, 4]);
ok('alternatives after =', 'city=paris|lyon', [1, 2, 4]);
ok('alternatives after !=', 'city!=paris|lyon', [3, 5]);
ok('alternatives for words', 'paris|lyon', [1, 2, 4]);
ok('a negated alternative leaves out both', '-paris|lyon', [3, 5]);
ok('alternatives ignore case and accents', 'city:paris|GENÈVE', [1, 3, 4]);

// 5. a column that does not exist, a query being typed
ok('a time is a word, not a column', '10:30', [5]);
ok('a URL is a word, not a column', 'https://example.com', [3]);
ok('a URL after a real column', 'note:https://example.com', [3]);
ok('a column that does not exist is searched as typed', 'nope:paris', []);
ok('amount> alone changes nothing', 'amount>', [1, 2, 3, 4, 5]);
ok('amount>= alone changes nothing', 'amount>=', [1, 2, 3, 4, 5]);
ok('amount< alone changes nothing', 'amount<', [1, 2, 3, 4, 5]);
ok('an unfinished operator keeps the other words', 'city:paris amount>', [1, 4]);
ok('an unclosed quote goes to the end', '"hello wor', [4]);
ok('an unclosed quote after =', 'note="hello world', [4]);

// header false, ragged rows, header alone
const noHead = [['Paris', '10'], ['Lyon', '20']];
ok('without a header, rows start at 0', 'A:paris', [0], noHead, false);
ok('without a header, letters still name columns', 'B>10', [1], noHead, false);
ok('without a header, a word finds a row', 'paris', [0], noHead, false);
ok('without a header, the empty query shows all', '', [0, 1], noHead, false);
ok('a short row has empty cells', 'B:z', [2], [['a', 'b'], ['x'], ['y', 'z']]);
ok('a short row has an empty cell at B', 'B:', [1], [['a', 'b'], ['x'], ['y', 'z']]);
ok('a table of only a header shows nothing', 'a', [], [['a', 'b']]);
ok('an empty table shows nothing', 'a', [], []);
ok('the header is never in the result', '', [1, 2], [['a', 'b'], ['1', '2'], ['3', '4']]);

// 6. 50 000 rows of 10 columns in under half a second
const big = [['name', 'city', 'amount', 'date', 'note', 'f', 'g', 'h', 'i', 'j']];
for (let i = 0; i < 50000; i++) big.push(['name ' + i, ['Paris', 'Lyon', 'Genève'][i % 3], '1 ' + (100 + i % 900) + ',50', '2027-01-' + String(1 + i % 28).padStart(2, '0'), 'note ' + i, 'f' + i, 'g' + i, 'h' + i, 'i' + i, 'j' + i]);
let t0 = Date.now();
const hit = C.filter(big, true, 'city:paris amount>500 -draft');
const ms1 = Date.now() - t0;
check('csv filter: 50 000 rows of 10 columns, columns and numbers (' + ms1 + ' ms)', ms1 < 500 && hit.length === Math.ceil(50000 / 3), ms1 + ' ms, ' + hit.length + ' rows');
t0 = Date.now();
const none = C.filter(big, true, 'zzzz');
const ms2 = Date.now() - t0;
check('csv filter: 50 000 rows of 10 columns, a word nobody has (' + ms2 + ' ms)', ms2 < 500 && none.length === 0, ms2 + ' ms, ' + none.length + ' rows');
check('csv filter: the grid entry is exported', typeof C.filter === 'function' && typeof C.grid === 'function');
