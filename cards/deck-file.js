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
  let out = '';
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    for (const { segment } of new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)) {
      if (out.length + segment.length > MAX_NAME) break;
      out += segment;
    }
  } else {
    for (const ch of s) {
      if (out.length + ch.length > MAX_NAME) break;
      out += ch;
    }
  }
  return out.trimEnd();
}

function isObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

// Parses records; each is { cells, line }. Stops after the first record if onlyFirst.
function parseCsv(text, sep, onlyFirst) {
  const records = [];
  const n = text.length;
  let i = 0;
  let line = 1;
  while (i < n) {
    const startLine = line;
    const cells = [];
    for (;;) {
      let cell = '';
      if (text[i] === '"') {
        i++;
        for (;;) {
          const q = text.indexOf('"', i);
          if (q === -1) {
            cell += text.slice(i);
            i = n;
            break;
          }
          cell += text.slice(i, q);
          if (text[q + 1] === '"') {
            cell += '"';
            i = q + 2;
          } else {
            i = q + 1;
            break;
          }
        }
        // anything after the closing quote, up to the separator, is kept as is
        const s = i;
        while (i < n && text[i] !== sep && text[i] !== '\n' && text[i] !== '\r') i++;
        cell += text.slice(s, i);
      } else {
        const s = i;
        while (i < n && text[i] !== sep && text[i] !== '\n' && text[i] !== '\r') i++;
        cell = text.slice(s, i);
      }
      cells.push(cell);
      if (i < n && text[i] === sep) {
        i++;
        continue;
      }
      break;
    }
    // here: end of text or a line break
    if (i < n) {
      if (text[i] === '\r' && text[i + 1] === '\n') i += 2;
      else i++;
    }
    // count line breaks consumed inside the record, including quoted ones
    records.push({ cells, line: startLine });
    // recompute the line: count breaks in what was consumed for this record
    line = startLine + countBreaks(text, records.length === 1 ? 0 : prevEnd, i);
    prevEnd = i;
    if (onlyFirst) break;
  }
  return records;
}
let prevEnd = 0;

function countBreaks(text, from, to) {
  let c = 0;
  for (let k = from; k < to; k++) {
    const ch = text.charCodeAt(k);
    if (ch === 10) c++;
    else if (ch === 13) {
      if (text.charCodeAt(k + 1) === 10) k++;
      c++;
    }
  }
  return c;
}

function detectSep(text) {
  let best = ',';
  let bestCount = 0;
  for (const sep of [',', ';', '\t']) {
    prevEnd = 0;
    const rec = parseCsv(text, sep, true)[0];
    const count = rec ? rec.cells.length - 1 : 0;
    if (count > bestCount) {
      best = sep;
      bestCount = count;
    }
  }
  return best;
}

function checkCard(rawFront, rawBack, present) {
  const toText = (v) => (typeof v === 'string' ? v : typeof v === 'number' && isFinite(v) ? String(v) : null);
  if (!present) return { reason: 'not_text' };
  const f = toText(rawFront);
  const b = toText(rawBack);
  if (f === null || b === null) return { reason: 'not_text' };
  const front = f.trim();
  const back = b.trim();
  if (front.length === 0 || back.length === 0) return { reason: 'empty' };
  if (front.length > MAX_FRONT || back.length > MAX_BACK) return { reason: 'too_long' };
  return { card: { front, back } };
}

function finish(name, description, cards, rejected) {
  if (cards.length === 0) {
    throw fail('no_cards', 'The file holds no good card', { rejected });
  }
  return { name, description, cards, rejected };
}

function readJson(parsed) {
  const deck = isObject(parsed) ? parsed.deck : undefined;
  if (!isObject(deck)) throw fail('invalid_structure', 'Missing "deck" object');
  if (typeof deck.name !== 'string' || deck.name.trim() === '') {
    throw fail('invalid_structure', 'Deck name must be a non-blank string');
  }
  if (!Array.isArray(deck.cards)) throw fail('invalid_structure', 'Deck cards must be an array');
  if (deck.cards.length > MAX_CARDS) throw fail('too_many_cards', 'Too many cards');
  const cards = [];
  const rejected = [];
  deck.cards.forEach((c, idx) => {
    const r = isObject(c) ? checkCard(c.front, c.back, true) : { reason: 'not_text' };
    if (r.card) cards.push(r.card);
    else rejected.push({ at: idx + 1, reason: r.reason });
  });
  const description = typeof deck.description === 'string' ? deck.description : '';
  return finish(cutName(deck.name), description, cards, rejected);
}

function csvName(fileName) {
  let base = String(fileName == null ? '' : fileName).split(/[\\/]/).pop();
  const dot = base.lastIndexOf('.');
  if (dot !== -1) base = base.slice(0, dot);
  const name = cutName(base.replace(/[-_]/g, ' ').replace(/ {2,}/g, ' '));
  return name || 'Imported Deck';
}

function readCsv(text, fileName) {
  const sep = detectSep(text);
  prevEnd = 0;
  let records = parseCsv(text, sep, false);
  const isBlank = (r) => r.cells.every((c) => c.trim() === '');
  const first = records[0];
  if (
    first &&
    first.cells.length >= 2 &&
    first.cells[0].trim().toLowerCase() === 'front' &&
    first.cells[1].trim().toLowerCase() === 'back'
  ) {
    records = records.slice(1);
  }
  records = records.filter((r) => !isBlank(r));
  if (records.length > MAX_CARDS) throw fail('too_many_cards', 'Too many cards');
  const cards = [];
  const rejected = [];
  for (const r of records) {
    const res =
      r.cells.length < 2 ? { reason: 'empty' } : checkCard(r.cells[0], r.cells[1], true);
    if (res.card) cards.push(res.card);
    else rejected.push({ at: r.line, reason: res.reason });
  }
  return finish(csvName(fileName), '', cards, rejected);
}

function readDeckFile(text, fileName) {
  text = String(text);
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const base = String(fileName == null ? '' : fileName).split(/[\\/]/).pop().toLowerCase();
  let kind;
  if (base.endsWith('.json')) kind = 'json';
  else if (base.endsWith('.csv')) kind = 'csv';
  let parsed;
  if (kind === 'json') {
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      throw fail('invalid_json', 'The file is not valid JSON');
    }
    return readJson(parsed);
  }
  if (!kind) {
    try {
      parsed = JSON.parse(text);
      if (isObject(parsed)) return readJson(parsed);
    } catch (e) {
      // not JSON: CSV
    }
  }
  return readCsv(text, fileName);
}

module.exports = { readDeckFile };
