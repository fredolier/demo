'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readDeckFile } = require('./deck-file.js');

function codeOf(fn) {
  try {
    fn();
  } catch (err) {
    assert.ok(err instanceof Error);
    return err.code;
  }
  assert.fail('expected an error');
}

function errorOf(fn) {
  try {
    fn();
  } catch (err) {
    assert.ok(err instanceof Error);
    return err;
  }
  assert.fail('expected an error');
}

test('JSON: deck, trim, numbers as text, description fallback, extra keys ignored', () => {
  const deck = readDeckFile(JSON.stringify({
    extra: true,
    deck: {
      name: '  My Deck  ',
      description: '  a description  ',
      other: 1,
      cards: [{ front: '  Q  ', back: '  A  ', extra: 'x' }, { front: 42, back: 3.5 }],
    },
  }), 'd.json');
  assert.deepEqual(deck, {
    name: 'My Deck',
    description: '  a description  ',
    cards: [{ front: 'Q', back: 'A' }, { front: '42', back: '3.5' }],
    rejected: [],
  });
});

test('JSON: description that is not a string becomes empty', () => {
  const deck = readDeckFile('{"deck":{"name":"D","description":12,"cards":[{"front":"a","back":"b"}]}}', 'd.json');
  assert.equal(deck.description, '');
});

test('JSON: structure errors', () => {
  assert.equal(codeOf(() => readDeckFile('not json', 'd.json')), 'invalid_json');
  assert.equal(codeOf(() => readDeckFile('', 'd.json')), 'invalid_json');
  assert.equal(codeOf(() => readDeckFile('[]', 'd.json')), 'invalid_structure');
  assert.equal(codeOf(() => readDeckFile('{}', 'd.json')), 'invalid_structure');
  assert.equal(codeOf(() => readDeckFile('{"deck":[]}', 'd.json')), 'invalid_structure');
  assert.equal(codeOf(() => readDeckFile('{"deck":{"cards":[]}}', 'd.json')), 'invalid_structure');
  assert.equal(codeOf(() => readDeckFile('{"deck":{"name":"   ","cards":[]}}', 'd.json')), 'invalid_structure');
  assert.equal(codeOf(() => readDeckFile('{"deck":{"name":12,"cards":[]}}', 'd.json')), 'invalid_structure');
  assert.equal(codeOf(() => readDeckFile('{"deck":{"name":"D","cards":{}}}', 'd.json')), 'invalid_structure');
});

test('JSON: rejections keep their position and first reason', () => {
  const err = errorOf(() => readDeckFile(JSON.stringify({
    deck: {
      name: 'D',
      cards: [
        null,
        'text',
        [],
        { front: 'a' },
        { front: true, back: 'b' },
        { front: '', back: [] },
        { front: '   ', back: 'b' },
        { front: 'a', back: '' },
        { front: 'a'.repeat(5001), back: 'b' },
        { front: 'a', back: 'b'.repeat(10001) },
        { front: 'a'.repeat(5001), back: '' },
      ],
    },
  })), 'd.json');
  assert.equal(err.code, 'no_cards');
  assert.deepEqual(err.rejected, [
    { at: 1, reason: 'not_text' },
    { at: 2, reason: 'not_text' },
    { at: 3, reason: 'not_text' },
    { at: 4, reason: 'not_text' },
    { at: 5, reason: 'not_text' },
    { at: 6, reason: 'not_text' },
    { at: 7, reason: 'empty' },
    { at: 8, reason: 'empty' },
    { at: 9, reason: 'too_long' },
    { at: 10, reason: 'too_long' },
    { at: 11, reason: 'empty' },
  ]);
});

