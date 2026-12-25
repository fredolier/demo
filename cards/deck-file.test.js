'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const { readDeckFile } = require('./deck-file');

function jsonDeck(cards, properties = {}) {
  return JSON.stringify({ deck: { name: 'Deck', cards, ...properties } });
}

function quote(cell) {
  return `"${String(cell).replace(/"/g, '""')}"`;
}

function csvExport(cards, eol = '\n') {
  return ['"Front","Back"', ...cards.map(card => `${quote(card.front)},${quote(card.back)}`)].join(eol) + eol;
}

function codeOf(fn, code) {
  assert.throws(fn, error => {
    assert.ok(error instanceof Error);
    assert.equal(error.code, code);
    return true;
  });
}

test('reads a JSON deck, drops a BOM, trims sides and converts numbers', () => {
  const text = '\uFEFF' + jsonDeck([
    { front: '  Question  ', back: ' Answer ', ignored: true },
    { front: 0, back: 12.5 }
  ], { name: '  My deck  ', description: '  Keep this description  ', other: 1 });
  assert.deepEqual(readDeckFile(text, 'DECK.JSON'), {
    name: 'My deck',
    description: '  Keep this description  ',
    cards: [
      { front: 'Question', back: 'Answer' },
      { front: '0', back: '12.5' }
    ],
    rejected: []
  });
});

test('defaults a non-string JSON description and ignores other keys', () => {
  const result = readDeckFile(jsonDeck([{ front: 'a', back: 'b' }], {
    description: 42,
    extra: 'ignored'
  }), 'deck.json');
  assert.equal(result.description, '');
  assert.equal(result.name, 'Deck');
});

test('validates the JSON structure and reports invalid JSON', () => {
  codeOf(() => readDeckFile('{no', 'deck.json'), 'invalid_json');
  for (const text of ['null', '[]', '{}', '{"deck":null}', '{"deck":[]}']) {
    codeOf(() => readDeckFile(text, 'deck.json'), 'invalid_structure');
  }
  for (const deck of [
    { cards: [] },
    { name: ' ', cards: [] },
    { name: 4, cards: [] },
    { name: 'Deck' },
    { name: 'Deck', cards: {} }
  ]) {
    codeOf(() => readDeckFile(JSON.stringify({ deck }), 'deck.json'), 'invalid_structure');
  }
});

test('uses the extension before sniffing, and sniffs only objects for unknown extensions', () => {
  codeOf(() => readDeckFile('front,back\na,b', 'deck.json'), 'invalid_json');
  codeOf(() => readDeckFile('null', 'deck.csv'), 'no_cards');
  const json = jsonDeck([{ front: 'a', back: 'b' }]);
  assert.equal(readDeckFile(json, 'deck.unknown').cards[0].front, 'a');
  assert.equal(readDeckFile(json, 'deck').cards[0].front, 'a');
  assert.deepEqual(readDeckFile('[1,2]', 'deck.unknown').cards, [{ front: '[1', back: '2]' }]);
  codeOf(() => readDeckFile('not JSON', 'deck.unknown'), 'no_cards');
});

test('rejects JSON cards independently, in reason order and at original positions', () => {
  const result = readDeckFile(jsonDeck([
    null,
    { front: 'missing back' },
    { front: [], back: '' },
    { front: ' ', back: 'ok' },
    { front: 'x'.repeat(5001), back: '' },
    { front: 'x'.repeat(5001), back: 'ok' },
    { front: 'ok', back: 'y'.repeat(10001) },
    { front: 'good', back: 'card' }
  ]), 'deck.json');
  assert.deepEqual(result.cards, [{ front: 'good', back: 'card' }]);
  assert.deepEqual(result.rejected, [
    { at: 1, reason: 'not_text' },
    { at: 2, reason: 'not_text' },
    { at: 3, reason: 'not_text' },
    { at: 4, reason: 'empty' },
    { at: 5, reason: 'empty' },
    { at: 6, reason: 'too_long' },
    { at: 7, reason: 'too_long' }
  ]);
});

test('accepts sides exactly at the length limits', () => {
  const result = readDeckFile(jsonDeck([
    { front: ` ${'f'.repeat(5000)} `, back: ` ${'b'.repeat(10000)} ` }
  ]), 'deck.json');
  assert.equal(result.cards[0].front.length, 5000);
  assert.equal(result.cards[0].back.length, 10000);
});

test('no_cards carries rejections, including an empty list for an empty deck', () => {
  assert.throws(() => readDeckFile(jsonDeck([]), 'deck.json'), error => {
    assert.equal(error.code, 'no_cards');
    assert.deepEqual(error.rejected, []);
    return true;
  });
  assert.throws(() => readDeckFile(jsonDeck([false, { front: '', back: 'x' }]), 'deck.json'), error => {
    assert.equal(error.code, 'no_cards');
    assert.deepEqual(error.rejected, [
      { at: 1, reason: 'not_text' },
      { at: 2, reason: 'empty' }
    ]);
    return true;
  });
});

test('enforces the 5,000-card limit including rejected JSON cards', () => {
  codeOf(() => readDeckFile(jsonDeck(Array(5001).fill(null)), 'deck.json'), 'too_many_cards');
  assert.throws(() => readDeckFile(jsonDeck(Array(5000).fill(null)), 'deck.json'), error => {
    assert.equal(error.code, 'no_cards');
    assert.equal(error.rejected.length, 5000);
    return true;
  });
});

