// The reading of a file of flash cards (cards/deck-file.js): `node --test cards/*.test.js`, from the root.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readDeckFile } = require('./deck-file.js');

function caught(fn) {
  try {
    fn();
  } catch (err) {
    return err;
  }
  assert.fail('an error was expected');
}

function jsonDeck(deck) {
  return JSON.stringify({ deck });
}

// ---- JSON ----

test('JSON: the deck is read, extra keys are ignored, numbers become their text', () => {
  const text = JSON.stringify({
    other: true,
    deck: {
      name: '  My deck  ',
      description: 'About it',
      ignored: 5,
      cards: [
        { front: ' Q1 ', back: ' A1 ', extra: 'ignored' },
        { front: 42, back: 0 },
        { front: 1.5, back: 'b' },
      ],
    },
  });
  assert.deepEqual(readDeckFile(text, 'anything.json'), {
    name: 'My deck',
    description: 'About it',
    cards: [
      { front: 'Q1', back: 'A1' },
      { front: '42', back: '0' },
      { front: '1.5', back: 'b' },
    ],
    rejected: [],
  });
});

test('JSON: description is a string, otherwise empty', () => {
  const cards = [{ front: 'f', back: 'b' }];
  assert.equal(readDeckFile(jsonDeck({ name: 'D', cards }), 'd.json').description, '');
  assert.equal(readDeckFile(jsonDeck({ name: 'D', description: 5, cards }), 'd.json').description, '');
  assert.equal(readDeckFile(jsonDeck({ name: 'D', description: null, cards }), 'd.json').description, '');
  assert.equal(readDeckFile(jsonDeck({ name: 'D', description: 'kept as is', cards }), 'd.json').description, 'kept as is');
});

test('JSON: a rejected card gets the first reason that applies and its position', () => {
  const longFront = 'x'.repeat(5001);
  const longBack = 'y'.repeat(10001);
  const deck = {
    name: 'D',
    cards: [
      { front: 'ok', back: 'ok' },
      'not an object',
      null,
      [],
      { front: 'f' },
      { back: 'b' },
      { front: true, back: 'b' },
      { front: '', back: null },
      { front: '', back: 'b' },
      { front: '   ', back: 'b' },
      { front: longFront, back: 'b' },
      { front: '', back: longBack },
      { front: 'f', back: longBack },
      { front: 'x'.repeat(5000), back: 'y'.repeat(10000) },
      { front: '  ' + 'x'.repeat(5000) + '  ', back: 7 },
    ],
  };
  const out = readDeckFile(jsonDeck(deck), 'd.json');
  assert.deepEqual(out.rejected, [
    { at: 2, reason: 'not_text' },
    { at: 3, reason: 'not_text' },
    { at: 4, reason: 'not_text' },
    { at: 5, reason: 'not_text' },
    { at: 6, reason: 'not_text' },
    { at: 7, reason: 'not_text' },
    { at: 8, reason: 'not_text' },
    { at: 9, reason: 'empty' },
    { at: 10, reason: 'empty' },
    { at: 11, reason: 'too_long' },
    { at: 12, reason: 'empty' },
    { at: 13, reason: 'too_long' },
  ]);
  assert.deepEqual(out.cards, [
    { front: 'ok', back: 'ok' },
    { front: 'x'.repeat(5000), back: 'y'.repeat(10000) },
    { front: 'x'.repeat(5000), back: '7' },
  ]);
});

test('JSON: the name is trimmed and cut to 100 without splitting an emoji', () => {
  const cards = [{ front: 'f', back: 'b' }];
  const name = value => readDeckFile(jsonDeck({ name: value, cards }), 'd.json').name;
  assert.equal(name('   spaced   '), 'spaced');
  assert.equal(name('a'.repeat(100)), 'a'.repeat(100));
  assert.equal(name('a'.repeat(101)), 'a'.repeat(100));
  assert.equal(name('a'.repeat(99) + '\u{1F600}'), 'a'.repeat(99));
  assert.equal(name('a'.repeat(98) + '\u{1F600}'), 'a'.repeat(98) + '\u{1F600}');
  assert.equal(name('\u{1F600}'.repeat(60)), '\u{1F600}'.repeat(50));
  assert.equal(name('\u{1F600}'.repeat(60)).length, 100);
});

