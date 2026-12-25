'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readDeckFile } = require('./deck-file.js');

function codeOf(fn) {
  try {
    fn();
  } catch (err) {
    assert.ok(err instanceof Error, 'thrown value is an Error');
    return { code: err.code, err };
  }
  assert.fail('expected an error');
}

function quote(s) {
  return '"' + String(s).replace(/"/g, '""') + '"';
}

test('JSON deck: extra keys ignored, numbers become text, rejections keep their order', () => {
  const deck = {
    ignored: true,
    deck: {
      name: '  My Deck  ',
      description: 42,
      ignored: 'x',
      cards: [
        { front: '  hello  ', back: '  world  ', extra: 1 },
        { front: 12, back: 0 },
        { front: '', back: 'x' },
        { front: 'x' },
        { front: null, back: 'x' },
        'not a card',
        ['a', 'b'],
        null,
        { front: 'a', back: true },
        { front: 'x'.repeat(5001), back: 'b' },
        { front: 'x'.repeat(5000), back: 'y'.repeat(10000) },
      ],
    },
  };
  const result = readDeckFile('\uFEFF' + JSON.stringify(deck), 'deck.json');
  assert.equal(result.name, 'My Deck');
  assert.equal(result.description, '');
  assert.deepEqual(result.cards, [
    { front: 'hello', back: 'world' },
    { front: '12', back: '0' },
    { front: 'x'.repeat(5000), back: 'y'.repeat(10000) },
  ]);
  assert.deepEqual(result.rejected, [
    { at: 3, reason: 'empty' },
    { at: 4, reason: 'not_text' },
    { at: 5, reason: 'not_text' },
    { at: 6, reason: 'not_text' },
    { at: 7, reason: 'not_text' },
    { at: 8, reason: 'not_text' },
    { at: 9, reason: 'not_text' },
    { at: 10, reason: 'too_long' },
  ]);
});

test('JSON deck: description kept when it is a string', () => {
  const text = JSON.stringify({ deck: { name: 'N', description: '  about  ', cards: [{ front: 'a', back: 'b' }] } });
  assert.equal(readDeckFile(text, 'n.json').description, '  about  ');
});

test('JSON errors: invalid_json, invalid_structure, no_cards with rejected', () => {
  assert.equal(codeOf(() => readDeckFile('{', 'bad.json')).code, 'invalid_json');
  assert.equal(codeOf(() => readDeckFile(' {oops', 'bad.JSON')).code, 'invalid_json');
  assert.equal(codeOf(() => readDeckFile('', 'empty.json')).code, 'invalid_json');
  assert.equal(codeOf(() => readDeckFile('[]', 'x.json')).code, 'invalid_structure');
  assert.equal(codeOf(() => readDeckFile('null', 'x.json')).code, 'invalid_structure');
  assert.equal(codeOf(() => readDeckFile('{}', 'x.json')).code, 'invalid_structure');
  assert.equal(codeOf(() => readDeckFile(JSON.stringify({ deck: null }), 'x.json')).code, 'invalid_structure');
  assert.equal(codeOf(() => readDeckFile(JSON.stringify({ deck: { name: '  ', cards: [] } }), 'x.json')).code, 'invalid_structure');
  assert.equal(codeOf(() => readDeckFile(JSON.stringify({ deck: { name: 3, cards: [] } }), 'x.json')).code, 'invalid_structure');
  assert.equal(codeOf(() => readDeckFile(JSON.stringify({ deck: { name: 'x', cards: {} } }), 'x.json')).code, 'invalid_structure');

  const empty = codeOf(() => readDeckFile(JSON.stringify({ deck: { name: 'x', cards: [] } }), 'x.json'));
  assert.equal(empty.code, 'no_cards');
  assert.deepEqual(empty.err.rejected, []);

  const none = codeOf(() => readDeckFile(JSON.stringify({
    deck: { name: 'x', cards: [{ front: null, back: 'b' }, { front: '', back: '' }] },
  }), 'x.json'));
  assert.equal(none.code, 'no_cards');
  assert.deepEqual(none.err.rejected, [
    { at: 1, reason: 'not_text' },
    { at: 2, reason: 'empty' },
  ]);
});

test('too_many_cards counts rejected cards, in both formats', () => {
  const cards = Array.from({ length: 5001 }, () => ({ front: null, back: 'b' }));
  assert.equal(codeOf(() => readDeckFile(JSON.stringify({ deck: { name: 'x', cards } }), 'x.json')).code, 'too_many_cards');

  const lines = ['front,back'];
  for (let i = 0; i < 5001; i++) lines.push('only-one');
  assert.equal(codeOf(() => readDeckFile(lines.join('\n'), 'x.csv')).code, 'too_many_cards');

  const manyBad = Array.from({ length: 5000 }, () => null);
  const none = codeOf(() => readDeckFile(JSON.stringify({ deck: { name: 'x', cards: manyBad } }), 'x.json'));
  assert.equal(none.code, 'no_cards');
  assert.equal(none.err.rejected.length, 5000);
});

test('CSV: separator detection, quoting, CRLF and CR, header and extra cells', () => {
  const text = 'fRoNt;Back;notes\r\n'
    + '"a;b";"c""d";ignored\r\n'
    + 'x;y\r\n';
  const result = readDeckFile(text, 'my_deck.csv');
  assert.equal(result.name, 'my deck');
  assert.equal(result.description, '');
  assert.deepEqual(result.cards, [
    { front: 'a;b', back: 'c"d' },
    { front: 'x', back: 'y' },
  ]);
  assert.deepEqual(result.rejected, []);

  // A quoted separator does not decide the separator; the comma here does.
  const quoted = readDeckFile('"a;b;c",d\r"e",f', 't.csv');
  assert.deepEqual(quoted.cards, [{ front: 'a;b;c', back: 'd' }, { front: 'e', back: 'f' }]);

  // Tab and semicolon.
  assert.deepEqual(readDeckFile('a\tb\nc\td', 't.csv').cards, [{ front: 'a', back: 'b' }, { front: 'c', back: 'd' }]);
  assert.deepEqual(readDeckFile('a;b\nc;d', 't.csv').cards, [{ front: 'a', back: 'b' }, { front: 'c', back: 'd' }]);

  // No separator in the first record: comma by default.
  const fallback = readDeckFile('a\nb,c', 't.csv');
  assert.deepEqual(fallback.cards, [{ front: 'b', back: 'c' }]);
  assert.deepEqual(fallback.rejected, [{ at: 1, reason: 'empty' }]);
});

test('CSV: first record is a card when it is not exactly front/back', () => {
  const result = readDeckFile('a,b\nc,d', 't.csv');
  assert.deepEqual(result.cards, [{ front: 'a', back: 'b' }, { front: 'c', back: 'd' }]);

  // A single-cell first record is not a header.
  const single = codeOf(() => readDeckFile('front\nback', 't.csv'));
  assert.equal(single.code, 'no_cards');
  assert.deepEqual(single.err.rejected, [
    { at: 1, reason: 'empty' },
    { at: 2, reason: 'empty' },
  ]);
});

test('CSV: blank records are skipped and line numbers follow the file', () => {
  const text = 'FRONT;BACK\r\n'
    + '\r\n'
    + 'solo\r\n'
    + 'left;\r\n'
    + '"multi\r\nline";back\r\n'
    + ' \t \r\n'
    + '"last";"one"\r\n';
  const result = readDeckFile(text, 'lines.csv');
  assert.deepEqual(result.rejected, [
    { at: 3, reason: 'empty' },
    { at: 4, reason: 'empty' },
  ]);
  assert.deepEqual(result.cards, [
    { front: 'multi\r\nline', back: 'back' },
    { front: 'last', back: 'one' },
  ]);
});

test('CSV: all-blank records skip silently and do not count as cards', () => {
  const lines = ['front,back'];
  for (let i = 0; i < 5005; i++) lines.push(',');
  lines.push('a,b');
  const result = readDeckFile(lines.join('\n'), 'blank.csv');
  assert.deepEqual(result.cards, [{ front: 'a', back: 'b' }]);
  assert.deepEqual(result.rejected, []);
});

test('CSV: blank-only file throws no_cards with empty rejected', () => {
  const err = codeOf(() => readDeckFile(',\n \n""\n\t\n', 'blank.csv'));
  assert.equal(err.code, 'no_cards');
  assert.deepEqual(err.err.rejected, []);

  const headerOnly = codeOf(() => readDeckFile('"Front","Back"\r\n', 'blank.csv'));
  assert.equal(headerOnly.code, 'no_cards');
  assert.deepEqual(headerOnly.err.rejected, []);
});

test('CSV: limits are measured after trimming; empty wins over too_long', () => {
  const text = [
    'front,back',
    '"' + 'x'.repeat(5000) + '","' + 'y'.repeat(10000) + '"',
    '"' + 'x'.repeat(5001) + '","y"',
    '"x","' + 'y'.repeat(10001) + '"',
    '  ,"y"',
    '"x",   ',
  ].join('\n');
  const result = readDeckFile(text, 'limits.csv');
  assert.equal(result.cards.length, 1);
  assert.equal(result.cards[0].front.length, 5000);
  assert.equal(result.cards[0].back.length, 10000);
  assert.deepEqual(result.rejected, [
    { at: 3, reason: 'too_long' },
    { at: 4, reason: 'too_long' },
    { at: 5, reason: 'empty' },
    { at: 6, reason: 'empty' },
  ]);
});

test('CSV export written with "Front","Back" and quoted cells reads back unchanged', () => {
  const original = [
    { front: '  hello  ', back: 'a,b;c\td' },
    { front: 'say "hi"', back: 'line1\nline2' },
    { front: 'emoji 😀', back: 'crlf\r\ninside' },
    { front: 'a  b', back: '  spaced  out  ' },
  ];
  const text = '"Front","Back"\r\n'
    + original.map(card => quote(card.front) + ',' + quote(card.back)).join('\r\n') + '\r\n';
  const result = readDeckFile(text, 'export.csv');
  assert.equal(result.name, 'export');
  assert.deepEqual(result.cards, original.map(card => ({
    front: card.front.trim(),
    back: card.back.trim(),
  })));
  assert.deepEqual(result.rejected, []);
});

test('CSV round trip of tricky quoted values, in every line ending', () => {
  let seed = 123456789;
  const next = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff);
  const alphabet = ['a', 'b', ' ', ',', ';', '\t', '"', '\n', '\r', '😀', 'é'];
  const randomText = () => {
    const len = 1 + (next() % 20);
    let s = '';
    for (let i = 0; i < len; i++) s += alphabet[next() % alphabet.length];
    return s;
  };
  for (const eol of ['\n', '\r\n', '\r']) {
    const original = [];
    while (original.length < 30) {
      const front = randomText();
      const back = randomText();
      if (front.trim() === '' || back.trim() === '') continue;
      original.push({ front, back });
    }
    const text = '"Front","Back"' + eol
      + original.map(card => quote(card.front) + ',' + quote(card.back)).join(eol) + eol;
    const result = readDeckFile(text, 'roundtrip.csv');
    assert.deepEqual(result.cards, original.map(card => ({
      front: card.front.trim(),
      back: card.back.trim(),
    })));
    assert.deepEqual(result.rejected, []);
  }
});

