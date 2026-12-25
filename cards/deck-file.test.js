'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { readDeckFile } = require('./deck-file');

const code = (fn) => { try { fn(); } catch (e) { return e; } assert.fail('no throw'); };

test('json basic, BOM, number, rejects', () => {
  const t = '\ufeff' + JSON.stringify({ deck: { name: ' D ', description: 'x', extra: 1, cards: [
    { front: ' a ', back: 1 }, null, { front: 'a' }, { front: '', back: 'b' }, { front: 'x'.repeat(5001), back: 'b' }, { front: 'a', back: 'b' } ] } });
  const r = readDeckFile(t, 'x.json');
  assert.deepStrictEqual(r.cards, [{ front: 'a', back: '1' }, { front: 'a', back: 'b' }]);
  assert.deepStrictEqual(r.rejected, [
    { at: 2, reason: 'not_text' }, { at: 3, reason: 'not_text' }, { at: 4, reason: 'empty' }, { at: 5, reason: 'too_long' }]);
  assert.strictEqual(r.name, 'D');
  assert.strictEqual(r.description, 'x');
});

test('json errors', () => {
  assert.strictEqual(code(() => readDeckFile('nope', 'a.json')).code, 'invalid_json');
  assert.strictEqual(code(() => readDeckFile('{"deck":{"name":" ","cards":[]}}', 'a.json')).code, 'invalid_structure');
  assert.strictEqual(code(() => readDeckFile('[]', 'a.json')).code, 'invalid_structure');
  const many = JSON.stringify({ deck: { name: 'n', cards: new Array(5001).fill(null) } });
  assert.strictEqual(code(() => readDeckFile(many, 'a.json')).code, 'too_many_cards');
  const e = code(() => readDeckFile('{"deck":{"name":"n","cards":[1]}}', 'a.json'));
  assert.strictEqual(e.code, 'no_cards');
  assert.deepStrictEqual(e.rejected, [{ at: 1, reason: 'not_text' }]);
});

test('format sniffing', () => {
  assert.strictEqual(readDeckFile('{"deck":{"name":"n","cards":[{"front":"a","back":"b"}]}}', 'f.txt').name, 'n');
  assert.strictEqual(code(() => readDeckFile('[1]\n', 'f')).code, 'no_cards');
  const r = readDeckFile('{"deck":{"name":"n","cards":[{"front":"a","back":"b"}]}}', 'my_deck.csv');
  assert.strictEqual(r.name, 'my deck');
});

test('csv header, separators, quotes, lines', () => {
  let r = readDeckFile('Front;Back;x\n"a;1";"b\nc"\r\n\r\n;\n  \rq;w', 'a-b__c.csv');
  assert.strictEqual(r.name, 'a b c');
  assert.deepStrictEqual(r.cards, [{ front: 'a;1', back: 'b\nc' }, { front: 'q', back: 'w' }]);
  r = readDeckFile('a\tb\n"say ""hi"""\tz\nonly\n', 'dir/x.tsv');
  assert.deepStrictEqual(r.cards, [{ front: 'a', back: 'b' }, { front: 'say "hi"', back: 'z' }]);
  assert.deepStrictEqual(r.rejected, [{ at: 3, reason: 'empty' }]);
  r = readDeckFile('x,y\nfront,back\n', 'a.csv');
  assert.strictEqual(r.cards.length, 2);
});

test('csv line numbers after multiline cell', () => {
  const r = readDeckFile('front,back\n"a\nb",c\nd,\n', 'a.csv');
  assert.deepStrictEqual(r.rejected, [{ at: 4, reason: 'empty' }]);
});

test('names', () => {
  assert.strictEqual(readDeckFile('a,b', '.csv').name, 'Imported Deck');
  assert.strictEqual(readDeckFile('a,b', 'C:\\x\\ -_ .csv').name, 'Imported Deck');
  const n = 'a'.repeat(99) + '😀';
  assert.strictEqual(readDeckFile('a,b', n + '.csv').name, 'a'.repeat(99));
  const j = JSON.stringify({ deck: { name: n, cards: [{ front: 'a', back: 'b' }] } });
  assert.strictEqual(readDeckFile(j, 'a.json').name, 'a'.repeat(99));
});

test('no cards csv', () => {
  assert.strictEqual(code(() => readDeckFile('', 'a.csv')).code, 'no_cards');
  assert.strictEqual(code(() => readDeckFile('a,b\n'.repeat(5001), 'a.csv')).code, 'too_many_cards');
});

test('round trip and speed', () => {
  const cards = [];
  for (let i = 0; i < 5000; i++) cards.push({ front: `f"${i}\n,;`, back: 'x'.repeat(1000) });
  const q = (s) => '"' + s.replace(/"/g, '""') + '"';
  const text = ['"Front","Back"'].concat(cards.map((c) => q(c.front) + ',' + q(c.back))).join('\r\n');
  const t0 = Date.now();
  const r = readDeckFile(text, 'e.csv');
  assert.ok(Date.now() - t0 < 1000);
  assert.deepStrictEqual(r.cards, cards.map((c) => ({ front: c.front.trim(), back: c.back })));
});