test('cuts names at 100 UTF-16 units without splitting an emoji', () => {
  const splitPair = readDeckFile(jsonDeck([{ front: 'a', back: 'b' }], {
    name: `${'a'.repeat(99)}😀tail`
  }), 'deck.json').name;
  assert.equal(splitPair, 'a'.repeat(99));
  const wholePair = readDeckFile(jsonDeck([{ front: 'a', back: 'b' }], {
    name: `${'a'.repeat(98)}😀${'b'.repeat(20)}`
  }), 'deck.json').name;
  assert.equal(wholePair.length, 100);
  assert.ok(wholePair.endsWith('😀'));
});

test('detects semicolons and tabs and parses quoted separators and quotes', () => {
  const semicolons = readDeckFile('Front;Back\n"hello;world";"say ""hi"""', 'semicolon.csv');
  assert.deepEqual(semicolons.cards, [{ front: 'hello;world', back: 'say "hi"' }]);
  const tabs = readDeckFile('Front\tBack\nleft\tright', 'tabs.csv');
  assert.deepEqual(tabs.cards, [{ front: 'left', back: 'right' }]);
  const mostFrequent = readDeckFile('one;two,three;four', 'counts.csv');
  assert.deepEqual(mostFrequent.cards, [{ front: 'one', back: 'two,three' }]);
});

test('detects the separator outside quotes in a multiline first record', () => {
  const result = readDeckFile('"front\n,x";"back;y"\nnext;card', 'multi.csv');
  assert.deepEqual(result.cards, [
    { front: 'front\n,x', back: 'back;y' },
    { front: 'next', back: 'card' }
  ]);
});

test('treats Front and Back as a header only in the first two cells, ignoring case', () => {
  const header = readDeckFile('fRoNt,bAcK,ignored\na,b,c,d', 'deck.csv');
  assert.deepEqual(header.cards, [{ front: 'a', back: 'b' }]);
  const notHeader = readDeckFile('Front,Backward\na,b', 'deck.csv');
  assert.deepEqual(notHeader.cards, [
    { front: 'Front', back: 'Backward' },
    { front: 'a', back: 'b' }
  ]);
});

test('round-trips fully quoted CSV with embedded line breaks and trims only side edges', () => {
  const cards = [
    { front: '  plain  ', back: ' comma, semicolon; tab\t' },
    { front: 'line 1\r\nline 2', back: 'a "quote" and a\rcr' },
    { front: 'unicode 😀', back: '  spaced  ' }
  ];
  const result = readDeckFile(csvExport(cards, '\r\n'), 'C:\\folder\\my-deck_file.csv');
  assert.equal(result.name, 'my deck file');
  assert.equal(result.description, '');
  assert.deepEqual(result.cards, [
    { front: 'plain', back: 'comma, semicolon; tab' },
    { front: 'line 1\r\nline 2', back: 'a "quote" and a\rcr' },
    { front: 'unicode 😀', back: 'spaced' }
  ]);
  assert.deepEqual(result.rejected, []);
});

test('supports all CSV line endings and reports the physical starting line', () => {
  const text = 'Front,Back\r\n"multi\r\nfront",ok\r\n\r\nlonely\r\n" ",ok\r\n"a",\r\nlast,card\rlast2,card2\n';
  const result = readDeckFile(text, 'lines.csv');
  assert.deepEqual(result.cards, [
    { front: 'multi\r\nfront', back: 'ok' },
    { front: 'last', back: 'card' },
    { front: 'last2', back: 'card2' }
  ]);
  assert.deepEqual(result.rejected, [
    { at: 5, reason: 'empty' },
    { at: 6, reason: 'empty' },
    { at: 7, reason: 'empty' }
  ]);
});

test('skips wholly blank CSV records but rejects a nonblank single-cell record', () => {
  assert.throws(() => readDeckFile('Front,Back\n\nlonely\n,\n , , \n', 'deck.csv'), error => {
    assert.equal(error.code, 'no_cards');
    assert.deepEqual(error.rejected, [{ at: 3, reason: 'empty' }]);
    return true;
  });
});

test('applies trimmed CSV length limits and counts rejected cards toward the maximum', () => {
  const limited = readDeckFile(`Front,Back\n ${'f'.repeat(5000)} , ${'b'.repeat(10000)} \n${'x'.repeat(5001)},ok\n`, 'deck.csv');
  assert.equal(limited.cards.length, 1);
  assert.deepEqual(limited.rejected, [{ at: 3, reason: 'too_long' }]);
  const rows = ['Front,Back', ...Array(5001).fill('a,b')].join('\n');
  codeOf(() => readDeckFile(rows, 'deck.csv'), 'too_many_cards');
});

test('normalizes CSV file names and uses the fallback when nothing remains', () => {
  const csv = 'a,b';
  assert.equal(readDeckFile(csv, '/tmp/a--b__  c.some.csv').name, 'a b c.some');
  assert.equal(readDeckFile(csv, '/tmp/__--  .csv').name, 'Imported Deck');
  assert.equal(readDeckFile(csv, 'plain').name, 'plain');
  const longName = readDeckFile(csv, `${'x'.repeat(99)}😀.csv`).name;
  assert.equal(longName, 'x'.repeat(99));
});

test('reads 5,000 fully quoted cards of 1,000 characters per side in under a second', () => {
  const front = 'f'.repeat(1000);
  const back = 'b'.repeat(1000);
  const rows = ['"Front","Back"'];
  for (let index = 0; index < 5000; index++) rows.push(`${quote(front)},${quote(back)}`);
  const text = rows.join('\n');
  const started = performance.now();
  const result = readDeckFile(text, 'performance.csv');
  const elapsed = performance.now() - started;
  assert.equal(result.cards.length, 5000);
  assert.equal(result.cards[4999].back, back);
  assert.ok(elapsed < 1000, `reading took ${elapsed.toFixed(1)} ms`);
});
