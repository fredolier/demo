'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const { readDeckFile } = require('./deck-file');

function errorFrom(read) {
  let error;
  try {
    read();
  } catch (caught) {
    error = caught;
  }
  assert.ok(error instanceof Error, 'the read should throw an Error');
  return error;
}

function jsonText(cards, fields = {}) {
  return JSON.stringify({ deck: { name: 'Deck', cards, ...fields } });
}

test('JSON reads the deck, trims sides and ignores other keys', () => {
  const text = JSON.stringify({
    ignored: true,
    deck: {
      name: '  My deck  ',
      description: '  Description  ',
      cards: [{ front: ' Front ', back: ' Back ', ignored: true }],
      ignored: true,
    },
  });
  assert.deepEqual(readDeckFile(text, 'deck.json'), {
    name: 'My deck',
    description: '  Description  ',
    cards: [{ front: 'Front', back: 'Back' }],
    rejected: [],
  });
});

test('JSON numbers become text, descriptions default to empty and the BOM is dropped', () => {
  const text = '\uFEFF' + jsonText([{ front: 12, back: -3.5 }], { description: 42 });
  assert.deepEqual(readDeckFile(text, 'DECK.JSON'), {
    name: 'Deck',
    description: '',
    cards: [{ front: '12', back: '-3.5' }],
    rejected: [],
  });
});

test('an unknown or missing extension uses JSON only for a JSON object', () => {
  const text = jsonText([{ front: 'a', back: 'b' }], { name: 'Sniffed' });
  assert.equal(readDeckFile(text, 'deck.data').name, 'Sniffed');
  assert.equal(readDeckFile(text, 'deck').name, 'Sniffed');
  assert.equal(readDeckFile('a,b', 'deck.data').name, 'deck');
  assert.equal(errorFrom(() => readDeckFile('not JSON', 'deck.data')).code, 'no_cards');
  assert.equal(errorFrom(() => readDeckFile('[]', 'deck.data')).code, 'no_cards');
});

test('JSON format and structure errors have stable codes', () => {
  assert.equal(errorFrom(() => readDeckFile('{bad', 'deck.json')).code, 'invalid_json');
  const invalid = [
    'null',
    '[]',
    '{}',
    '{"deck":null}',
    '{"deck":{"name":" ","cards":[]}}',
    '{"deck":{"name":4,"cards":[]}}',
    '{"deck":{"name":"Deck","cards":{}}}',
  ];
  for (const text of invalid) {
    assert.equal(errorFrom(() => readDeckFile(text, 'deck.json')).code, 'invalid_structure', text);
  }
});

test('JSON rejects one card at a time with the first applicable reason and original position', () => {
  const cards = [
    null,
    { front: 'ok' },
    { front: null, back: '' },
    { front: ' ', back: 'ok' },
    { front: 'ok', back: '' },
    { front: 'x'.repeat(5001), back: '' },
    { front: 'x'.repeat(5001), back: 'ok' },
    { front: 'ok', back: 'x'.repeat(10001) },
    { front: 'good', back: 'good' },
  ];
  const result = readDeckFile(jsonText(cards), 'deck.json');
  assert.deepEqual(result.cards, [{ front: 'good', back: 'good' }]);
  assert.deepEqual(result.rejected, [
    { at: 1, reason: 'not_text' },
    { at: 2, reason: 'not_text' },
    { at: 3, reason: 'not_text' },
    { at: 4, reason: 'empty' },
    { at: 5, reason: 'empty' },
    { at: 6, reason: 'empty' },
    { at: 7, reason: 'too_long' },
    { at: 8, reason: 'too_long' },
  ]);
});

test('JSON side limits include exactly 5,000 and 10,000 UTF-16 units', () => {
  const result = readDeckFile(jsonText([{ front: 'f'.repeat(5000), back: 'b'.repeat(10000) }]), 'deck.json');
  assert.equal(result.cards[0].front.length, 5000);
  assert.equal(result.cards[0].back.length, 10000);
});