test('JSON: good cards are kept beside rejected ones, boundaries count after trimming', () => {
  const deck = readDeckFile(JSON.stringify({
    deck: {
      name: 'D',
      cards: [
        { front: `  ${'a'.repeat(5000)}  `, back: ` ${'b'.repeat(10000)} ` },
        { front: 'x', back: null },
        { front: 'q', back: 'a' },
      ],
    },
  }), 'd.json');
  assert.equal(deck.cards.length, 2);
  assert.equal(deck.cards[0].front.length, 5000);
  assert.equal(deck.cards[0].back.length, 10000);
  assert.deepEqual(deck.rejected, [{ at: 2, reason: 'not_text' }]);
});

test('JSON: too many cards counts rejected ones, no_cards carries rejected', () => {
  const cards = Array.from({ length: 5001 }, (_, i) => ({ front: i % 2 ? 'a' : null, back: 'b' }));
  assert.equal(codeOf(() => readDeckFile(JSON.stringify({ deck: { name: 'D', cards } }), 'd.json')), 'too_many_cards');
  const err = errorOf(() => readDeckFile('{"deck":{"name":"D","cards":[]}}', 'd.json'));
  assert.equal(err.code, 'no_cards');
  assert.deepEqual(err.rejected, []);
});

test('format: extension decides in any case, unknown extension sniffs an object', () => {
  assert.equal(readDeckFile('{"deck":{"name":"D","cards":[{"front":"a","back":"b"}]}}', 'D.JSON').cards.length, 1);
  assert.equal(codeOf(() => readDeckFile('a,b\n1,2', 'D.Json')), 'invalid_json');
  const csv = readDeckFile('front,back\nq,a', 'D.CSV');
  assert.deepEqual(csv.cards, [{ front: 'q', back: 'a' }]);
  assert.equal(codeOf(() => readDeckFile('{"a":1}', 'd.txt')), 'invalid_structure');
  const sniffed = readDeckFile('{"deck":{"name":"Sniffed","cards":[{"front":"a","back":"b"}]}}', 'd.txt');
  assert.equal(sniffed.name, 'Sniffed');
  const sniffedCsv = readDeckFile('a;b\n1;2', 'deck.txt');
  assert.equal(sniffedCsv.name, 'deck');
  assert.deepEqual(sniffedCsv.cards, [{ front: 'a', back: 'b' }, { front: '1', back: '2' }]);
  // JSON that is not an object is read as CSV
  const notObject = errorOf(() => readDeckFile('123', 'noext'));
  assert.equal(notObject.code, 'no_cards');
  assert.deepEqual(notObject.rejected, [{ at: 1, reason: 'empty' }]);
});

test('BOM is dropped before JSON or CSV', () => {
  const j = readDeckFile('\uFEFF{"deck":{"name":"D","cards":[{"front":"a","back":"b"}]}}', 'd.json');
  assert.equal(j.name, 'D');
  const c = readDeckFile('\uFEFFfront,back\na,b', 'd.csv');
  assert.deepEqual(c.cards, [{ front: 'a', back: 'b' }]);
  assert.deepEqual(c.rejected, []);
});

test('CSV: separator found in first record outside quotes, comma by default', () => {
  assert.deepEqual(readDeckFile('a;b\n1;2', 'd.csv').cards, [{ front: 'a', back: 'b' }, { front: '1', back: '2' }]);
  assert.deepEqual(readDeckFile('a\tb\n1\t2', 'd.csv').cards, [{ front: 'a', back: 'b' }, { front: '1', back: '2' }]);
  assert.deepEqual(readDeckFile('\n\nfront;back\n\nq;a\n', 'd.csv').cards, [{ front: 'q', back: 'a' }]);
  const quoted = readDeckFile('"a,b,c";"back"\n"1,2";"3"', 'd.csv');
  assert.deepEqual(quoted.cards, [{ front: 'a,b,c', back: 'back' }, { front: '1,2', back: '3' }]);
  const noSep = errorOf(() => readDeckFile('only\nsecond', 'd.csv'));
  assert.equal(noSep.code, 'no_cards');
  assert.deepEqual(noSep.rejected, [{ at: 1, reason: 'empty' }, { at: 2, reason: 'empty' }]);
});

