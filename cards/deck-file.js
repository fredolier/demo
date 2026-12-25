/* Reads a deck of flash cards from a JSON or CSV file's text, before anything reaches a database.
 * CommonJS, no dependency: the project's own rules for the import (see the task): the extension decides the format,
 * a BOM is dropped, a bad card is rejected with a reason while the rest of the file is kept, and a file-level problem
 * throws an Error carrying a `code`. */
'use strict';

const MAX_FRONT = 5000;
const MAX_BACK = 10000;
const MAX_CARDS = 5000;
const MAX_NAME = 100;
const IMPORTED_NAME = 'Imported Deck';

const SEGMENTER = typeof Intl === 'object' && typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
  : null;

function fail(code, message, extra) {
  const err = new Error(message);
  err.code = code;
  if (extra) Object.assign(err, extra);
  return err;
}

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Cut to `max` UTF-16 code units without splitting an emoji (a surrogate pair, a ZWJ sequence, a flag...). */
function cutName(name) {
  if (name.length <= MAX_NAME) return name;
  let out = '';
  if (SEGMENTER) {
    for (const part of SEGMENTER.segment(name)) {
      if (out.length + part.segment.length > MAX_NAME) break;
      out += part.segment;
    }
  } else {
    for (const ch of name) { // code points: a surrogate pair stays whole
      if (out.length + ch.length > MAX_NAME) break;
      out += ch;
    }
  }
  return out;
}

function splitName(fileName) {
  const value = fileName == null ? '' : String(fileName);
  const slash = Math.max(value.lastIndexOf('/'), value.lastIndexOf('\\'));
  const base = slash >= 0 ? value.slice(slash + 1) : value;
  const dot = base.lastIndexOf('.');
  if (dot > 0) return { stem: base.slice(0, dot), ext: base.slice(dot + 1).toLowerCase() };
  return { stem: base, ext: '' };
}

function csvDeckName(fileName) {
  const { stem } = splitName(fileName);
  const cleaned = stem.replace(/[-_]/g, ' ').replace(/ +/g, ' ').trim();
  return cleaned ? cutName(cleaned) : IMPORTED_NAME;
}

function sideText(value) {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  return null;
}

function readJsonDeck(parsed) {
  if (!isObject(parsed) || !isObject(parsed.deck)) {
    throw fail('invalid_structure', 'The JSON must hold a "deck" object');
  }
  const deck = parsed.deck;
  if (typeof deck.name !== 'string' || deck.name.trim() === '') {
    throw fail('invalid_structure', 'The deck needs a non-blank "name"');
  }
  if (!Array.isArray(deck.cards)) {
    throw fail('invalid_structure', 'The deck needs a "cards" array');
  }
  if (deck.cards.length > MAX_CARDS) {
    throw fail('too_many_cards', `A deck cannot hold more than ${MAX_CARDS} cards`);
  }

  const name = cutName(deck.name.trim());
  const description = typeof deck.description === 'string' ? deck.description : '';
  const cards = [];
  const rejected = [];

  for (let i = 0; i < deck.cards.length; i++) {
    const at = i + 1;
    const card = deck.cards[i];
    if (!isObject(card)) { rejected.push({ at, reason: 'not_text' }); continue; }
    const rawFront = sideText(card.front);
    const rawBack = sideText(card.back);
    if (rawFront === null || rawBack === null) { rejected.push({ at, reason: 'not_text' }); continue; }
    const front = rawFront.trim();
    const back = rawBack.trim();
    if (front === '' || back === '') { rejected.push({ at, reason: 'empty' }); continue; }
    if (front.length > MAX_FRONT || back.length > MAX_BACK) { rejected.push({ at, reason: 'too_long' }); continue; }
    cards.push({ front, back });
  }

  if (cards.length === 0) throw fail('no_cards', 'The deck holds no good card', { rejected });
  return { name, description, cards, rejected };
}

function parseJson(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    throw fail('invalid_json', 'A .json deck must hold JSON');
  }
  return readJsonDeck(parsed);
}

function isJsonObject(text) {
  try {
    return isObject(JSON.parse(text));
  } catch (err) {
    return false;
  }
}

