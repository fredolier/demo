'use strict';

// Reads a flash-card deck file (JSON or CSV) before anything is written to a database.

const MAX_CARDS = 5000;
const MAX_FRONT = 5000;
const MAX_BACK = 10000;
const MAX_NAME = 100;

function fail(code, extra) {
  const err = new Error(code);
  err.code = code;
  if (extra) Object.assign(err, extra);
  return err;
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function basename(fileName) {
  const s = fileName == null ? '' : String(fileName);
  const i = Math.max(s.lastIndexOf('/'), s.lastIndexOf('\\'));
  return i >= 0 ? s.slice(i + 1) : s;
}

function splitExtension(base) {
  const i = base.lastIndexOf('.');
  if (i < 0) return { stem: base, ext: '' };
  return { stem: base.slice(0, i), ext: base.slice(i) };
}

function cutName(name, max) {
  if (name.length <= max) return name;
  let end = max;
  const last = name.charCodeAt(end - 1);
  const next = name.charCodeAt(end);
  const high = last >= 0xD800 && last <= 0xDBFF;
  const low = next >= 0xDC00 && next <= 0xDFFF;
  if (high && low) end -= 1;
  return name.slice(0, end);
}

function csvDeckName(fileName) {
  const { stem } = splitExtension(basename(fileName));
  let name = stem.replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!name) name = 'Imported Deck';
  return cutName(name, MAX_NAME);
}

function looksLikeJsonObject(text) {
  try {
    return isObject(JSON.parse(text));
  } catch {
    return false;
  }
}

function readJson(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw fail('invalid_json');
  }
  if (!isObject(parsed)) throw fail('invalid_structure');
  const deck = parsed.deck;
  if (!isObject(deck)) throw fail('invalid_structure');
  if (typeof deck.name !== 'string' || deck.name.trim() === '') throw fail('invalid_structure');
  if (!Array.isArray(deck.cards)) throw fail('invalid_structure');
  const description = typeof deck.description === 'string' ? deck.description : '';
  const rawCards = deck.cards;
  if (rawCards.length > MAX_CARDS) throw fail('too_many_cards');

  const cards = [];
  const rejected = [];
  for (let i = 0; i < rawCards.length; i++) {
    const card = rawCards[i];
    const at = i + 1;
    if (!isObject(card)) {
      rejected.push({ at, reason: 'not_text' });
      continue;
    }
    const rawFront = card.front;
    const rawBack = card.back;
    const frontOk = typeof rawFront === 'string' || typeof rawFront === 'number';
    const backOk = typeof rawBack === 'string' || typeof rawBack === 'number';
    if (!frontOk || !backOk) {
      rejected.push({ at, reason: 'not_text' });
      continue;
    }
    const front = String(rawFront).trim();
    const back = String(rawBack).trim();
    if (front === '' || back === '') {
      rejected.push({ at, reason: 'empty' });
      continue;
    }
    if (front.length > MAX_FRONT || back.length > MAX_BACK) {
      rejected.push({ at, reason: 'too_long' });
      continue;
    }
    cards.push({ front, back });
  }

  if (!cards.length) throw fail('no_cards', { rejected });
  return {
    name: cutName(deck.name.trim(), MAX_NAME),
    description,
    cards,
    rejected,
  };
}

function detectCsvSeparator(text) {
  const counts = [0, 0, 0]; // comma, semicolon, tab
  const n = text.length;
  let i = 0;
  let inQuotes = false;
  let fieldStart = true;
  while (i < n) {
    const c = text.charCodeAt(i);
    if (inQuotes) {
      if (c === 34) {
        if (i + 1 < n && text.charCodeAt(i + 1) === 34) i += 2;
        else { inQuotes = false; i += 1; }
      } else {
        i += 1;
      }
      continue;
    }
    if (c === 34 && fieldStart) {
      inQuotes = true;
      fieldStart = false;
      i += 1;
      continue;
    }
    if (c === 44 || c === 59 || c === 9) {
      if (c === 44) counts[0] += 1;
      else if (c === 59) counts[1] += 1;
      else counts[2] += 1;
      fieldStart = true;
      i += 1;
      continue;
    }
    if (c === 10 || c === 13) break;
    fieldStart = false;
    i += 1;
  }
  let best = ',';
  let bestCount = counts[0];
  if (counts[1] > bestCount) { best = ';'; bestCount = counts[1]; }
  if (counts[2] > bestCount) { best = '\t'; }
  return best;
}