test('CSV: quotes, escaped quotes and line breaks inside quotes', () => {
  const text = 'front,back\r\n"say ""hi""","line1\nline2"\r\n"a\r\nb",c\r\n"x\ry",z';
  const deck = readDeckFile(text, 'd.csv');
  assert.deepEqual(deck.cards, [
    { front: 'say "hi"', back: 'line1\nline2' },
    { front: 'a\r\nb', back: 'c' },
    { front: 'x\ry', back: 'z' },
  ]);
  assert.deepEqual(deck.rejected, []);
});

test('CSV: header only when the first two cells are front and back, in any case', () => {
  const withHeader = readDeckFile('" Front ";" Back ";extra\nq;a;ignored', 'd.csv');
  assert.deepEqual(withHeader.cards, [{ front: 'q', back: 'a' }]);
  const noHeader = readDeckFile('Question,Answer\nq,a', 'd.csv');
  assert.deepEqual(noHeader.cards, [
    { front: 'Question', back: 'Answer' },
    { front: 'q', back: 'a' },
  ]);
  const swapped = readDeckFile('back,front\nq,a', 'd.csv');
  assert.deepEqual(swapped.cards, [{ front: 'back', back: 'front' }, { front: 'q', back: 'a' }]);
  const single = readDeckFile('front\nq,a', 'd.csv');
  assert.deepEqual(single.cards, [{ front: 'q', back: 'a' }]);
  assert.deepEqual(single.rejected, [{ at: 1, reason: 'empty' }]);
});

test('CSV: cells after the second are ignored and blank records are skipped', () => {
  const deck = readDeckFile('front,back\n\nq,a,ignored,more\n , \n,,,\n  \nr,b,', 'd.csv');
  assert.deepEqual(deck.cards, [{ front: 'q', back: 'a' }, { front: 'r', back: 'b' }]);
  assert.deepEqual(deck.rejected, []);
});

test('CSV: rejection reasons, single cell, line numbers across blanks and multiline records', () => {
  const text = [
    'front;back',
    '',
    'single',
    'a;',
    ';b',
    '"multi',
    'line";back',
    'long;ok', // padded below
    '"";""',
  ].join('\n');
  const longLine = 'a'.repeat(5001) + ';b';
  const full = text.replace('long;ok', longLine);
  const deck = readDeckFile(full, 'd.csv');
  assert.deepEqual(deck.cards, [{ front: 'multi\nline', back: 'back' }]);
  assert.deepEqual(deck.rejected, [
    { at: 3, reason: 'empty' },
    { at: 4, reason: 'empty' },
    { at: 5, reason: 'empty' },
    { at: 8, reason: 'too_long' },
  ]);
  assert.equal(codeOf(() => readDeckFile('front,back\n,,\n', 'd.csv')), 'no_cards');
});

test('CSV: line number of a rejected record after a multiline quoted record', () => {
  const text = 'front,back\n"a\nb\nc",x\n"",bad\nok,good\n';
  const deck = readDeckFile(text, 'd.csv');
  // no rejected: the empty front is at line 5, good
  assert.deepEqual(deck.cards, [{ front: 'a\nb\nc', back: 'x' }, { front: 'ok', back: 'good' }]);
  assert.deepEqual(deck.rejected, [{ at: 5, reason: 'empty' }]);
});

test('CSV: description empty and name from file name', () => {
  const cases = [
    ['folder/My-Deck_V1.csv', 'My Deck V1'],
    ['C:\\decks\\a--__b.CSV', 'a b'],
    ['folder/---___.csv', 'Imported Deck'],
    ['', 'Imported Deck'],
    ['folder/no-extension', 'no extension'],
    ['folder/a.b.csv', 'a.b'],
  ];
  for (const [file, name] of cases) {
    const deck = readDeckFile('front,back\nq,a', file);
    assert.equal(deck.name, name, file);
    assert.equal(deck.description, '');
  }
  const longName = readDeckFile('front,back\nq,a', 'x'.repeat(120) + '.csv');
  assert.equal(longName.name.length, 100);
});

