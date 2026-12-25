// Reads a file of flash cards before anything is written to a database.
// CommonJS, no dependency.
// readDeckFile(text, fileName) returns { name, description, cards: [{ front, back }], rejected: [{ at, reason }] },
// or throws an Error that carries a `code`.
'use strict';

const MAX_CARDS = 5000;
const MAX_NAME = 100;
const MAX_FRONT = 5000;
const MAX_BACK = 10000;
const DEFAULT_NAME = 'Imported Deck';
const SEPARATORS = [',', ';', '\t'];
const BOM = 0xfeff;

function codeError(code, message, extra) {
  const err = new Error(message);
  err.code = code;
  if (extra) Object.assign(err, extra);
  return err;
}

// The extension is the part after the last dot of the file's name, when the dot is not its first character.
function baseName(fileName) {
  const s = fileName === undefined || fileName === null ? '' : String(fileName);
  const cut = Math.max(s.lastIndexOf('/'), s.lastIndexOf('\\'));
  return cut >= 0 ? s.slice(cut + 1) : s;
}

function extensionOf(fileName) {
  const base = baseName(fileName);
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
}

// A name is cut to MAX_NAME code units without splitting an emoji (a surrogate pair, a joined sequence).
function cutName(s) {
  if (s.length <= MAX_NAME) return s;
  let out = '';
  let len = 0;
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    for (const { segment } of segmenter.segment(s)) {
      if (len + segment.length > MAX_NAME) break;
      out += segment;
      len += segment.length;
    }
    return out;
  }
  for (const ch of s) {
    if (len + ch.length > MAX_NAME) break;
    out += ch;
    len += ch.length;
  }
  return out;
}

// The name of a CSV deck comes from the file's name: no folder, no extension, - and _ as spaces.
function nameFromFile(fileName) {
  let base = baseName(fileName);
  const dot = base.lastIndexOf('.');
  if (dot > 0) base = base.slice(0, dot);
  const name = base.replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
  return cutName(name === '' ? DEFAULT_NAME : name);
}

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch (_err) {
    throw codeError('invalid_json', 'The file is not valid JSON.');
  }
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function fromJson(root) {
  if (!isObject(root)) throw codeError('invalid_structure', 'The file must hold a deck object.');
  const deck = root.deck;
  if (!isObject(deck)) throw codeError('invalid_structure', 'The deck must be an object.');
  if (typeof deck.name !== 'string' || deck.name.trim() === '') {
    throw codeError('invalid_structure', 'The deck must have a name that is not blank.');
  }
  if (!Array.isArray(deck.cards)) throw codeError('invalid_structure', 'The deck must have an array of cards.');
  if (deck.cards.length > MAX_CARDS) {
    throw codeError('too_many_cards', 'The deck holds more than ' + MAX_CARDS + ' cards.');
  }

  const name = cutName(deck.name.trim());
  const description = typeof deck.description === 'string' ? deck.description : '';
  const cards = [];
  const rejected = [];
  for (let i = 0; i < deck.cards.length; i++) {
    const at = i + 1;
    const raw = deck.cards[i];
    if (!isObject(raw)) { rejected.push({ at, reason: 'not_text' }); continue; }
    const frontRaw = raw.front;
    const backRaw = raw.back;
    const frontIsText = typeof frontRaw === 'string' || typeof frontRaw === 'number';
    const backIsText = typeof backRaw === 'string' || typeof backRaw === 'number';
    if (!frontIsText || !backIsText) { rejected.push({ at, reason: 'not_text' }); continue; }
    const front = (typeof frontRaw === 'number' ? String(frontRaw) : frontRaw).trim();
    const back = (typeof backRaw === 'number' ? String(backRaw) : backRaw).trim();
    if (front === '' || back === '') { rejected.push({ at, reason: 'empty' }); continue; }
    if (front.length > MAX_FRONT || back.length > MAX_BACK) { rejected.push({ at, reason: 'too_long' }); continue; }
    cards.push({ front, back });
  }
  if (cards.length === 0) {
    throw codeError('no_cards', 'The deck holds no valid card.', { rejected });
  }
  return { name, description, cards, rejected };
}

