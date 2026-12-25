'use strict';

const MAX_CARDS = 5000;
const MAX_FRONT = 5000;
const MAX_BACK = 10000;
const MAX_NAME = 100;

function errorWithCode(code, message, rejected) {
  const error = new Error(message);
  error.code = code;
  if (rejected !== undefined) error.rejected = rejected;
  return error;
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function cleanName(name) {
  const trimmed = name.trim();
  if (trimmed.length <= MAX_NAME) return trimmed;
  let end = MAX_NAME;
  const last = trimmed.charCodeAt(end - 1);
  const next = trimmed.charCodeAt(end);
  if (last >= 0xD800 && last <= 0xDBFF && next >= 0xDC00 && next <= 0xDFFF) end--;
  return trimmed.slice(0, end);
}

function csvName(fileName) {
  const base = String(fileName ?? '').split(/[\\/]/).pop();
  const dot = base.lastIndexOf('.');
  const withoutExtension = dot === -1 ? base : base.slice(0, dot);
  const name = withoutExtension.replace(/[-_]/g, ' ').replace(/ +/g, ' ').trim();
  return cleanName(name || 'Imported Deck');
}

function readJsonDeck(value) {
  if (!isObject(value) || !isObject(value.deck)) {
    throw errorWithCode('invalid_structure', 'The JSON file does not contain a deck object.');
  }
  const deck = value.deck;
  if (typeof deck.name !== 'string' || deck.name.trim() === '' || !Array.isArray(deck.cards)) {
    throw errorWithCode('invalid_structure', 'The deck needs a non-blank name and a cards array.');
  }
  if (deck.cards.length > MAX_CARDS) {
    throw errorWithCode('too_many_cards', 'A deck cannot contain more than 5,000 cards.');
  }

  const cards = [];
  const rejected = [];
  for (let index = 0; index < deck.cards.length; index++) {
    const card = deck.cards[index];
    const at = index + 1;
    let reason = '';
    let front;
    let back;

    if (!isObject(card)) {
      reason = 'not_text';
    } else if (!['string', 'number'].includes(typeof card.front) ||
               !['string', 'number'].includes(typeof card.back)) {
      reason = 'not_text';
    } else {
      front = String(card.front).trim();
      back = String(card.back).trim();
      if (front === '' || back === '') reason = 'empty';
      else if (front.length > MAX_FRONT || back.length > MAX_BACK) reason = 'too_long';
    }

    if (reason) rejected.push({ at, reason });
    else cards.push({ front, back });
  }

  if (cards.length === 0) {
    throw errorWithCode('no_cards', 'The deck contains no valid card.', rejected);
  }
  return {
    name: cleanName(deck.name),
    description: typeof deck.description === 'string' ? deck.description : '',
    cards,
    rejected
  };
}

function detectSeparator(text) {
  const counts = new Map([ [',', 0], [';', 0], ['\t', 0] ]);
  let quoted = false;
  let cellStart = true;

  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (quoted) {
      if (character === '"') {
        if (text[index + 1] === '"') index++;
        else quoted = false;
      }
      continue;
    }
    if (character === '"' && cellStart) {
      quoted = true;
      cellStart = false;
    } else if (counts.has(character)) {
      counts.set(character, counts.get(character) + 1);
      cellStart = true;
    } else if (character === '\n' || character === '\r') {
      break;
    } else {
      cellStart = false;
    }
  }

  let separator = ',';
  let most = counts.get(separator);
  for (const candidate of [';', '\t']) {
    if (counts.get(candidate) > most) {
      separator = candidate;
      most = counts.get(candidate);
    }
  }
  return separator;
}

