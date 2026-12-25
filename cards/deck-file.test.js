'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { readDeckFile } = require('./deck-file');

const code = (fn) => { try { fn(); } catch (e) { return e; } assert.fail('no throw'); };

test('json basics', () => {
  const t = JSON.stringify({ deck: { name: ' D ', description: 'x', cards: [{ front: ' a ', back: 1 }, { front: 'a' }, 5, { front: ' ', back: 'b' }], z: 1 }, y: 2 });
  const r = readDeckFile('\uFEFF' + t, 'x.json');
  assert.deepStrictEqual(r, { name: 'D', description: 'x', cards: [{ front: 'a', back: '1' }],
    rejected: [{ at: 2, reason: 'not_text' }, { at: 3, reason: 'not_text' }, { at: 4, reason: 'empty' }] });
});

test('json errors', () => {
  assert.strictEqual(code(() => readDeckFile('nope', 'a.json')).code, 'invalid_json');
  assert.strictEqual(code(() => readDeckFile('{"deck":{"name":" ","cards":[]}}', 'a.json')).code, 'invalid_structure');
  assert.strictEqual(code(() => readDeckFile('{}', 'a.JSON')).code, 'invalid_structure');
  const e = code(() => readDeckFile('{"deck":{"name":"n","cards":[{"front":"a"}]}}', 'a.json'));
  assert.strictEqual(e.code, 'no_cards');
  assert.deepStrictEqual(e.rejected, [{ at: 1, reason: 'not_text' }]);
  const many = { deck: { name: 'n', cards: new Array(5001).fill(null) } };
  assert.strictEqual(code(() => readDeckFile(JSON.stringify(many), 'a.json')).code, 'too_many_cards');
});

test('detection without extension', () => {
  assert.strictEqual(readDeckFile('{"deck":{"name":"n","cards":[{"front":"a","back":"b"}]}}', 'deck.txt').name, 'n');
  assert.strictEqual(code(() => readDeckFile('[1]\n', 'deck')).code, 'no_cards');
});

test('json forced by extension even for csv-like', () => {
  assert.strictEqual(code(() => readDeckFile('a,b', 'a.json')).code, 'invalid_json');
});

test('csv', () => {
  const r = readDeckFile('Front;Back\r\n"a;1";"x\r\n""y"""\r\n\r\n;\r\nonly\rq;w;ignored\r', 'my_deck--one.csv');
  assert.strictEqual(r.name, 'my deck one');
  assert.deepStrictEqual(r.cards, [{ front: 'a;1', back: 'x\r\n"y"' }, { front: 'q', back: 'w' }]);
  assert.deepStrictEqual(r.rejected, [{ at: 6, reason: 'empty' }]);
  assert.strictEqual(r.description, '');
});

test('csv header only if front/back; tab separator; name fallback', () => {
  const r = readDeckFile('front\tx\nb\tc', 'dir/-_.csv');
  assert.strictEqual(r.name, 'Imported Deck');
  assert.strictEqual(r.cards.length, 2);
  assert.strictEqual(readDeckFile('a,b', 'C:\\x\\y.z.csv').name, 'y.z');
});

test('too long', () => {
  const r = readDeckFile(`${'a'.repeat(5001)},b\n${'a'.repeat(5000)},${'b'.repeat(10000)}\nx,${'b'.repeat(10001)}`, 'a.csv');
  assert.deepStrictEqual(r.rejected, [{ at: 1, reason: 'too_long' }, { at: 3, reason: 'too_long' }]);
});

test('name cut never splits emoji', () => {
  const r = readDeckFile(JSON.stringify({ deck: { name: 'a'.repeat(99) + '😀', cards: [{ front: 'a', back: 'b' }] } }), 'a.json');
  assert.strictEqual(r.name, 'a'.repeat(99));
});

test('round trip and speed', () => {
  const cards = [];
  for (let i = 0; i < 5000; i++) cards.push({ front: `f"${i}\n,;`, back: 'x'.repeat(1000) });
  const q = (s) => `"${s.replace(/"/g, '""')}"`;
  const text = ['"Front","Back"', ...cards.map((c) => `${q(c.front)},${q(c.back)}`)].join('\r\n') + '\r\n';
  const t0 = Date.now();
  const r = readDeckFile(text, 'e.csv');
  assert.ok(Date.now() - t0 < 1000);
  assert.deepStrictEqual(r.cards, cards.map((c) => ({ front: c.front.trim(), back: c.back })));
  assert.strictEqual(code(() => readDeckFile(text + '"a","b"\r\n', 'e.csv')).code, 'too_many_cards');
});