test('JSON: the error codes', () => {
  assert.equal(caught(() => readDeckFile('{oops', 'd.json')).code, 'invalid_json');
  assert.equal(caught(() => readDeckFile('', 'd.json')).code, 'invalid_json');
  const badStructure = [
    '[]',
    'null',
    '"text"',
    '{}',
    '{"deck": "no"}',
    '{"deck": []}',
    jsonDeck({ cards: [] }),
    jsonDeck({ name: '', cards: [] }),
    jsonDeck({ name: '   ', cards: [] }),
    jsonDeck({ name: 5, cards: [] }),
    jsonDeck({ name: 'D', cards: {} }),
    jsonDeck({ name: 'D' }),
  ];
  for (const text of badStructure) {
    const err = caught(() => readDeckFile(text, 'd.json'));
    assert.ok(err instanceof Error, text);
    assert.equal(err.code, 'invalid_structure', text);
  }
});

test('JSON: no card left is no_cards, with the rejected cards', () => {
  const empty = caught(() => readDeckFile(jsonDeck({ name: 'D', cards: [] }), 'd.json'));
  assert.ok(empty instanceof Error);
  assert.equal(empty.code, 'no_cards');
  assert.deepEqual(empty.rejected, []);

  const allBad = caught(() => readDeckFile(jsonDeck({ name: 'D', cards: [{ front: '', back: 'b' }, 5] }), 'd.json'));
  assert.equal(allBad.code, 'no_cards');
  assert.deepEqual(allBad.rejected, [{ at: 1, reason: 'empty' }, { at: 2, reason: 'not_text' }]);
});

test('JSON: more than 5,000 cards, rejected ones included, is too_many_cards', () => {
  const cards = Array.from({ length: 5001 }, () => 'not a card');
  assert.equal(caught(() => readDeckFile(jsonDeck({ name: 'D', cards }), 'd.json')).code, 'too_many_cards');

  const full = Array.from({ length: 5000 }, (_, i) => ({ front: 'f' + i, back: 'b' + i }));
  full[0] = null;
  const out = readDeckFile(jsonDeck({ name: 'D', cards: full }), 'd.json');
  assert.equal(out.cards.length, 4999);
  assert.deepEqual(out.rejected, [{ at: 1, reason: 'not_text' }]);
});

// ---- which format ----

test('the extension decides, in any case; otherwise JSON when it holds an object, else CSV', () => {
  assert.equal(readDeckFile(jsonDeck({ name: 'D', cards: [{ front: 'f', back: 'b' }] }), 'DECK.JSON').name, 'D');
  assert.deepEqual(readDeckFile('front,back\nq,a', 'DECK.CSV').cards, [{ front: 'q', back: 'a' }]);

  // a .csv stays CSV even when the text is JSON
  const asCsv = caught(() => readDeckFile('{"deck":{"name":"N"}}', 'd.csv'));
  assert.equal(asCsv.code, 'no_cards');
  assert.deepEqual(asCsv.rejected, [{ at: 1, reason: 'empty' }]);

  // no extension, or another one: JSON when it is JSON that holds an object
  assert.equal(readDeckFile(jsonDeck({ name: 'N', cards: [{ front: 'f', back: 'b' }] }), undefined).name, 'N');
  assert.equal(readDeckFile(jsonDeck({ name: 'N', cards: [{ front: 'f', back: 'b' }] }), 'notes').name, 'N');
  assert.equal(readDeckFile(jsonDeck({ name: 'N', cards: [{ front: 'f', back: 'b' }] }), 'notes.txt').name, 'N');

  // not an object: CSV
  for (const text of ['[true]', '"just text"', 'null', '42']) {
    const err = caught(() => readDeckFile(text, 'notes.txt'));
    assert.equal(err.code, 'no_cards', text);
  }
  assert.deepEqual(readDeckFile('front;back\nq;a', 'notes.txt').cards, [{ front: 'q', back: 'a' }]);
});

