// The query of the « Filter rows… » box (web/public/csv.js, TalixioCsv.filter).
'use strict';
const C = require('./load').app().window.TalixioCsv;
const rows = [
  ['name', 'city', 'amount', 'date de vente', 'note'],
  ['Alice', 'Paris', '1 200,50', '2027-01-31', 'urgent'],
  ['Bob', 'Lyon', '800', '31/01/2027', ''],
  ['Chloé', 'paris', '45 €', '2027-02-15', 'OK'],
  ['Émile', 'Marseille', '1 200', '2026-12-31', 'rapport'],
  ['Dana', 'Paris 16e', '300', '2027-01-05', 'x'],
];
const f = (q, header = true, r = rows) => C.filter(r, header, q);

// 1. words, phrases, negation, empty query
same('filter: empty query shows every row but the header', f(''), [1, 2, 3, 4, 5]);
same('filter: spaces only show everything', f('   '), [1, 2, 3, 4, 5]);
same('filter: no header, row 0 is a row', f('', false), [0, 1, 2, 3, 4, 5]);
same('filter: header alone has no row to show', C.filter([rows[0]], true, ''), []);
same('filter: a word, case and accents ignored', f('paris'), [1, 3, 5]);
same('filter: an accented word found without its accent', f('chloe'), [3]);
same('filter: an accented uppercase word', f('ÉMILE'), [4]);
same('filter: a phrase in quotes is one word', f('"1 200"'), [1, 4]);
same('filter: every word must match', f('paris urgent'), [1]);
same('filter: -word leaves out the rows that have it', f('-urgent'), [2, 3, 4, 5]);
same('filter: words in any cell', f('lyon'), [2]);
same('filter: alternatives between words', f('lyon|marseille'), [2, 4]);
same('filter: negation of word alternatives', f('-paris|marseille'), [2]);
same('filter: the header row is never returned', f('paris', true, [['Paris', 'x'], ['a', 'b']]), []);