test('no_cards carries all JSON rejections', () => {
  const error = errorFrom(() => readDeckFile(jsonText([null, { front: '', back: 'b' }]), 'deck.json'));
  assert.equal(error.code, 'no_cards');
  assert.deepEqual(error.rejected, [
    { at: 1, reason: 'not_text' },
    { at: 2, reason: 'empty' },
  ]);
  const empty = errorFrom(() => readDeckFile(jsonText([]), 'deck.json'));
  assert.equal(empty.code, 'no_cards');
  assert.deepEqual(empty.rejected, []);
});

test('too_many_cards counts rejected JSON cards', () => {
  const error = errorFrom(() => readDeckFile(jsonText(Array(5001).fill(null)), 'deck.json'));
  assert.equal(error.code, 'too_many_cards');
});

test('names are cut to 100 UTF-16 units without splitting an emoji', () => {
  const fitting = 'a'.repeat(98) + '😀';
  assert.equal(readDeckFile(jsonText([{ front: 'a', back: 'b' }], { name: fitting }), 'deck.json').name, fitting);
  const splitPair = 'a'.repeat(99) + '😀';
  assert.equal(readDeckFile(jsonText([{ front: 'a', back: 'b' }], { name: splitPair }), 'deck.json').name, 'a'.repeat(99));
  const splitSequence = 'a'.repeat(99) + '👩‍💻';
  assert.equal(readDeckFile(jsonText([{ front: 'a', back: 'b' }], { name: splitSequence }), 'deck.json').name, 'a'.repeat(99));
});

test('CSV detects the most frequent separator in the first record outside quotes', () => {
  const semicolon = readDeckFile('"Front";"Back";"ignored"\n"a;b";"c,d";x', 'semi.csv');
  assert.deepEqual(semicolon.cards, [{ front: 'a;b', back: 'c,d' }]);
  const tab = readDeckFile('Front\tBack\nleft\tright', 'tab.csv');
  assert.deepEqual(tab.cards, [{ front: 'left', back: 'right' }]);
  const comma = readDeckFile('Front,Back,";"\n"a,b","c;d",";"', 'comma.csv');
  assert.deepEqual(comma.cards, [{ front: 'a,b', back: 'c;d' }]);
});

test('CSV defaults to a comma when the first record has no separator', () => {
  const error = errorFrom(() => readDeckFile('solo\na;b', 'fallback.txt'));
  assert.equal(error.code, 'no_cards');
  assert.deepEqual(error.rejected, [
    { at: 1, reason: 'empty' },
    { at: 2, reason: 'empty' },
  ]);
});

test('CSV handles quoted separators, escaped quotes, all line ends and physical start lines', () => {
  const text = '"Front","Back"\r\n'
    + '"a,b","say ""hi"""\r\n'
    + '"multi\r\nline","back"\r'
    + 'solo\n'
    + '"last","card"';
  const result = readDeckFile(text, 'lines.csv');
  assert.deepEqual(result.cards, [
    { front: 'a,b', back: 'say "hi"' },
    { front: 'multi\r\nline', back: 'back' },
    { front: 'last', back: 'card' },
  ]);
  assert.deepEqual(result.rejected, [{ at: 5, reason: 'empty' }]);
});

test('CSV treats the first record as a card unless its first two cells are the header', () => {
  const result = readDeckFile('front,backward\n1,2', 'header.csv');
  assert.deepEqual(result.cards, [
    { front: 'front', back: 'backward' },
    { front: '1', back: '2' },
  ]);
  const header = readDeckFile('fRoNt,bAcK,ignored\n1,2,ignored', 'header.csv');
  assert.deepEqual(header.cards, [{ front: '1', back: '2' }]);
});

test('CSV ignores cells after the second and skips wholly blank records', () => {
  const result = readDeckFile('front,back\n\n , \n1,2,ignored\n,,\n3,4', 'blank.csv');
  assert.deepEqual(result.cards, [
    { front: '1', back: '2' },
    { front: '3', back: '4' },
  ]);
  assert.deepEqual(result.rejected, []);
});