test('a byte order mark at the start is dropped', () => {
  assert.equal(readDeckFile('\uFEFF' + jsonDeck({ name: 'N', cards: [{ front: 'f', back: 'b' }] }), 'd.json').name, 'N');
  const out = readDeckFile('\uFEFFfront,back\r\nq,a\r\n', 'my_deck.csv');
  assert.equal(out.name, 'my deck');
  assert.deepEqual(out.cards, [{ front: 'q', back: 'a' }]);
});

// ---- CSV ----

test('CSV: the separator is the most found in the first record, outside quotes', () => {
  assert.deepEqual(readDeckFile('front,back\nq,a', 'd.csv').cards, [{ front: 'q', back: 'a' }]);
  assert.deepEqual(readDeckFile('front;back\nq;a', 'd.csv').cards, [{ front: 'q', back: 'a' }]);
  assert.deepEqual(readDeckFile('front\tback\nq\ta', 'd.csv').cards, [{ front: 'q', back: 'a' }]);
  // separators inside quotes do not count
  const quoted = readDeckFile('"Front","Back"\n"a;b;c;d","e\tf"\n', 'd.csv');
  assert.deepEqual(quoted.cards, [{ front: 'a;b;c;d', back: 'e\tf' }]);
  // semicolons outside quotes win over commas inside them
  const semi = readDeckFile('"a,b,c,d";x\n"q;q";"a,a"\n', 'd.csv');
  assert.deepEqual(semi.cards, [{ front: 'a,b,c,d', back: 'x' }, { front: 'q;q', back: 'a,a' }]);
  // none in the first record: comma
  const none = readDeckFile('Title\nfront,back\nq,a\n', 'd.csv');
  assert.deepEqual(none.cards, [{ front: 'front', back: 'back' }, { front: 'q', back: 'a' }]);
  assert.deepEqual(none.rejected, [{ at: 1, reason: 'empty' }]);
});

test('CSV: the first record is a header only when its first two cells are front and back', () => {
  assert.deepEqual(readDeckFile('Front,Back\nq,a', 'd.csv').cards, [{ front: 'q', back: 'a' }]);
  assert.deepEqual(readDeckFile(' front , BACK \nq,a', 'd.csv').cards, [{ front: 'q', back: 'a' }]);
  assert.deepEqual(readDeckFile('front,back,ignored\nq,a,x', 'd.csv').cards, [{ front: 'q', back: 'a' }]);
  // otherwise the first record is a card
  assert.deepEqual(readDeckFile('front,answer\nq,a', 'd.csv').cards, [
    { front: 'front', back: 'answer' },
    { front: 'q', back: 'a' },
  ]);
  assert.deepEqual(readDeckFile('q,a\nfront,back', 'd.csv').cards, [
    { front: 'q', back: 'a' },
    { front: 'front', back: 'back' },
  ]);
});

test('CSV: quotes hold separators, line breaks and "" for a quote', () => {
  const out = readDeckFile('front,back\n"a,b","say ""hi"""\n"line1\nline2","x\ry"\n', 'd.csv');
  assert.deepEqual(out.cards, [
    { front: 'a,b', back: 'say "hi"' },
    { front: 'line1\nline2', back: 'x\ry' },
  ]);
  assert.deepEqual(out.rejected, []);
  // a quoted cell may hold the separator of the file, and the first record may span lines
  const semi = readDeckFile('"front";"back"\n"a;b";"c\nd"\n', 'd.csv');
  assert.deepEqual(semi.cards, [{ front: 'a;b', back: 'c\nd' }]);
  // a cell in quotes starting and ending at the ends of the file
  assert.deepEqual(readDeckFile('"q","a"', 'd.csv').cards, [{ front: 'q', back: 'a' }]);
});

