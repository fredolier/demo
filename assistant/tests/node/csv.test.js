// What a CSV file holds (web/public/csv.js): read, written, its numbers.
'use strict';
const C = require('./load').app().window.TalixioCsv;
same('csv: quotes, separators and line breaks inside quotes', C.parse('a;"b;c"\n"d ""e""\nf";g', ';').rows, [['a', 'b;c'], ['d "e"\nf', 'g']]);
check('csv: the separator is found', C.detect('a;b\n1,5;2') === ';' && C.detect('a\tb\n1\t2') === '\t');
check('csv: written back with quotes where needed', C.stringify([['a', 'b;c'], ['1', '']], { sep: ';' }) === 'a;"b;c"\n1;\n');
same('csv: numbers as they are written in French and in English', ['1 234,5', '1,234.5', '12 %', '-3'].map(C.toNum), [1234.5, 1234.5, 12, -3]);
check('csv: what is a number', C.isNum('1 200') && C.isNum('45 €') && !C.isNum('12 rue') && !C.isNum(''));
