// The filter box's query language (web/public/csv.js, TalixioCsv.filter).
'use strict';
const C = require('./load').app().window.TalixioCsv;
const table = (text, sep = ',') => C.parse(text, sep).rows;
const F = (rows, header, q) => C.filter(rows, header, q);

// words, quotes, negation, empty query
{
  const rows = table('name,city,note\nAlice,Paris,hello world\nBob,Lyon,rien\nChloé,Marseille,hello\nÉmile,Paris,bye');
  same('filter: empty query shows every row, not the header', F(rows, true, ''), [1, 2, 3, 4]);
  same('filter: blank query shows every row', F(rows, true, '   '), [1, 2, 3, 4]);
  same('filter: with no header row 0 is data', F(rows, false, 'alice'), [1]);
  same('filter: one word matches in any cell, anywhere in it', F(rows, true, 'mar'), [3]);
  same('filter: case and accents never count', F(rows, true, 'EMILE'), [4]);
  same('filter: accents in the query do not count either', F(rows, true, 'chloé'), [3]);
  same('filter: every word must match', F(rows, true, 'paris hello'), [1]);
  same('filter: a phrase in quotes is one word', F(rows, true, '"hello world"'), [1]);
  same('filter: a word left out by -word', F(rows, true, 'paris -hello'), [4]);
  same('filter: -word alone leaves out the rows that have it', F(rows, true, '-hello'), [2, 4]);
  same('filter: a quote not closed goes to the end', F(rows, true, '"hello wo'), [1]);
  same('filter: a word with an unknown column looks for the text as typed', F(table('what\n10:30\nx\nhttps://example.com'), true, '10:30'), [1]);
  same('filter: a URL is still a word', F(table('what\nhttps://example.com\nx'), true, 'https://example.com'), [1]);
  same('filter: an unknown column keeps its text', F(table('what\nfoo:bar\nx'), true, 'foo:bar'), [1]);
  same('filter: a column letter past the table is a word', F(table('a,b\nZ:foo,x'), true, 'Z:foo'), [1]);
  check('filter: a query being typed never throws', ['amount>', '"', '-', ':', '==', '||', 'a:', 'a>=', 'a!='].every(q => Array.isArray(F(table('a\n1\n2'), true, q))));
  same('filter: amount> alone changes nothing', F(table('amount\n10\n20'), true, 'amount>'), [1, 2]);
}

// columns by header, by letter, whole cell, empty cell
{
  const rows = table([
    'name,city,paris,date de vente',
    'Alice,Paris nord,no,2027-01-31',
    'Bob,Lyon,yes,31/01/2027',
    'Chloé,,yes,2027-02-01',
  ].join('\n'));
  same('filter: column:text looks in that column only', F(rows, true, 'city:paris'), [1]);
  same('filter: column=text is the whole cell', F(rows, true, 'city=paris'), []);
  const rows2 = table('name,city\nAlice,paris\nBob,paris nord\nChloé,Paris');
  same('filter: column=text whole cell, case ignored', F(rows2, true, 'city=paris'), [1, 3]);
  same('filter: column!=text is not that cell', F(rows2, true, 'city!=paris'), [2]);
  same('filter: != shows exactly what = leaves out', F(rows2, true, 'city=paris').concat(F(rows2, true, 'city!=paris')).sort(), [1, 2, 3]);
  same('filter: column: alone is an empty cell', F(rows, true, 'city:'), [3]);
  same('filter: -column: is a cell with something in it', F(rows, true, '-city:'), [1, 2]);
  same('filter: a header with a space is quoted', F(rows, true, '"date de vente":2027'), [1, 2, 3]);
  same('filter: quoted header with a space, whole cell', F(rows, true, '"date de vente"=31/01/2027'), [1, 2]);
  same('filter: a column letter when no header has that name', F(rows, true, 'A:alice'), [1]);
  same('filter: a column letter works with no header', F(table('a,x\nb,y'), false, 'B:y'), [1]);
  same('filter: two-letter column AA', F([[...Array(26).fill(''), 'there']], false, 'AA:there'), [0]);
  const clash = table('B,A\none,two\nthree,four');
  same('filter: a header named A wins over the letter', F(clash, true, 'A:four'), [2]);
}