function parseCsv(text, sep, onRecord) {
  const n = text.length;
  const sepCode = sep.charCodeAt(0);
  let i = 0;
  let line = 1;
  while (i < n) {
    const recordLine = line;
    const row = [];
    let field = '';
    for (;;) {
      if (i < n && text.charCodeAt(i) === 34) {
        i += 1;
        let chunkStart = i;
        while (i < n) {
          const c = text.charCodeAt(i);
          if (c === 34) {
            field += text.slice(chunkStart, i);
            if (i + 1 < n && text.charCodeAt(i + 1) === 34) {
              field += '"';
              i += 2;
              chunkStart = i;
            } else {
              i += 1;
              chunkStart = i;
              break;
            }
          } else if (c === 10) {
            i += 1;
            line += 1;
          } else if (c === 13) {
            i += (i + 1 < n && text.charCodeAt(i + 1) === 10) ? 2 : 1;
            line += 1;
          } else {
            i += 1;
          }
        }
        if (i >= n && chunkStart < n) field += text.slice(chunkStart, n);
      }
      const chunkStart = i;
      while (i < n) {
        const c = text.charCodeAt(i);
        if (c === sepCode || c === 10 || c === 13) break;
        i += 1;
      }
      if (i > chunkStart) field += text.slice(chunkStart, i);
      if (i >= n) {
        row.push(field);
        onRecord(row, recordLine);
        return;
      }
      const c = text.charCodeAt(i);
      if (c === sepCode) {
        row.push(field);
        field = '';
        i += 1;
        continue;
      }
      if (c === 13 && i + 1 < n && text.charCodeAt(i + 1) === 10) i += 2;
      else i += 1;
      row.push(field);
      onRecord(row, recordLine);
      line += 1;
      break;
    }
  }
}

function isHeader(row) {
  if (row.length < 2) return false;
  return row[0].trim().toLowerCase() === 'front' && row[1].trim().toLowerCase() === 'back';
}

function readCsv(text, fileName) {
  const sep = detectCsvSeparator(text);
  const cards = [];
  const rejected = [];
  let first = true;
  let cardCount = 0;

  parseCsv(text, sep, (row, line) => {
    if (first) {
      first = false;
      if (isHeader(row)) return;
    }
    let allBlank = true;
    for (let i = 0; i < row.length; i++) {
      if (row[i].trim() !== '') { allBlank = false; break; }
    }
    if (allBlank) return;
    cardCount += 1;
    if (cardCount > MAX_CARDS) throw fail('too_many_cards');
    if (row.length < 2) {
      rejected.push({ at: line, reason: 'empty' });
      return;
    }
    const front = row[0].trim();
    const back = row[1].trim();
    if (front === '' || back === '') {
      rejected.push({ at: line, reason: 'empty' });
      return;
    }
    if (front.length > MAX_FRONT || back.length > MAX_BACK) {
      rejected.push({ at: line, reason: 'too_long' });
      return;
    }
    cards.push({ front, back });
  });

  if (!cards.length) throw fail('no_cards', { rejected });
  return {
    name: csvDeckName(fileName),
    description: '',
    cards,
    rejected,
  };
}

function readDeckFile(text, fileName) {
  let s = typeof text === 'string' ? text : (text == null ? '' : String(text));
  if (s.charCodeAt(0) === 0xFEFF) s = s.slice(1);

  const base = basename(fileName);
  const { ext } = splitExtension(base);
  const lowerExt = ext.toLowerCase();
  let format;
  if (lowerExt === '.json') format = 'json';
  else if (lowerExt === '.csv') format = 'csv';
  else format = looksLikeJsonObject(s) ? 'json' : 'csv';

  return format === 'json' ? readJson(s) : readCsv(s, base);
}

module.exports = readDeckFile;
module.exports.readDeckFile = readDeckFile;
