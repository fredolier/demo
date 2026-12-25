'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { readDeckFile } = require('./deck-file');

const code = (fn) => { try { fn(); } catch (e) { return e; } assert.fail('no throw'); };

test('json basic, bom, ignored keys', () => {
  const t = '\uFEFF' + JSON.stringify({ x: 1, deck: { name: ' A ', description: 5, cards: [{ front: ' q ', back: 2, z: 1 }] } });
  const r = readDeckFile(t, 'a.JSON');
  assert.deepStrictEqual(r, { name: 'A', description: '', cards: [{ front: 'q', back: '2' }], rejected: [] });
});

test('json errors and rejections', () => {
  assert.strictEqual(code(() => readDeckFile('{', 'a.json')).code, 'invalid_json');
  assert.strictEqual(code(() => readDeckFile('[]', 'a.json')).code, 'invalid_structure');
  assert.strictEqual(code(() => readDeckFile('{"deck":{"name":" ","cards":[]}}', 'a.json')).code, 'invalid_structure');
  const e = code(() => readDeckFile(JSON.stringify({ deck: { name: 'n', cards: [null, { front: 'a' }, { front: 'a', back: ' ' }, { front: 'a'.repeat(5001), back: 'b' }, { front: true, back: '' }] } }), 'a.json'));
  assert.strictEqual(e.code, 'no_cards');
  assert.deepStrictEqual(e.rejected.map((x) => [x.at, x.reason]), [[1, 'not_text'], [2, 'not_text'], [3, 'empty'], [4, 'too_long'], [5, 'not_text']]);
  const big = { deck: { name: 'n', cards: new Array(5001).fill({ front: 'a', back: 'b' }) } };
  assert.strictEqual(code(() => readDeckFile(JSON.stringify(big), 'a.json')).code, 'too_many_cards');
});

test('format detection', () => {
  const j = '{"deck":{"name":"N","cards":[{"front":"a","back":"b"}]}}';
  assert.strictEqual(readDeckFile(j, 'x').name, 'N');
  assert.strictEqual(readDeckFile(j, 'x.csv').name, 'x');
  assert.strictEqual(code(() => readDeckFile('[1]', 'my_deck')).rejected.length, 1);
});

test('csv basics', () => {
  const r = readDeckFile('Front;Back\r\na;b\r\n\r\n"x;\ny""z";w\rlonely\r', 'dir/my-big__deck.csv');
  assert.strictEqual(r.name, 'my big deck');
  assert.strictEqual(r.description, '');
  assert.deepStrictEqual(r.cards, [{ front: 'a', back: 'b' }, { front: 'x;\ny"z', back: 'w' }]);
  assert.deepStrictEqual(r.rejected, [{ at: 6, reason: 'empty' }]);
});

test('csv no header, tab, extra cells, default name', () => {
  const r = readDeckFile('front\tback\textra\nfront2\tb\t3', '.csv');
  assert.strictEqual(r.name, 'Imported Deck');
  assert.strictEqual(r.cards.length, 1);
  assert.strictEqual(r.cards[0].front, 'front2');
  assert.strictEqual(readDeckFile('a,b', 'c.csv').cards.length, 1);
});

test('name cut keeps emoji whole', () => {
  const name = 'a'.repeat(99) + '😀';
  const r = readDeckFile(JSON.stringify({ deck: { name, cards: [{ front: 'a', back: 'b' }] } }), 'a.json');
  assert.strictEqual(r.name, 'a'.repeat(99));
});

test('round trip and speed', () => {
  const cards = [];
  for (let i = 0; i < 5000; i++) cards.push({ front: 'f"' + i + ',\n' + 'x'.repeat(500), back: 'b;' + 'y'.repeat(500) });
  const q = (s) => '"' + s.replace(/"/g, '""') + '"';
  const text = '"Front","Back"\n' + cards.map((c) => q(c.front) + ',' + q(c.back)).join('\n') + '\n';
  const t0 = Date.now();
  const r = readDeckFile(text, 'd.csv');
  assert.ok(Date.now() - t0 < 1000);
  assert.deepStrictEqual(r.cards, cards);
  assert.strictEqual(code(() => readDeckFile(text + q('a') + ',' + q('b') + '\n', 'd.csv')).code, 'too_many_cards');
});