test('auto-detection: unknown or missing extension, BOM', () => {
  const jsonText = JSON.stringify({ deck: { name: 'Auto', cards: [{ front: 'a', back: 'b' }] } });
  assert.deepEqual(readDeckFile(jsonText, 'deck.txt').cards, [{ front: 'a', back: 'b' }]);
  assert.equal(readDeckFile(jsonText, 'deck.txt').name, 'Auto');
  assert.equal(readDeckFile('\uFEFF' + jsonText).name, 'Auto');

  const csvText = '\uFEFFa;b\nc;d\n';
  const csv = readDeckFile(csvText, 'my_file.txt');
  assert.equal(csv.name, 'my file');
  assert.deepEqual(csv.cards, [{ front: 'a', back: 'b' }, { front: 'c', back: 'd' }]);
  assert.equal(readDeckFile('a,b', undefined).name, 'Imported Deck');

  // The extension decides even when the content looks like the other format.
  assert.equal(codeOf(() => readDeckFile('a,b\n', 'deck.json')).code, 'invalid_json');
  assert.equal(codeOf(() => readDeckFile('{"not":"json for csv"}', 'deck.csv')).code, 'no_cards');
});

test('deck name from file name, and trimming/cutting names without splitting an emoji', () => {
  assert.equal(readDeckFile('a,b', '/tmp/some folder/My__Deck--File.CSV').name, 'My Deck File');
  assert.equal(readDeckFile('a,b', 'folder\\my_deck.final.csv').name, 'my deck.final');
  assert.equal(readDeckFile('a,b', '  spaced   name .csv').name, 'spaced name');
  assert.equal(readDeckFile('a,b', '___---.csv').name, 'Imported Deck');

  const longJson = JSON.stringify({ deck: { name: 'a'.repeat(101), cards: [{ front: 'a', back: 'b' }] } });
  assert.equal(readDeckFile(longJson, 'x.json').name, 'a'.repeat(100));

  const emojiName = 'a'.repeat(99) + '😀';
  const emojiJson = JSON.stringify({ deck: { name: emojiName, cards: [{ front: 'a', back: 'b' }] } });
  assert.equal(readDeckFile(emojiJson, 'x.json').name, 'a'.repeat(99));

  const exact = 'a'.repeat(98) + '😀';
  const exactJson = JSON.stringify({ deck: { name: exact, cards: [{ front: 'a', back: 'b' }] } });
  assert.equal(readDeckFile(exactJson, 'x.json').name, exact);

  const csvName = 'b'.repeat(99) + '😀.csv';
  assert.equal(readDeckFile('a,b', csvName).name, 'b'.repeat(99));
});

test('5000 quoted cards of 1000 characters are read in under a second', () => {
  const line = '"' + 'x'.repeat(1000) + '","' + 'y'.repeat(1000) + '"';
  const lines = ['"Front","Back"'];
  for (let i = 0; i < 5000; i++) lines.push(line);
  const text = lines.join('\n') + '\n';

  const start = process.hrtime.bigint();
  const result = readDeckFile(text, 'big.csv');
  const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;

  assert.equal(result.cards.length, 5000);
  assert.equal(result.cards[0].front.length, 1000);
  assert.equal(result.cards[4999].back.length, 1000);
  assert.deepEqual(result.rejected, []);
  assert.ok(elapsedMs < 1000, `took ${elapsedMs.toFixed(1)} ms`);
});
