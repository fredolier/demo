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
    let end = 0;
    for (const { segment, index } of new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)) {
      const stop = index + segment.length;
      if (stop > MAX_NAME) break;
      end = stop;
    }
    return s.slice(0, end);
  }
  let end = MAX_NAME;
  const c = s.charCodeAt(end - 1);
  if (c >= 0xd800 && c <= 0xdbff) end--;
  return s.slice(0, end);
}

function sideText(v) {
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'number') return String(v).trim();
  return null;
}

function judge(frontRaw, backRaw) {
  const front = sideText(frontRaw);
  const back = sideText(backRaw);
  if (front === null || back === null) return { reason: 'not_text' };
  if (front.length === 0 || back.length === 0) return { reason: 'empty' };
  if (front.length > MAX_FRONT || back.length > MAX_BACK) return { reason: 'too_long' };
  return { card: { front, back } };
}

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function finish(name, description, cards, rejected) {
  if (cards.length === 0) {
    throw fail('no_cards', 'The file has no valid card', { rejected });
  }
  return { name, description, cards, rejected };
}

function fromJson(root) {
  const deck = isPlainObject(root) ? root.deck : undefined;
  if (!isPlainObject(deck) || typeof deck.name !== 'string' || deck.name.trim() === '' || !Array.isArray(deck.cards)) {
    throw fail('invalid_structure', 'The JSON does not hold a valid deck');
  }
  if (deck.cards.length > MAX_CARDS) {
    throw fail('too_many_cards', 'Too many cards');
  }
  const cards = [];
  const rejected = [];
  deck.cards.forEach((c, i) => {
    const r = isPlainObject(c) ? judge(c.front, c.back) : { reason: 'not_text' };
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
  let blankSoFar = true;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') inQuotes = false;
      continue;
    }
    if (ch === '\n' || ch === '\r') break;
    if (ch === '"' && blankSoFar) { inQuotes = true; blankSoFar = false; continue; }
    if (ch in counts) { counts[ch]++; blankSoFar = true; continue; }
    if (ch !== ' ') blankSoFar = false;
  }
  let best = ',';
  for (const s of [';', '\t']) if (counts[s] > counts[best]) best = s;
  return counts[best] === 0 ? ',' : best;
}

// Returns records: { line, cells }
function parseCsv(text, sep) {
  const records = [];
  const n = text.length;
  let i = 0;
  let line = 1;
  while (i < n) {
    const startLine = line;
    const cells = [];
    let cell = '';
    let quoted = false; // current cell was quoted
    let blank = true; // unquoted content so far is whitespace only
    for (;;) {
      if (i >= n) { cells.push(cell); break; }
      const ch = text[i];
      if (ch === '"' && blank && !quoted) {
        quoted = true;
        cell = '';
        i++;
        for (;;) {
          const j = text.indexOf('"', i);
          const stop = j < 0 ? n : j;
          const chunk = text.slice(i, stop);
          for (let k = 0; k < chunk.length; k++) {
            const c = chunk.charCodeAt(k);
            if (c === 10) line++;
            else if (c === 13) { if (chunk.charCodeAt(k + 1) !== 10) line++; }
          }
          cell += chunk;
          if (j < 0) { i = n; break; }
          if (text[j + 1] === '"') { cell += '"'; i = j + 2; continue; }
          i = j + 1;
          break;
        }
        blank = false;
        continue;
      }
      if (ch === sep) { cells.push(cell); cell = ''; quoted = false; blank = true; i++; continue; }
      if (ch === '\n' || ch === '\r') {
        cells.push(cell);
        i += ch === '\r' && text[i + 1] === '\n' ? 2 : 1;
        line++;
        break;
      }
      cell += ch;
      if (ch !== ' ' && ch !== '\t') blank = false;
      i++;
    }
    records.push({ line: startLine, cells });
  }
  return records;
}

function csvName(fileName) {
  let base = String(fileName == null ? '' : fileName);
  base = base.slice(Math.max(base.lastIndexOf('/'), base.lastIndexOf('\\')) + 1);
  const dot = base.lastIndexOf('.');
  if (dot >= 0) base = base.slice(0, dot);
  base = base.replace(/[-_]/g, ' ').replace(/ {2,}/g, ' ').trim();
  return base === '' ? 'Imported Deck' : cutName(base);
}

function fromCsv(text, fileName) {
  const records = parseCsv(text, detectSeparator(text));
  let start = 0;
  if (records.length) {
    const c = records[0].cells;
    if (c.length >= 2 && c[0].trim().toLowerCase() === 'front' && c[1].trim().toLowerCase() === 'back') start = 1;
  }
  const cards = [];
  const rejected = [];
  let seen = 0;
  for (let k = start; k < records.length; k++) {
    const { line, cells } = records[k];
    if (cells.every((c) => c.trim() === '')) continue;
    if (++seen > MAX_CARDS) throw fail('too_many_cards', 'Too many cards');
    const r = cells.length < 2 ? { reason: 'empty' } : judge(cells[0], cells[1]);
    if (r.card) cards.push(r.card);
    else rejected.push({ at: line, reason: r.reason });
  }
  return finish(csvName(fileName), '', cards, rejected);
}

function readDeckFile(text, fileName) {
  text = String(text);
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const base = String(fileName == null ? '' : fileName).split(/[\\/]/).pop();
  const dot = base.lastIndexOf('.');
  const ext = dot >= 0 ? base.slice(dot).toLowerCase() : '';

  if (ext === '.json') {
    let root;
    try {
      root = JSON.parse(text);
    } catch (e) {
      throw fail('invalid_json', 'The file is not valid JSON');
    }
    return fromJson(root);
  }
  if (ext === '.csv') return fromCsv(text, fileName);
  let root;
  try {
    root = JSON.parse(text);
  } catch (e) {
    return fromCsv(text, fileName);
  }
  return isPlainObject(root) ? fromJson(root) : fromCsv(text, fileName);
}

module.exports = { readDeckFile };
