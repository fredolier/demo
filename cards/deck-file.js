'use strict';

const MAX_CARDS = 5000;
const MAX_FRONT_LENGTH = 5000;
const MAX_BACK_LENGTH = 10000;
const MAX_NAME_LENGTH = 100;
const GRAPHEMES = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
  : null;

function codedError(code, message, rejected) {
  const error = new Error(message);
  error.code = code;
  if (rejected) error.rejected = rejected;
  return error;
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isSide(value) {
  return typeof value === 'string' || typeof value === 'number';
}

function cutName(name) {
  const trimmed = name.trim();
  if (trimmed.length <= MAX_NAME_LENGTH) return trimmed;

  if (GRAPHEMES) {
    let cut = '';
    for (const { segment } of GRAPHEMES.segment(trimmed)) {
      if (cut.length + segment.length > MAX_NAME_LENGTH) break;
      cut += segment;
    }
    return cut;
  }

  let end = MAX_NAME_LENGTH;
  if (/^[\uD800-\uDBFF]$/.test(trimmed[end - 1]) && /^[\uDC00-\uDFFF]$/.test(trimmed[end])) end--;
  return trimmed.slice(0, end);
}

function fileBase(fileName) {
  return String(fileName ?? '').split(/[\\/]/).pop();
}

function extensionOf(fileName) {
  const base = fileBase(fileName);
  const dot = base.lastIndexOf('.');
  return dot < 0 ? '' : base.slice(dot).toLowerCase();
}

function csvName(fileName) {
  const base = fileBase(fileName);
  const dot = base.lastIndexOf('.');
  const stem = dot < 0 ? base : base.slice(0, dot);
  const name = stem.replace(/[-_]/g, ' ').replace(/ +/g, ' ').trim();
  return cutName(name || 'Imported Deck');
}

function rejectionReason(front, back, singleCell = false) {
  if (singleCell || front.length === 0 || back.length === 0) return 'empty';
  if (front.length > MAX_FRONT_LENGTH || back.length > MAX_BACK_LENGTH) return 'too_long';
  return '';
}

function noCards(rejected) {
  return codedError('no_cards', 'The deck has no valid card', rejected);
}

function readJson(data) {
  if (!isObject(data) || !isObject(data.deck)) {
    throw codedError('invalid_structure', 'The JSON deck must contain a deck object');
  }

  const deck = data.deck;
  if (typeof deck.name !== 'string' || !deck.name.trim() || !Array.isArray(deck.cards)) {
    throw codedError('invalid_structure', 'The deck needs a non-blank name and a cards array');
  }
  if (deck.cards.length > MAX_CARDS) {
    throw codedError('too_many_cards', `A deck cannot contain more than ${MAX_CARDS} cards`);
  }

  const cards = [];
  const rejected = [];
  deck.cards.forEach((card, index) => {
    const at = index + 1;
    if (!isObject(card) || !isSide(card.front) || !isSide(card.back)) {
      rejected.push({ at, reason: 'not_text' });
      return;
    }

    const front = String(card.front).trim();
    const back = String(card.back).trim();
    const reason = rejectionReason(front, back);
    if (reason) rejected.push({ at, reason });
    else cards.push({ front, back });
  });

  if (!cards.length) throw noCards(rejected);
  return {
    name: cutName(deck.name),
    description: typeof deck.description === 'string' ? deck.description : '',
    cards,
    rejected,
  };
}

function detectSeparator(text) {
  const counts = { ',': 0, ';': 0, '\t': 0 };
  let quoted = false;
  let cellStart = true;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') i++;
        else quoted = false;
      }
      continue;
    }
    if (char === '"' && cellStart) {
      quoted = true;
      cellStart = false;
    } else if (char === '\n' || char === '\r') {
      break;
    } else if (char === ',' || char === ';' || char === '\t') {
      counts[char]++;
      cellStart = true;
    } else {
      cellStart = false;
    }
  }

  let separator = ',';
  let most = 0;
  for (const candidate of [',', ';', '\t']) {
    if (counts[candidate] > most) {
      separator = candidate;
      most = counts[candidate];
    }
  }
  return separator;
}

function parseCsv(text, separator) {
  const records = [];
  let i = 0;
  let line = 1;

  while (i < text.length) {
    const at = line;
    const cells = [];

    while (true) {
      let value;
      if (text[i] === '"') {
        i++;
        const parts = [];
        let start = i;
        let closed = false;

        while (i < text.length) {
          const char = text[i];
          if (char === '"') {
            parts.push(text.slice(start, i));
            if (text[i + 1] === '"') {
              parts.push('"');
              i += 2;
              start = i;
            } else {
              i++;
              closed = true;
              break;
            }
          } else if (char === '\r') {
            i += text[i + 1] === '\n' ? 2 : 1;
            line++;
          } else if (char === '\n') {
            i++;
            line++;
          } else {
            i++;
          }
        }
        if (!closed) parts.push(text.slice(start, i));
        value = parts.join('');

        if (closed && i < text.length && text[i] !== separator && text[i] !== '\n' && text[i] !== '\r') {
          const tail = i;
          while (i < text.length && text[i] !== separator && text[i] !== '\n' && text[i] !== '\r') i++;
          value += text.slice(tail, i);
        }
      } else {
        const start = i;
        while (i < text.length && text[i] !== separator && text[i] !== '\n' && text[i] !== '\r') i++;
        value = text.slice(start, i);
      }
      cells.push(value);

      if (i >= text.length) break;
      if (text[i] === separator) {
        i++;
        if (i >= text.length) {
          cells.push('');
          break;
        }
        continue;
      }

      i += text[i] === '\r' && text[i + 1] === '\n' ? 2 : 1;
      line++;
      break;
    }
    records.push({ at, cells });
  }
  return records;
}

function readCsv(text, fileName) {
  const records = parseCsv(text, detectSeparator(text));
  const cards = [];
  const rejected = [];
  let cardCount = 0;

  records.forEach((record, index) => {
    const cells = record.cells;
    if (index === 0 && cells.length >= 2
      && cells[0].toLowerCase() === 'front' && cells[1].toLowerCase() === 'back') return;
    if (cells.every(cell => cell.trim() === '')) return;

    cardCount++;
    if (cardCount > MAX_CARDS) {
      throw codedError('too_many_cards', `A deck cannot contain more than ${MAX_CARDS} cards`);
    }

    const front = (cells[0] ?? '').trim();
    const back = (cells[1] ?? '').trim();
    const reason = rejectionReason(front, back, cells.length === 1);
    if (reason) rejected.push({ at: record.at, reason });
    else cards.push({ front, back });
  });

  if (!cards.length) throw noCards(rejected);
  return { name: csvName(fileName), description: '', cards, rejected };
}

function readDeckFile(text, fileName) {
  let source = String(text ?? '');
  if (source.charCodeAt(0) === 0xFEFF) source = source.slice(1);
  const extension = extensionOf(fileName);

  if (extension === '.json') {
    let data;
    try {
      data = JSON.parse(source);
    } catch {
      throw codedError('invalid_json', 'The deck file is not valid JSON');
    }
    return readJson(data);
  }

  if (extension !== '.csv') {
    let data;
    try {
      data = JSON.parse(source);
    } catch {
      data = undefined; // Another extension means CSV unless the text holds a JSON object.
    }
    if (isObject(data)) return readJson(data);
  }
  return readCsv(source, fileName);
}

module.exports = { readDeckFile };