test('CSV rejection reasons and line numbers follow the same order as JSON', () => {
  const text = [
    'Front,Back',
    'solo',
    ',back',
    'front,',
    `${'x'.repeat(5001)},ok`,
    `ok,${'y'.repeat(10001)}`,
    ',,',
    'good,good',
  ].join('\n');
  const result = readDeckFile(text, 'rejected.csv');
  assert.deepEqual(result.cards, [{ front: 'good', back: 'good' }]);
  assert.deepEqual(result.rejected, [
    { at: 2, reason: 'empty' },
    { at: 3, reason: 'empty' },
    { at: 4, reason: 'empty' },
    { at: 5, reason: 'too_long' },
    { at: 6, reason: 'too_long' },
  ]);
  const longSingle = readDeckFile(`Front,Back\n${'x'.repeat(5001)}\ngood,good`, 'single.csv');
  assert.deepEqual(longSingle.rejected, [{ at: 2, reason: 'empty' }]);
});

test('CSV no_cards includes rejections and too_many_cards includes rejected records', () => {
  const empty = errorFrom(() => readDeckFile('Front,Back\n,,\n \n', 'empty.csv'));
  assert.equal(empty.code, 'no_cards');
  assert.deepEqual(empty.rejected, []);
  const invalid = errorFrom(() => readDeckFile('Front,Back\nsolo\n,bad', 'invalid.csv'));
  assert.equal(invalid.code, 'no_cards');
  assert.deepEqual(invalid.rejected, [
    { at: 2, reason: 'empty' },
    { at: 3, reason: 'empty' },
  ]);
  const many = errorFrom(() => readDeckFile('x\n'.repeat(5001), 'many.csv'));
  assert.equal(many.code, 'too_many_cards');
});

test('CSV deck names come from the file base and are normalized', () => {
  assert.equal(readDeckFile('a,b', '/folder/my-deck__  name.csv').name, 'my deck name');
  assert.equal(readDeckFile('a,b', 'C:\\folder\\other_deck.CSV').name, 'other deck');
  assert.equal(readDeckFile('a,b', '/tmp/---___.csv').name, 'Imported Deck');
  assert.equal(readDeckFile('a,b', '/tmp/deck.txt').name, 'deck');
  assert.equal(readDeckFile('a,b', `${'a'.repeat(99)}😀.csv`).name, 'a'.repeat(99));
  assert.equal(readDeckFile('a,b', 'deck.csv').description, '');
});

test('a fully quoted CSV export reads back unchanged apart from surrounding spaces', () => {
  const exported = [
    { front: ' plain ', back: ' back ' },
    { front: 'comma, semi; tab\t', back: 'quote " and CRLF\r\nnext' },
    { front: 'CR\rand LF\n', back: '😀 emoji' },
  ];
  const quote = value => `"${value.replace(/"/g, '""')}"`;
  const text = '"Front","Back"\r\n'
    + exported.map(card => `${quote(card.front)},${quote(card.back)}`).join('\r\n')
    + '\r\n';
  const result = readDeckFile(text, 'round-trip.csv');
  assert.deepEqual(result.cards, exported.map(card => ({
    front: card.front.trim(),
    back: card.back.trim(),
  })));
  assert.deepEqual(result.rejected, []);
});

test('5,000 cards with 1,000 characters on each side read in under one second', () => {
  const row = `"${'f'.repeat(1000)}","${'b'.repeat(1000)}"`;
  const text = '"Front","Back"\n' + Array(5000).fill(row).join('\n');
  const start = performance.now();
  const result = readDeckFile(text, 'performance.csv');
  const elapsed = performance.now() - start;
  assert.equal(result.cards.length, 5000);
  assert.ok(elapsed < 1000, `reading took ${elapsed.toFixed(1)} ms`);
});