test('CSV: lines end with \\n, \\r\\n or \\r, and `at` is the line the record starts on', () => {
  const mixed = readDeckFile('front,back\r\nq,a\r"x\ny",b\n,d\r\n\r\nz,c\n', 'd.csv');
  assert.deepEqual(mixed.cards, [
    { front: 'q', back: 'a' },
    { front: 'x\ny', back: 'b' },
    { front: 'z', back: 'c' },
  ]);
  // line 1 header, 2 q/a, 3-4 quoted record, 4 empty skipped, 5 empty front, 6 empty line, 7 z/c
  assert.deepEqual(mixed.rejected, [{ at: 5, reason: 'empty' }]);
  const crlf = readDeckFile('front,back\r\nok,ok\r\n\r\n,missing\r\nbad\r\n', 'd.csv');
  assert.deepEqual(crlf.rejected, [{ at: 4, reason: 'empty' }, { at: 5, reason: 'empty' }]);
});

test('CSV: cells after the second are ignored, blank records are skipped without a word', () => {
  const out = readDeckFile('front,back\nq,a,extra,more\n\n   \n,,\n \t , \nz,b,last', 'd.csv');
  assert.deepEqual(out.cards, [{ front: 'q', back: 'a' }, { front: 'z', back: 'b' }]);
  assert.deepEqual(out.rejected, []);
});

test('CSV: a single cell, or an empty side, is empty; lengths are counted once trimmed', () => {
  const out = readDeckFile(
    'front,back\nlonely\nq\na,\n,a\na,b\n,\n' +
      'x'.repeat(5001) + ',b\n' +
      'a,' + 'y'.repeat(10001) + '\n' +
      '  ' + 'x'.repeat(5000) + '  ,  ' + 'y'.repeat(10000) + '  \n',
    'd.csv'
  );
  assert.deepEqual(out.rejected, [
    { at: 2, reason: 'empty' },
    { at: 3, reason: 'empty' },
    { at: 4, reason: 'empty' },
    { at: 5, reason: 'empty' },
    { at: 8, reason: 'too_long' },
    { at: 9, reason: 'too_long' },
  ]);
  assert.deepEqual(out.cards, [
    { front: 'a', back: 'b' },
    { front: 'x'.repeat(5000), back: 'y'.repeat(10000) },
  ]);
});

test('CSV: the name comes from the file name, the description is empty', () => {
  const cards = [{ front: 'f', back: 'b' }];
  const text = 'front,back\nf,b';
  const read = fileName => readDeckFile(text, fileName);
  assert.equal(read('/some/dir/My-Deck_Name.csv').name, 'My Deck Name');
  assert.equal(read('C:\\decks\\deck_one.CSV').name, 'deck one');
  assert.equal(read('a.b.csv').name, 'a.b');
  assert.equal(read('--__.csv').name, 'Imported Deck');
  assert.equal(read('').name, 'Imported Deck');
  assert.equal(read('/only/folder/---___ .csv').name, 'Imported Deck');
  assert.equal(read('my   deck.csv').name, 'my deck');
  assert.equal(read('deck.csv').description, '');
  assert.equal(read('a'.repeat(110) + '.csv').name, 'a'.repeat(100));
  assert.equal(read('\u{1F600}'.repeat(60) + '.csv').name, '\u{1F600}'.repeat(50));
  assert.equal(read('a'.repeat(99) + '\u{1F600}.csv').name, 'a'.repeat(99));
  assert.deepEqual(read('deck.csv').cards, cards);
});