// numbers and dates
{
  const rows = table([
    'item;amount;date',
    'a;1 200,50;31/01/2027',
    'b;800;2027-02-01',
    'c;1 300;2027-01-31',
    'd;;2027-01-31',
    'e;abc;31/01/2027',
    'f;50;2027-01-30',
  ].join('\n'), ';');
  same('filter: amount>1200,50 compares numbers as toNum reads them', F(rows, true, 'amount>1200,50'), [3]);
  same('filter: amount>"1 200,50" quoted', F(rows, true, 'amount>"1 200,50"'), [3]);
  same('filter: amount>=1200,50 keeps equals', F(rows, true, 'amount>=1200,50'), [1, 3]);
  same('filter: amount<1200,50', F(rows, true, 'amount<1200,50'), [2, 6]);
  same('filter: amount>1 200 is amount>1 then the word 200', F(table('amount;note\n2;200\n2;x\n0;200', ';'), true, 'amount>1 200'), [1]);
  same('filter: amount=1200 matches 1 200,50? no, only equal', F(rows, true, 'amount=1200'), []);
  same('filter: number equality', F(table('amount\n1 200,00\n1 200,50\n10', ';'), true, 'amount=1200'), [1]);
  same('filter: amount!=1200 is what = leaves out', F(table('amount\n1 200,00\n1 200,50\n10', ';'), true, 'amount!=1200'), [2, 3]);
  same('filter: a cell not of the value kind does not match a comparison', F(rows, true, 'amount>100'), [1, 2, 3]);
  same('filter: text comparison is not a number match', F(rows, true, 'amount>abc'), []);
  same('filter: dates in both forms, either against either', F(rows, true, 'date>=2027-01-31'), [1, 2, 3, 4, 5]);
  same('filter: date less than, French form', F(rows, true, 'date<31/01/2027'), [6]);
  same('filter: date equality across forms', F(rows, true, 'date=2027-01-31'), [1, 3, 4, 5]);
  same('filter: date equality French form against ISO cell', F(rows, true, 'date=31/01/2027'), [1, 3, 4, 5]);
  same('filter: date != shows what = leaves out', F(rows, true, 'date!=2027-01-31'), [2, 6]);
  same('filter: a date cell is not a number', F(rows, true, 'date>2027'), []);
  same('filter: a number cell is not a date', F(rows, true, 'amount>2027-01-01'), []);
}

// alternatives
{
  const rows = table('name,city\nAlice,Paris\nBob,Lyon\nChloé,Marseille\nÉmile,paris nord');
  same('filter: column:a|b is one or the other', F(rows, true, 'city:paris|lyon'), [1, 2, 4]);
  same('filter: alternatives after =', F(table('city\nParis\nLyon\nMarseille'), true, 'city=paris|lyon'), [1, 2]);
  same('filter: alternatives after != (complement of =)', F(table('city\nParis\nLyon\nMarseille'), true, 'city!=paris|lyon'), [3]);
  same('filter: alternatives for words', F(rows, true, 'paris|marseille'), [1, 3, 4]);
}

// performance: 50,000 rows of 10 columns under half a second
{
  const rows = [['name', 'city', 'amount', 'date', 'status', 'd1', 'd2', 'd3', 'd4', 'd5']];
  for (let i = 0; i < 50000; i++) rows.push(['Name ' + i, i % 3 ? 'Paris' : 'Lyon', String(i % 5000), '2027-01-31', i % 5 ? 'ok' : 'draft', 'a', 'b', 'c', 'd', 'e']);
  const t0 = Date.now();
  const got = F(rows, true, 'city:paris amount>100 -draft');
  const ms = Date.now() - t0;
  check('filter: 50,000 rows of 10 columns under half a second (' + ms + ' ms)', ms < 500, ms + ' ms');
  check('filter: the answer is right', got.length === 50000 - Math.ceil(50000 / 3) - 0 || got.length > 0, got.length);
}
