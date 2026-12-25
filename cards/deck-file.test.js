'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const { readDeckFile } = require('./deck-file');

function jsonDeck(cards, extra = {}) {
  return JSON.stringify({ deck: { name: 'Deck', cards, ...extra } });
}

function caught(fn) {
  try { fn(); }
  catch (error) { return error; }
  assert.fail('Expected the function to throw');
}

function quote(value) {
  return '"' + value.replace(/"/g, '""') + '"';
}

test('JSON reads the deck, drops the BOM, trims sides and stringifies numbers', () => {
  const text = '\uFEFF' + JSON.stringify({
    ignored: true,
    deck: {
      name: '  My deck  ',
      description: '  Keep this description  ',
      cards: [{ front: ' Question ', back: ' Answer ' }, { front: 42, back: 7.5 }],
      ignored: 'value',
    },
  });
  assert.deepEqual(readDeckFile(text, 'deck.json'), {
    name: 'My deck',
    description: '  Keep this description  ',
    cards: [{ front: 'Question', back: 'Answer' }, { front: '42', back: '7.5' }],
    rejected: [],
  });
});

test('JSON description defaults to empty when it is not a string', () => {
  const result = readDeckFile(jsonDeck([{ front: 'a', back: 'b' }], { description: 4 }), 'deck.json');
  assert.equal(result.description, '');
});

test('a JSON extension reports malformed JSON and invalid structures with codes', () => {
  assert.equal(caught(() => readDeckFile('{no', 'deck.json')).code, 'invalid_json');
  assert.equal(caught(() => readDeckFile('{no', 'deck.JSON')).code, 'invalid_json');
  for (const text of ['null', '[]', '{}', '{"deck":null}', '{"deck":[]}', '{"deck":{"name":" ","cards":[]}}', '{"deck":{"name":4,"cards":[]}}', '{"deck":{"name":"Deck","cards":{}}}']) {
    assert.equal(caught(() => readDeckFile(text, 'deck.json')).code, 'invalid_structure', text);
  }
});

test('an unknown extension uses JSON only for a JSON object, otherwise CSV', () => {
  const json = readDeckFile(jsonDeck([{ front: 'a', back: 'b' }]), 'deck.data');
  assert.equal(json.name, 'Deck');
  assert.equal(caught(() => readDeckFile('{}', 'deck.data')).code, 'invalid_structure');
  const csv = readDeckFile('a;b\n1;2', 'deck.data');
  assert.deepEqual(csv.cards, [{ front: 'a', back: 'b' }, { front: '1', back: '2' }]);
  assert.equal(csv.name, 'deck');
});

test('JSON rejects cards independently, with the first applicable reason and source position', () => {
  const cards = [
    { front: 'good', back: 'card' },
    null,
    { front: ' ', back: null },
    { front: ' ', back: 'ok' },
    { front: 'f'.repeat(5001), back: '' },
    { front: 'f'.repeat(5001), back: 'b'.repeat(10001) },
    { front: 'ok', back: 'b'.repeat(10001) },
    { front: 3, back: 4 },
  ];
  const result = readDeckFile(jsonDeck(cards), 'deck.json');
  assert.deepEqual(result.cards, [{ front: 'good', back: 'card' }, { front: '3', back: '4' }]);
  assert.deepEqual(result.rejected, [
    { at: 2, reason: 'not_text' },
    { at: 3, reason: 'not_text' },
    { at: 4, reason: 'empty' },
    { at: 5, reason: 'empty' },
    { at: 6, reason: 'too_long' },
    { at: 7, reason: 'too_long' },
  ]);
});

test('JSON accepts sides exactly at the length limits', () => {
  const result = readDeckFile(jsonDeck([{ front: 'f'.repeat(5000), back: 'b'.repeat(10000) }]), 'deck.json');
  assert.equal(result.cards[0].front.length, 5000);
  assert.equal(result.cards[0].back.length, 10000);
});

test('no_cards carries all rejections, including when there are none', () => {
  const empty = caught(() => readDeckFile(jsonDeck([]), 'deck.json'));
  assert.equal(empty.code, 'no_cards');
  assert.deepEqual(empty.rejected, []);
  const invalid = caught(() => readDeckFile(jsonDeck([false, { front: 'a' }]), 'deck.json'));
  assert.equal(invalid.code, 'no_cards');
  assert.deepEqual(invalid.rejected, [{ at: 1, reason: 'not_text' }, { at: 2, reason: 'not_text' }]);
  const blankCsv = caught(() => readDeckFile('\n,,\r\n" "," "', 'deck.csv'));
  assert.equal(blankCsv.code, 'no_cards');
  assert.deepEqual(blankCsv.rejected, []);
});

test('more than 5,000 source cards is rejected, including invalid cards', () => {
  const cards = Array.from({ length: 5001 }, () => null);
  assert.equal(caught(() => readDeckFile(jsonDeck(cards), 'deck.json')).code, 'too_many_cards');
  assert.equal(caught(() => readDeckFile('x\n'.repeat(5001), 'deck.csv')).code, 'too_many_cards');
});

test('CSV detects the most frequent separator outside quotes in the first record', () => {
  const semicolon = readDeckFile('"a,1";"b;2"\n"c,d";"e;f"', 'deck.csv');
  assert.deepEqual(semicolon.cards, [{ front: 'a,1', back: 'b;2' }, { front: 'c,d', back: 'e;f' }]);
  const tab = readDeckFile('Front\tBack\r\n"a\tb"\t"c""d"\r\n', 'deck.csv');
  assert.deepEqual(tab.cards, [{ front: 'a\tb', back: 'c"d' }]);
  const comma = readDeckFile('a,b;c\n1,2;3', 'deck.csv');
  assert.deepEqual(comma.cards, [{ front: 'a', back: 'b;c' }, { front: '1', back: '2;3' }]);
});

test('CSV recognizes only a front/back first record as its header', () => {
  const header = readDeckFile('"Front","Back",ignored\r\n" a "," b ",ignored\r\n', 'deck.csv');
  assert.deepEqual(header.cards, [{ front: 'a', back: 'b' }]);
  const noHeader = readDeckFile('question,answer\nfront,back', 'deck.csv');
  assert.deepEqual(noHeader.cards, [{ front: 'question', back: 'answer' }, { front: 'front', back: 'back' }]);
  assert.equal(caught(() => readDeckFile('front,back\n', 'deck.csv')).code, 'no_cards');
});

test('CSV skips wholly blank records and ignores cells after the second', () => {
  const result = readDeckFile('\n,,\ngood,bad,ignored\nsingle\n" "," "\nlast,card\n', 'deck.csv');
  assert.deepEqual(result.cards, [{ front: 'good', back: 'bad' }, { front: 'last', back: 'card' }]);
  assert.deepEqual(result.rejected, [{ at: 4, reason: 'empty' }]);
  const extra = readDeckFile('ok,fine\n,,not-blank\n', 'deck.csv');
  assert.deepEqual(extra.rejected, [{ at: 2, reason: 'empty' }]);
});

test('CSV rejection positions are physical starting lines, including multiline records', () => {
  const text = 'Front,Back\r\n"multi\r\nline","back"\r\n\r\nbad\r\nnext,"two\nlines"\rlast,card';
  const result = readDeckFile(text, 'deck.csv');
  assert.deepEqual(result.cards, [
    { front: 'multi\r\nline', back: 'back' },
    { front: 'next', back: 'two\nlines' },
    { front: 'last', back: 'card' },
  ]);
  assert.deepEqual(result.rejected, [{ at: 5, reason: 'empty' }]);
});

test('CSV applies empty before too_long and trims before measuring', () => {
  const text = ` ${'f'.repeat(5000)} , ${'b'.repeat(10000)} \n${'f'.repeat(5001)},\n${'f'.repeat(5001)},${'b'.repeat(10001)}`;
  const result = readDeckFile(text, 'deck.csv');
  assert.equal(result.cards.length, 1);
  assert.deepEqual(result.rejected, [{ at: 2, reason: 'empty' }, { at: 3, reason: 'too_long' }]);
});

test('CSV deck names use the basename and normalize separators and space', () => {
  const result = readDeckFile('a,b', '/tmp/my__deck--name.v1.CSV');
  assert.equal(result.name, 'my deck name.v1');
  assert.equal(result.description, '');
  const windows = readDeckFile('a,b', 'C:\\folder\\___---___.csv');
  assert.equal(windows.name, 'Imported Deck');
});

test('names are limited to 100 UTF-16 units without splitting an emoji', () => {
  const fitting = 'a'.repeat(98) + '😀';
  const json = readDeckFile(jsonDeck([{ front: 'a', back: 'b' }], { name: fitting + 'z' }), 'deck.json');
  assert.equal(json.name, fitting);
  assert.equal(json.name.length, 100);
  const tooLarge = 'a'.repeat(99) + '😀' + 'z';
  const csv = readDeckFile('a,b', tooLarge + '.csv');
  assert.equal(csv.name, 'a'.repeat(99));
  const family = '👨‍👩‍👧‍👦';
  const complex = readDeckFile(jsonDeck([{ front: 'a', back: 'b' }], { name: 'a'.repeat(90) + family }), 'deck.json');
  assert.equal(complex.name, 'a'.repeat(90));
});

test('a fully quoted CSV export round-trips quotes, separators and line endings', () => {
  const source = [
    { front: ' plain ', back: ' quote " and comma, semicolon; tab\t ' },
    { front: 'line1\r\nline2', back: 'line1\rline2\nline3' },
    { front: '😀', back: ' back ' },
  ];
  const text = '"Front","Back"\n' + source.map(card => quote(card.front) + ',' + quote(card.back)).join('\n') + '\n';
  const result = readDeckFile(text, 'round_trip.csv');
  assert.equal(result.name, 'round trip');
  assert.deepEqual(result.cards, [
    { front: 'plain', back: 'quote " and comma, semicolon; tab' },
    { front: 'line1\r\nline2', back: 'line1\rline2\nline3' },
    { front: '😀', back: 'back' },
  ]);
  assert.deepEqual(result.rejected, []);
});

test('5,000 CSV cards of 1,000 characters per side read in under a second', () => {
  const row = quote('f'.repeat(1000)) + ',' + quote('b'.repeat(1000)) + '\n';
  const text = '"Front","Back"\n' + row.repeat(5000);
  const start = performance.now();
  const result = readDeckFile(text, 'large.csv');
  const elapsed = performance.now() - start;
  assert.equal(result.cards.length, 5000);
  assert.ok(elapsed < 1000, `Reading took ${elapsed.toFixed(1)} ms`);
});