// The separator found most often in the first record, outside quotes; a comma when there is none.
function detectSeparator(text) {
  const counts = [0, 0, 0];
  const n = text.length;
  let i = 0;
  let start = true;
  while (i < n) {
    const c = text[i];
    if (c === '"' && start) {
      i++;
      while (i < n) {
        if (text[i] === '"') {
          if (text[i + 1] === '"') i += 2;
          else { i++; break; }
        } else i++;
      }
      start = false;
      continue;
    }
    if (c === '\n' || c === '\r') break;
    const idx = SEPARATORS.indexOf(c);
    if (idx >= 0) { counts[idx]++; start = true; i++; continue; }
    start = false;
    i++;
  }
  let best = 0;
  if (counts[1] > counts[best]) best = 1;
  if (counts[2] > counts[best]) best = 2;
  return SEPARATORS[best];
}

// Records of the file, each with the number of the line it starts on.
function parseCsv(text, sep) {
  const records = [];
  const n = text.length;
  let i = 0;
  let line = 1;
  while (i < n) {
    const recLine = line;
    const cells = [];
    for (;;) {
      let value;
      if (text[i] === '"') {
        i++;
        let out = '';
        let chunk = i;
        let closed = false;
        while (i < n) {
          const c = text[i];
          if (c === '"') {
            if (text[i + 1] === '"') {
              out += text.slice(chunk, i + 1);
              i += 2;
              chunk = i;
            } else {
              out += text.slice(chunk, i);
              i++;
              closed = true;
              break;
            }
          } else if (c === '\n') {
            line++;
            i++;
          } else if (c === '\r') {
            if (text[i + 1] === '\n') i += 2;
            else i++;
            line++;
          } else i++;
        }
        if (!closed) out += text.slice(chunk, i);
        value = out;
        const tail = i;
        while (i < n && text[i] !== sep && text[i] !== '\n' && text[i] !== '\r') i++;
        if (i > tail) value += text.slice(tail, i);
      } else {
        const from = i;
        while (i < n && text[i] !== sep && text[i] !== '\n' && text[i] !== '\r') i++;
        value = text.slice(from, i);
      }
      cells.push(value);
      if (i >= n) break;
      const c = text[i];
      if (c === sep) { i++; continue; }
      if (c === '\r' && text[i + 1] === '\n') i += 2;
      else i++;
      line++;
      break;
    }
    records.push({ cells, line: recLine });
  }
  return records;
}

function isBlank(cell) {
  return cell === undefined || cell.trim() === '';
}

function fromCsv(text, fileName) {
  const records = parseCsv(text, detectSeparator(text));
  let first = 0;
  if (records.length) {
    const cells = records[0].cells;
    if (cells.length >= 2 && cells[0].trim().toLowerCase() === 'front' && cells[1].trim().toLowerCase() === 'back') {
      first = 1;
    }
  }

  const kept = [];
  for (let r = first; r < records.length; r++) {
    const cells = records[r].cells;
    if (isBlank(cells[0]) && isBlank(cells[1])) continue; // a record whose cells are all blank is skipped
    kept.push(records[r]);
  }
  if (kept.length > MAX_CARDS) {
    throw codeError('too_many_cards', 'The deck holds more than ' + MAX_CARDS + ' cards.');
  }

  const name = nameFromFile(fileName);
  const cards = [];
  const rejected = [];
  for (const record of kept) {
    const at = record.line;
    const cells = record.cells;
    if (cells.length < 2) { rejected.push({ at, reason: 'empty' }); continue; }
    const front = cells[0].trim();
    const back = cells[1].trim();
    if (front === '' || back === '') { rejected.push({ at, reason: 'empty' }); continue; }
    if (front.length > MAX_FRONT || back.length > MAX_BACK) { rejected.push({ at, reason: 'too_long' }); continue; }
    cards.push({ front, back });
  }
  if (cards.length === 0) {
    throw codeError('no_cards', 'The deck holds no valid card.', { rejected });
  }
  return { name, description: '', cards, rejected };
}

function readDeckFile(text, fileName) {
  let body = text === undefined || text === null ? '' : String(text);
  if (body.charCodeAt(0) === BOM) body = body.slice(1);
  const ext = extensionOf(fileName);
  if (ext === 'json') return fromJson(parseJson(body));
  if (ext === 'csv') return fromCsv(body, fileName);
  let sniffed;
  try {
    sniffed = JSON.parse(body);
  } catch (_err) {
    sniffed = undefined; // not JSON: the file is read as CSV
  }
  if (isObject(sniffed)) return fromJson(sniffed);
  return fromCsv(body, fileName);
}

module.exports = { readDeckFile };