/** The separator found most often in the first record outside quotes; comma when there is none. */
function detectSeparator(text) {
  const counts = { ',': 0, ';': 0, '\t': 0 };
  let inQuotes = false;
  let atFieldStart = true;
  let hasContent = false;
  const n = text.length;
  const pick = () => {
    let best = ',';
    let max = counts[','];
    if (counts[';'] > max) { best = ';'; max = counts[';']; }
    if (counts['\t'] > max) best = '\t';
    return best;
  };
  for (let i = 0; i < n; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { i++; hasContent = true; }
        else inQuotes = false;
      } else if (c.trim() !== '') {
        hasContent = true;
      }
      continue;
    }
    if (c === '"' && atFieldStart) { inQuotes = true; atFieldStart = false; continue; }
    if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      if (hasContent) return pick(); // a blank record says nothing about the separator
      counts[','] = 0; counts[';'] = 0; counts['\t'] = 0;
      atFieldStart = true;
      continue;
    }
    if (c === ',' || c === ';' || c === '\t') { counts[c]++; atFieldStart = true; continue; }
    if (c.trim() !== '') hasContent = true;
    atFieldStart = false;
  }
  return pick();
}

function parseCsv(text, fileName) {
  const sep = detectSeparator(text);
  const name = csvDeckName(fileName);
  const cards = [];
  const rejected = [];
  let line = 1;
  let recordStart = 1;
  let row = [];
  let field = '';
  let inQuotes = false;
  let atStart = true;
  let cardCount = 0;
  let headerDecided = false;

  function handleRecord(cells, startLine) {
    let allBlank = true;
    for (let i = 0; i < cells.length; i++) {
      if (cells[i].trim() !== '') { allBlank = false; break; }
    }
    if (allBlank) return; // blank records are skipped without a word

    if (!headerDecided) {
      headerDecided = true;
      if (cells.length >= 2 && cells[0].trim().toLowerCase() === 'front' && cells[1].trim().toLowerCase() === 'back') return;
    }

    cardCount++;
    if (cardCount > MAX_CARDS) throw fail('too_many_cards', `A deck cannot hold more than ${MAX_CARDS} cards`);

    if (cells.length < 2) { rejected.push({ at: startLine, reason: 'empty' }); return; }
    const front = cells[0].trim();
    const back = cells[1].trim();
    if (front === '' || back === '') { rejected.push({ at: startLine, reason: 'empty' }); return; }
    if (front.length > MAX_FRONT || back.length > MAX_BACK) { rejected.push({ at: startLine, reason: 'too_long' }); return; }
    cards.push({ front, back });
  }

  function endRecord() {
    row.push(field);
    const cells = row;
    row = [];
    field = '';
    atStart = true;
    handleRecord(cells, recordStart);
  }

  const n = text.length;
  for (let i = 0; i < n; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else if (c === '\r') {
        if (text[i + 1] === '\n') { field += '\r\n'; i++; }
        else field += '\r';
        line++;
      } else if (c === '\n') {
        field += '\n';
        line++;
      } else {
        field += c;
      }
      continue;
    }
    if (c === '"' && atStart) { inQuotes = true; atStart = false; continue; }
    if (c === sep) { row.push(field); field = ''; atStart = true; continue; }
    if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      line++;
      endRecord();
      recordStart = line;
      continue;
    }
    field += c;
    atStart = false;
  }
  if (!atStart || field !== '' || row.length > 0) endRecord();

  if (cards.length === 0) throw fail('no_cards', 'The deck holds no good card', { rejected });
  return { name, description: '', cards, rejected };
}

function readDeckFile(text, fileName) {
  let content = text == null ? '' : String(text);
  if (content.charCodeAt(0) === 0xFEFF) content = content.slice(1);
  const { ext } = splitName(fileName);
  if (ext === 'json') return parseJson(content);
  if (ext === 'csv') return parseCsv(content, fileName);
  if (isJsonObject(content)) return parseJson(content);
  return parseCsv(content, fileName);
}

module.exports = { readDeckFile };
