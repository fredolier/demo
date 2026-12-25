'use strict';

const MAX_CARDS = 5000;
const MAX_NAME = 100;
const MAX_FRONT = 5000;
const MAX_BACK = 10000;

function error(code, message, rejected) {
  const result = new Error(message);
  result.code = code;
  if (rejected !== undefined) result.rejected = rejected;
  return result;
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Cut on a grapheme boundary so that neither a surrogate pair nor a ZWJ emoji is split. */
function cleanName(name) {
  const text = name.trim();
  if (text.length <= MAX_NAME) return text;
  let result = '';
  let length = 0;
  const append = part => {
    if (length + part.length > MAX_NAME) return false;
    result += part;
    length += part.length;
    return true;
  };
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    const segments = new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text);
    for (const { segment } of segments) if (!append(segment)) break;
  } else {
    for (const part of text) if (!append(part)) break;
  }
  return result;
}

function fileParts(fileName) {
  const base = String(fileName ?? '').split(/[\\/]/).pop();
  const dot = base.lastIndexOf('.');
  return {
    name: dot < 0 ? base : base.slice(0, dot),
    extension: dot < 0 ? '' : base.slice(dot).toLowerCase(),
  };
}

function csvName(fileName) {
  const part = fileParts(fileName).name;
  const name = part.replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
  return cleanName(name || 'Imported Deck');
}

function readJson(value) {
  if (!isObject(value) || !isObject(value.deck)) {
    throw error('invalid_structure', 'The JSON file does not contain a deck object');
  }
  const deck = value.deck;
  if (typeof deck.name !== 'string' || !deck.name.trim() || !Array.isArray(deck.cards)) {
    throw error('invalid_structure', 'The deck needs a non-blank name and a cards array');
  }
  if (deck.cards.length > MAX_CARDS) {
    throw error('too_many_cards', `A deck cannot contain more than ${MAX_CARDS} cards`);
  }

  const cards = [];
  const rejected = [];
  for (let index = 0; index < deck.cards.length; index++) {
    const card = deck.cards[index];
    const at = index + 1;
    if (!isObject(card) || !['string', 'number'].includes(typeof card.front) || !['string', 'number'].includes(typeof card.back)) {
      rejected.push({ at, reason: 'not_text' });
      continue;
    }
    const front = String(card.front).trim();
    const back = String(card.back).trim();
    if (!front || !back) {
      rejected.push({ at, reason: 'empty' });
      continue;
    }
    if (front.length > MAX_FRONT || back.length > MAX_BACK) {
      rejected.push({ at, reason: 'too_long' });
      continue;
    }
    cards.push({ front, back });
  }
  if (!cards.length) throw error('no_cards', 'The deck has no valid card', rejected);
  return {
    name: cleanName(deck.name),
    description: typeof deck.description === 'string' ? deck.description : '',
    cards,
    rejected,
  };
}

/** Count only separators in the first record, ignoring quoted cells. */
function detectSeparator(text) {
  const counts = new Map([ [',', 0], [';', 0], ['\t', 0] ]);
  let quoted = false;
  let cellStart = true;
  for (let index = 0; index < text.length;) {
    const char = text[index];
    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') index += 2;
        else { quoted = false; index++; }
      } else index++;
      continue;
    }
    if (char === '"' && cellStart) {
      quoted = true;
      cellStart = false;
      index++;
      continue;
    }
    if (char === '\n' || char === '\r') break;
    if (counts.has(char)) {
      counts.set(char, counts.get(char) + 1);
      cellStart = true;
    } else cellStart = false;
    index++;
  }
  let best = ',';
  for (const separator of [';', '\t']) {
    if (counts.get(separator) > counts.get(best)) best = separator;
  }
  return best;
}

/** Parse records and report the physical line on which each one starts. */
function parseCsv(text, separator, onRecord) {
  let record = [];
  let field = '';
  let quoted = false;
  let cellStart = true;
  let touched = false;
  let line = 1;
  let recordLine = 1;

  for (let index = 0; index < text.length;) {
    const char = text[index];
    if (quoted) {
      touched = true;
      if (char === '"') {
        if (text[index + 1] === '"') { field += '"'; index += 2; }
        else { quoted = false; index++; }
      } else if (char === '\r' || char === '\n') {
        if (char === '\r' && text[index + 1] === '\n') { field += '\r\n'; index += 2; }
        else { field += char; index++; }
        line++;
      } else { field += char; index++; }
      continue;
    }
    if (char === '"' && cellStart) {
      quoted = true;
      cellStart = false;
      touched = true;
      index++;
      continue;
    }
    if (char === separator) {
      record.push(field);
      field = '';
      cellStart = true;
      touched = true;
      index++;
      continue;
    }
    if (char === '\n' || char === '\r') {
      record.push(field);
      onRecord(record, recordLine);
      record = [];
      field = '';
      cellStart = true;
      touched = false;
      if (char === '\r' && text[index + 1] === '\n') index += 2;
      else index++;
      line++;
      recordLine = line;
      continue;
    }
    field += char;
    cellStart = false;
    touched = true;
    index++;
  }
  if (touched || field || record.length) {
    record.push(field);
    onRecord(record, recordLine);
  }
}

function readCsv(text, fileName) {
  const cards = [];
  const rejected = [];
  let first = true;
  let count = 0;

  parseCsv(text, detectSeparator(text), (record, at) => {
    if (first) {
      first = false;
      if (record.length >= 2 && record[0].toLowerCase() === 'front' && record[1].toLowerCase() === 'back') return;
    }
    if (record.every(cell => !cell.trim())) return;
    count++;
    if (count > MAX_CARDS) throw error('too_many_cards', `A deck cannot contain more than ${MAX_CARDS} cards`);

    if (record.length === 1) {
      rejected.push({ at, reason: 'empty' });
      return;
    }
    const front = record[0].trim();
    const back = record[1].trim();
    if (!front || !back) {
      rejected.push({ at, reason: 'empty' });
      return;
    }
    if (front.length > MAX_FRONT || back.length > MAX_BACK) {
      rejected.push({ at, reason: 'too_long' });
      return;
    }
    cards.push({ front, back });
  });

  if (!cards.length) throw error('no_cards', 'The deck has no valid card', rejected);
  return { name: csvName(fileName), description: '', cards, rejected };
}

function readDeckFile(text, fileName) {
  text = String(text ?? '');
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  const { extension } = fileParts(fileName);

  if (extension === '.csv') return readCsv(text, fileName);
  if (extension === '.json') {
    let value;
    try { value = JSON.parse(text); }
    catch { throw error('invalid_json', 'The JSON file cannot be parsed'); }
    return readJson(value);
  }

  let value;
  try { value = JSON.parse(text); }
  catch {
    // An unknown extension falls back to CSV when the text is not JSON.
    return readCsv(text, fileName);
  }
  if (isObject(value)) return readJson(value);
  return readCsv(text, fileName);
}

module.exports = { readDeckFile };
