'use strict';

const MAX_CARDS = 5000;
const MAX_FRONT = 5000;
const MAX_BACK = 10000;
const MAX_NAME = 100;

function fail(code, message, extra) {
  const err = new Error(message);
  err.code = code;
  if (extra) Object.assign(err, extra);
  return err;
}

function cutName(s) {
  s = s.trim();
  if (s.length <= MAX_NAME) return s;
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    let out = '';
    for (const { segment } of new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)) {
      if (out.length + segment.length > MAX_NAME) break;
      out += segment;
    }
    return out;
  }
  let end = MAX_NAME;
  const c = s.charCodeAt(end - 1);
  if (c >= 0xd800 && c <= 0xdbff) end--;
  return s.slice(0, end);
}

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function sideText(v) {
  if (typeof v === 'string') return v;
  if (typeof v === 'number') return String(v);
  return null;
}

// Returns { card } or { reason }.
function checkCard(front, back) {
  const f = sideText(front);
  const b = sideText(back);
  if (f === null || b === null) return { reason: 'not_text' };
  const ft = f.trim();
  const bt = b.trim();
  if (ft.length === 0 || bt.length === 0) return { reason: 'empty' };
  if (ft.length > MAX_FRONT || bt.length > MAX_BACK) return { reason: 'too_long' };
  return { card: { front: ft, back: bt } };
}

function finish(name, description, cards, rejected) {
  if (cards.length === 0) {
    throw fail('no_cards', 'The file holds no valid card', { rejected });
  }
  return { name, description, cards, rejected };
}

function fromJsonValue(data) {
  const deck = isPlainObject(data) ? data.deck : undefined;
  if (!isPlainObject(deck) || typeof deck.name !== 'string' || deck.name.trim() === '' ||
      !Array.isArray(deck.cards)) {
    throw fail('invalid_structure', 'The JSON does not hold a valid deck');
  }
  if (deck.cards.length > MAX_CARDS) {
    throw fail('too_many_cards', 'Too many cards');
  }
  const cards = [];
  const rejected = [];
  deck.cards.forEach((c, i) => {
    const r = isPlainObject(c) ? checkCard(c.front, c.back) : { reason: 'not_text' };
    if (r.card) cards.push(r.card);
    else rejected.push({ at: i + 1, reason: r.reason });
  });
  return finish(
    cutName(deck.name),
    typeof deck.description === 'string' ? deck.description : '',
    cards,
    rejected
  );
}

function detectSeparator(text) {
  const counts = { ',': 0, ';': 0, '\t': 0 };
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes) {
      if (ch === '\n' || ch === '\r') break;
      if (ch in counts) counts[ch]++;
    }
  }
  let best = ',';
  let max = 0;
  for (const s of [',', ';', '\t']) {
    if (counts[s] > max) { max = counts[s]; best = s; }
  }
  return best;
}

function countBreaks(text, a, b) {
  let c = 0;
  for (let i = a; i < b; i++) {
    const ch = text.charCodeAt(i);
    if (ch === 10) c++;
    else if (ch === 13) {
      if (text.charCodeAt(i + 1) === 10 && i + 1 < b) i++;
      c++;
    }
  }
  return c;
}

// Returns [{ line, cells }]
function parseCsv(text, sep) {
  const records = [];
  const n = text.length;
  let i = 0;
  let line = 1;
  while (i < n) {
    const recStart = i;
    const cells = [];
    for (;;) {
      let cell = '';
      if (text[i] === '"') {
        i++;
        for (;;) {
          const q = text.indexOf('"', i);
          if (q === -1) { cell += text.slice(i); i = n; break; }
          cell += text.slice(i, q);
          if (text[q + 1] === '"') { cell += '"'; i = q + 2; }
          else { i = q + 1; break; }
        }
      }
      const from = i;
      while (i < n) {
        const ch = text[i];
        if (ch === sep || ch === '\n' || ch === '\r') break;
        i++;
      }
      cell += text.slice(from, i);
      cells.push(cell);
      if (i >= n) break;
      if (text[i] === sep) {
        i++;
        if (i >= n) { cells.push(''); break; }
        continue;
      }
      if (text[i] === '\r' && text[i + 1] === '\n') i++;
      i++;
      break;
    }
    records.push({ line, cells });
    line += countBreaks(text, recStart, i);
  }
  return records;
}

function deckNameFromFile(fileName) {
  let base = String(fileName == null ? '' : fileName).split(/[\\/]/).pop();
  const dot = base.lastIndexOf('.');
  if (dot !== -1) base = base.slice(0, dot);
  const name = cutName(base.replace(/[-_]/g, ' ').replace(/ {2,}/g, ' '));
  return name || 'Imported Deck';
}

function fromCsv(text, fileName) {
  const records = parseCsv(text, detectSeparator(text));
  let start = 0;
  if (records.length > 0) {
    const c = records[0].cells;
    if (c.length >= 2 && c[0].trim().toLowerCase() === 'front' && c[1].trim().toLowerCase() === 'back') {
      start = 1;
    }
  }
  const cards = [];
  const rejected = [];
  let count = 0;
  for (let k = start; k < records.length; k++) {
    const { line, cells } = records[k];
    if (cells.every((c) => c.trim() === '')) continue;
    if (++count > MAX_CARDS) throw fail('too_many_cards', 'Too many cards');
    const r = cells.length < 2 ? { reason: 'empty' } : checkCard(cells[0], cells[1]);
    if (r.card) cards.push(r.card);
    else rejected.push({ at: line, reason: r.reason });
  }
  return finish(deckNameFromFile(fileName), '', cards, rejected);
}

function readDeckFile(text, fileName) {
  text = String(text);
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const m = /\.([^.\\/]*)$/.exec(String(fileName == null ? '' : fileName));
  const ext = m ? m[1].toLowerCase() : '';
  if (ext === 'json') {
    let data;
    try { data = JSON.parse(text); } catch (e) { throw fail('invalid_json', 'Invalid JSON'); }
    return fromJsonValue(data);
  }
  if (ext !== 'csv') {
    let data;
    try { data = JSON.parse(text); } catch (e) { data = undefined; }
    if (isPlainObject(data)) return fromJsonValue(data);
  }
  return fromCsv(text, fileName);
}

module.exports = { readDeckFile };