// 2. columns: header name, quoted name, letter, empty cell
same('filter: column:text looks in that column only', f('city:paris'), [1, 3, 5]);
same('filter: column=text is the whole cell', f('city=paris'), [1, 3]);
same('filter: column!=text is not that cell, exact complement', f('city!=paris'), [2, 4, 5]);
same('filter: column: alone is an empty cell', f('note:'), [2]);
same('filter: -column: is a cell with something in it', f('-note:'), [1, 3, 4, 5]);
same('filter: a column named in quotes when it has spaces', f('"date de vente":2027'), [1, 2, 3, 5]);
same('filter: column name ignores case and accents', f('VILLE:lyon', true, [['Ville'], ['Lyon']]), [1]);
same('filter: column by its letter', f('B:lyon'), [2]);
same('filter: column by its letter, no header', f('B:y', false, [['x', 'y'], ['y', 'x']]), [0]);
same('filter: a header name wins over the letter', f('A:second', true, [['B', 'A', 'Name'], ['first', 'second', 'third']]), [1]);
same('filter: letter AA', C.filter([['h0', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'h7', 'h8', 'h9', 'h10', 'h11', 'h12', 'h13', 'h14', 'h15', 'h16', 'h17', 'h18', 'h19', 'h20', 'h21', 'h22', 'h23', 'h24', 'h25', 'h26'], ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20', '21', '22', '23', '24', '25', 'needle']], true, 'AA:needle'), [1]);
same('filter: a column that does not exist is a word as typed', f('10:30', true, [['h'], ['10:30'], ['other']]), [1]);
same('filter: a URL is a word as typed', f('https://example.com', true, [['h'], ['see https://example.com/x'], ['other']]), [1]);
same('filter: an unknown column name with a value is a word', f('foo:bar', true, [['h'], ['a foo:bar b'], ['other']]), [1]);

// 3. numbers and dates
const num = [
  ['name', 'amount', 'when'],
  ['a', '', ''],
  ['b', 'abc', '2027-01-31'],
  ['c', '10', '31/01/2027'],
  ['d', '10,50', '2027-02-01'],
  ['e', '2027', '2026-12-31'],
];
const n = q => C.filter(num, true, q);
same('filter: amount>5 compares numbers, empty and text do not match', n('amount>5'), [3, 4, 5]);
same('filter: amount<10', n('amount<10'), []);
same('filter: amount<=10', n('amount<=10'), [3]);
same('filter: amount>=10', n('amount>=10'), [3, 4, 5]);
same('filter: amount=10 as a number', n('amount=10'), [3]);
same('filter: amount=10,5 reads the French decimal', n('amount=10,5'), [4]);
same('filter: amount=10,50', n('amount=10,50'), [4]);
same('filter: amount!=10 is exactly what = leaves out', n('amount!=10'), [1, 2, 4, 5]);
same('filter: amount>"1 200" a quoted number with a space', C.filter(rows, true, 'amount>"1 200"'), [1]);
same('filter: amount="1 200,50" a quoted French number', C.filter(rows, true, 'amount="1 200,50"'), [1]);
same('filter: amount>1200,50 compares toNum', C.filter(rows, true, 'amount>1200,50'), []);
same('filter: amount>1 200 is amount>1 then the word 200', C.filter(rows, true, 'amount>1 200'), [1, 4]);
same('filter: dates in either form compare', n('when>2027-01-31'), [4]);
same('filter: dates 31/01/2027 against 2027-01-31', n('when>=31/01/2027'), [2, 3, 4]);
same('filter: date equality across the two forms', n('when=2027-01-31'), [2, 3]);
same('filter: date inequality is the exact complement', n('when!=2027-01-31'), [1, 4, 5]);
same('filter: date before', n('when<2027-01-01'), [5]);
same('filter: a cell of another kind does not match >', n('when>2020'), []);
same('filter: a number does not match a date comparison', n('amount>2027-01-01'), []);
same('filter: a date cell does not match a number comparison', n('when>2020,5'), []);
same('filter: invalid date is not a date', n('when=2027-02-30'), []);

// 4. alternatives after = and !=
same('filter: column=text|other', f('city=paris|lyon'), [1, 2, 3]);
same('filter: column!=text|other is the complement', f('city!=paris|lyon'), [4, 5]);
same('filter: column:text|other', f('city:paris|lyon'), [1, 2, 3, 5]);
same('filter: numeric alternatives', n('amount=10|20'), [3]);
same('filter: numeric alternatives negated', n('amount!=10|20'), [1, 2, 4, 5]);

// 5. incomplete queries never fail
same('filter: amount> alone changes nothing', n('amount>'), [1, 2, 3, 4, 5]);
same('filter: amount>= alone changes nothing', n('amount>='), [1, 2, 3, 4, 5]);
same('filter: an incomplete term beside a real one changes nothing', f('city:paris amount>'), [1, 3, 5]);
same('filter: an unclosed quote goes to the end', f('"1 200'), [1, 4]);
same('filter: an unclosed quote after a column', f('city:"paris 16e'), [5]);
same('filter: a quote alone does not throw', (() => { try { C.filter(rows, true, '"'); return true; } catch (e) { return false; } })(), true);
same('filter: null query shows everything', C.filter(rows, true, null), [1, 2, 3, 4, 5]);

// 6. speed: 50,000 rows of 10 columns under half a second
const big = [['id', 'city', 'amount', 'date', 'note', 'c5', 'c6', 'c7', 'c8', 'c9']];
for (let i = 0; i < 50000; i++) {
  big.push([String(i), i % 2 ? 'Paris' : 'Lyon', String(i % 1000), i % 3 ? '2027-01-31' : '31/01/2027', i % 5 ? 'valeur ' + i : 'café ' + i, 'alpha', 'beta', 'gamma', 'delta', 'epsilon']);
}
const t0 = Date.now();
const got = C.filter(big, true, 'paris -draft city:lyon|paris amount>500');
const ms = Date.now() - t0;
check('filter: 50,000 rows of 10 columns in under half a second (' + ms + ' ms)', ms < 500, ms + ' ms');
check('filter: the big table returns the right count', got.length === 12500, got.length);