const CSV_SPECIAL = {
  ',': /["\r\n,]/g,
  ';': /["\r\n;]/g,
  '\t': /["\r\n\t]/g
};

function parseCsvRecords(text, separator) {
  const records = [];
  const special = CSV_SPECIAL[separator];
  let cells = [];
  let cell = '';
  let quoted = false;
  let cellStart = true;
  let touched = false;
  let line = 1;
  let recordLine = 1;
  let position = 0;
  let match;

  special.lastIndex = 0;
  while ((match = special.exec(text)) !== null) {
    const index = match.index;
    if (index > position) {
      cell += text.slice(position, index);
      cellStart = false;
      touched = true;
    }
    const character = text[index];
    let next = index + 1;

    if (quoted) {
      if (character === '"') {
        if (text[index + 1] === '"') {
          cell += '"';
          next = index + 2;
        } else {
          quoted = false;
        }
      } else if (character === '\r' || character === '\n') {
        if (character === '\r' && text[index + 1] === '\n') {
          cell += '\r\n';
          next = index + 2;
        } else {
          cell += character;
        }
        line++;
      } else {
        cell += character;
      }
    } else if (character === '"' && cellStart) {
      quoted = true;
      cellStart = false;
      touched = true;
    } else if (character === separator) {
      cells.push(cell);
      cell = '';
      cellStart = true;
      touched = true;
    } else if (character === '\n' || character === '\r') {
      cells.push(cell);
      records.push({ cells, line: recordLine });
      cells = [];
      cell = '';
      cellStart = true;
      touched = false;
      if (character === '\r' && text[index + 1] === '\n') next = index + 2;
      line++;
      recordLine = line;
    } else {
      cell += character;
      cellStart = false;
      touched = true;
    }
    position = next;
    special.lastIndex = next;
  }

  if (position < text.length) {
    cell += text.slice(position);
    cellStart = false;
    touched = true;
  }
  if (touched || cell !== '' || cells.length > 0) {
    cells.push(cell);
    records.push({ cells, line: recordLine });
  }
  return records;
}

function readCsvDeck(text, fileName) {
  const records = parseCsvRecords(text, detectSeparator(text));
  const first = records.length > 0 ? records[0].cells : [];
  const hasHeader = first.length >= 2 &&
    first[0].toLowerCase() === 'front' && first[1].toLowerCase() === 'back';
  const cards = [];
  const rejected = [];
  let cardCount = 0;

  for (let index = hasHeader ? 1 : 0; index < records.length; index++) {
    const record = records[index];
    if (record.cells.every(cell => cell.trim() === '')) continue;
    cardCount++;
    if (cardCount > MAX_CARDS) {
      throw errorWithCode('too_many_cards', 'A deck cannot contain more than 5,000 cards.');
    }

    let reason = '';
    let front;
    let back;
    if (record.cells.length === 1) {
      reason = 'empty';
    } else {
      front = record.cells[0].trim();
      back = record.cells[1].trim();
      if (front === '' || back === '') reason = 'empty';
      else if (front.length > MAX_FRONT || back.length > MAX_BACK) reason = 'too_long';
    }

    if (reason) rejected.push({ at: record.line, reason });
    else cards.push({ front, back });
  }

  if (cards.length === 0) {
    throw errorWithCode('no_cards', 'The deck contains no valid card.', rejected);
  }
  return { name: csvName(fileName), description: '', cards, rejected };
}

function readDeckFile(text, fileName) {
  text = String(text ?? '');
  fileName = String(fileName ?? '');
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);

  const base = fileName.split(/[\\/]/).pop();
  const dot = base.lastIndexOf('.');
  const extension = dot === -1 ? '' : base.slice(dot).toLowerCase();
  if (extension === '.csv') return readCsvDeck(text, fileName);

  let value;
  let validJson = false;
  if (extension === '.json') {
    try {
      value = JSON.parse(text);
    } catch {
      throw errorWithCode('invalid_json', 'The JSON file could not be parsed.');
    }
    return readJsonDeck(value);
  }

  try {
    value = JSON.parse(text);
    validJson = true;
  } catch {
    // An unknown extension falls back to CSV when the text is not a JSON object.
  }
  if (validJson && isObject(value)) return readJsonDeck(value);
  return readCsvDeck(text, fileName);
}

module.exports = { readDeckFile };