test('names are cut to 100 without splitting an emoji', () => {
  const before = readDeckFile('{"deck":{"name":"' + 'a'.repeat(99) + '😀' + '","cards":[{"front":"a","back":"b"}]}}', 'd.json');
  assert.equal(before.name, 'a'.repeat(99));
  const many = readDeckFile('{"deck":{"name":"' + '😀'.repeat(51) + '","cards":[{"front":"a","back":"b"}]}}', 'd.json');
  assert.equal(many.name, '😀'.repeat(50));
  assert.equal(many.name.length, 100);
  const family = '👨‍👩‍👧‍👦';
  const cluster = readDeckFile(JSON.stringify({ deck: { name: 'a'.repeat(95) + family, cards: [{ front: 'a', back: 'b' }] } }), 'd.json');
  assert.equal(cluster.name, 'a'.repeat(95));
});

test('CSV: too many cards and no_cards with rejected list', () => {
  const lines = ['front,back'];
  for (let i = 0; i < 5001; i++) lines.push('q,a');
  assert.equal(codeOf(() => readDeckFile(lines.join('\n'), 'd.csv')), 'too_many_cards');
  const mixed = ['front,back'];
  for (let i = 0; i < 5001; i++) mixed.push(i === 0 ? 'single' : 'q,a');
  assert.equal(codeOf(() => readDeckFile(mixed.join('\n'), 'd.csv')), 'too_many_cards');
  const err = errorOf(() => readDeckFile('front,back\nsingle\n,,\n', 'd.csv'));
  assert.equal(err.code, 'no_cards');
  assert.deepEqual(err.rejected, [{ at: 2, reason: 'empty' }]);
  const blank = errorOf(() => readDeckFile('front,back\n\n \n,,,\n', 'd.csv'));
  assert.equal(blank.code, 'no_cards');
  assert.deepEqual(blank.rejected, []);
});

test('an export is read back unchanged (spaces around sides aside)', () => {
  const cards = [
    { front: 'plain', back: 'answer' },
    { front: 'with, comma', back: 'with; semicolon' },
    { front: 'say "hello"', back: 'two\nlines' },
    { front: 'tab\there', back: 'crlf\r\nin cell' },
    { front: 'émoji 😀', back: 'spaces  inside' },
  ];
  const quote = s => '"' + s.replace(/"/g, '""') + '"';
  const csv = '"Front","Back"\r\n' + cards.map(c => quote(c.front) + ',' + quote(c.back)).join('\r\n') + '\r\n';
  const deck = readDeckFile(csv, 'export.csv');
  assert.deepEqual(deck.cards, cards);
  assert.deepEqual(deck.rejected, []);

  const json = JSON.stringify({ deck: { name: 'Exported', description: 'desc', cards } });
  const fromJson = readDeckFile(json, 'export.json');
  assert.deepEqual(fromJson, { name: 'Exported', description: 'desc', cards, rejected: [] });
});

test('5,000 cards of 1,000 characters are read in under a second', () => {
  const front = 'f'.repeat(1000);
  const back = 'b'.repeat(1000);
  const csv = 'front,back\n' + Array.from({ length: 5000 }, () => front + ',' + back).join('\n') + '\n';
  let start = Date.now();
  const fromCsv = readDeckFile(csv, 'large.csv');
  const csvMs = Date.now() - start;
  assert.equal(fromCsv.cards.length, 5000);
  assert.equal(fromCsv.cards[0].front.length, 1000);
  assert.ok(csvMs < 1000, `CSV took ${csvMs} ms`);

  const json = JSON.stringify({ deck: { name: 'Large', cards: Array.from({ length: 5000 }, () => ({ front, back })) } });
  start = Date.now();
  const fromJson = readDeckFile(json, 'large.json');
  const jsonMs = Date.now() - start;
  assert.equal(fromJson.cards.length, 5000);
  assert.ok(jsonMs < 1000, `JSON took ${jsonMs} ms`);
});