test('CSV: the error codes', () => {
  const noCards = caught(() => readDeckFile('front,back\n', 'd.csv'));
  assert.ok(noCards instanceof Error);
  assert.equal(noCards.code, 'no_cards');
  assert.deepEqual(noCards.rejected, []);

  const one = caught(() => readDeckFile('lonely', 'd.csv'));
  assert.equal(one.code, 'no_cards');
  assert.deepEqual(one.rejected, [{ at: 1, reason: 'empty' }]);

  const lines = Array.from({ length: 5001 }, (_, i) => 'q' + i + ',a' + i);
  assert.equal(caught(() => readDeckFile('front,back\n' + lines.join('\n'), 'd.csv')).code, 'too_many_cards');
});

test('CSV: exactly 5,000 records, one rejected, is read', () => {
  const lines = Array.from({ length: 4999 }, (_, i) => 'q' + i + ',a' + i);
  lines.push('lonely');
  const out = readDeckFile('front,back\n' + lines.join('\n'), 'd.csv');
  assert.equal(out.cards.length, 4999);
  assert.deepEqual(out.rejected, [{ at: 5001, reason: 'empty' }]);
});

// ---- round trip ----

function csvExport(name, cards) {
  const cell = value => '"' + value.replace(/"/g, '""') + '"';
  const lines = ['"Front","Back"'].concat(cards.map(c => cell(c.front) + ',' + cell(c.back)));
  return lines.join('\r\n') + '\r\n';
}

test('what an export wrote is read back unchanged, except the spaces around a side', () => {
  const cards = [
    { front: 'plain', back: 'plain' },
    { front: 'with, comma', back: 'with; semicolon' },
    { front: 'with "quotes"', back: 'with\ttab' },
    { front: 'two\nlines', back: 'two\r\nlines' },
    { front: ' padded ', back: '\tpadded\n' },
    { front: '\u{1F600} emoji', back: '100% "done"' },
  ];
  const name = 'My exported deck';
  const description = 'A description\nwith lines';
  const fromJson = readDeckFile(JSON.stringify({ deck: { name, description, cards } }), 'deck.json');
  assert.equal(fromJson.name, name);
  assert.equal(fromJson.description, description);
  assert.deepEqual(fromJson.cards, cards.map(c => ({ front: c.front.trim(), back: c.back.trim() })));
  assert.deepEqual(fromJson.rejected, []);

  const fromCsv = readDeckFile('\uFEFF' + csvExport(name, cards), '/tmp/My-exported_deck.csv');
  assert.equal(fromCsv.name, 'My exported deck');
  assert.equal(fromCsv.description, '');
  assert.deepEqual(fromCsv.cards, cards.map(c => ({ front: c.front.trim(), back: c.back.trim() })));
  assert.deepEqual(fromCsv.rejected, []);
});

// ---- speed ----

test('5,000 cards of 1,000 characters are read in under a second', () => {
  const front = 'f'.repeat(500);
  const back = 'b'.repeat(500);
  const cards = Array.from({ length: 5000 }, () => ({ front, back }));

  const jsonText = JSON.stringify({ deck: { name: 'Big', cards } });
  let started = process.hrtime.bigint();
  const fromJson = readDeckFile(jsonText, 'big.json');
  const jsonMs = Number(process.hrtime.bigint() - started) / 1e6;
  assert.equal(fromJson.cards.length, 5000);
  assert.deepEqual(fromJson.rejected, []);
  assert.ok(jsonMs < 1000, 'JSON took ' + jsonMs + ' ms');

  const quoted = '"' + front + '","' + back + '"';
  const csvText = '"Front","Back"\r\n' + Array.from({ length: 5000 }, () => quoted).join('\r\n') + '\r\n';
  started = process.hrtime.bigint();
  const fromCsv = readDeckFile(csvText, 'big.csv');
  const csvMs = Number(process.hrtime.bigint() - started) / 1e6;
  assert.equal(fromCsv.cards.length, 5000);
  assert.deepEqual(fromCsv.rejected, []);
  assert.ok(csvMs < 1000, 'CSV took ' + csvMs + ' ms');
});
