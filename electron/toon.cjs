// TOON (Token-Oriented Object Notation): the JSON data model written with
// indentation instead of braces, and uniform arrays of objects as tables.
// Used to export manuals in a lighter text form (`electron/manual-export.cjs`).
//
//   title: User guide
//   tags[2]: setup,install
//   pages[2]{id,title}:
//     p1,Start
//     p2,Settings
//   chapters[1]:
//     - id: c1
//       pages[0]:
//
// Rules (TOON spec, comma delimiter, 2-space indent):
// - primitive arrays inline: `key[N]: a,b`; arrays of objects that share the
//   same primitive-only fields as a table: `key[N]{f1,f2}:` + one row each;
//   anything else as a list of `- item` lines;
// - a list item that is an object puts its first field on the `- ` line and
//   the other fields one level deeper (so they line up with the first);
// - strings are quoted only when they would read as something else (empty,
//   padded, true/false/null, numbers, or containing : , " \ [ ] { } - at the
//   start or control characters); escapes are \\ \" \n \r \t;
// - numbers are plain decimals (no exponent, -0 is 0); NaN/Infinity → null.
// `decode` reads what `encode` writes (used by the tests to prove nothing is
// lost); it is not a parser for every TOON variant.

const INDENT = '  ';
const KEY = /^[A-Za-z_][A-Za-z0-9_.]*$/;
const NUMERIC = /^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i;
const LEADING_ZERO = /^0\d+$/;

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isPrimitive = (v) => v === null || typeof v !== 'object';

// 1.5e-7 → "0.00000015", 1e21 → "1000000000000000000000" (exact digits).
function formatNumber(n) {
  if (!Number.isFinite(n)) return 'null';
  if (Object.is(n, -0) || n === 0) return '0';
  const text = String(n);
  const match = /^(-?)(\d)(?:\.(\d+))?e([+-]\d+)$/.exec(text);
  if (!match) return text;
  const [, sign, lead, frac = '', exp] = match;
  const digits = lead + frac;
  const point = 1 + Number(exp); // position of the decimal point in `digits`
  if (point <= 0) return `${sign}0.${'0'.repeat(-point)}${digits}`;
  if (point >= digits.length) return sign + digits + '0'.repeat(point - digits.length);
  return `${sign}${digits.slice(0, point)}.${digits.slice(point)}`;
}

const escape = (s) =>
  s
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t');

function needsQuotes(s) {
  return (
    s === '' ||
    s !== s.trim() ||
    s === 'true' ||
    s === 'false' ||
    s === 'null' ||
    NUMERIC.test(s) ||
    LEADING_ZERO.test(s) ||
    s.startsWith('-') ||
    /[:,"\\[\]{}\u0000-\u001f\u007f]/.test(s)
  );
}

function formatPrimitive(v) {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'boolean') return String(v);
  if (typeof v === 'number') return formatNumber(v);
  const s = String(v);
  return needsQuotes(s) ? `"${escape(s)}"` : s;
}

const formatKey = (k) => (KEY.test(k) ? k : `"${escape(k)}"`);

// Fields shared by every item, when the array can be written as a table.
function tableFields(items) {
  if (!items.length || !items.every(isObject)) return null;
  const fields = Object.keys(items[0]);
  if (!fields.length) return null;
  for (const item of items) {
    const keys = Object.keys(item);
    if (keys.length !== fields.length) return null;
    for (const key of fields) if (!(key in item) || !isPrimitive(item[key])) return null;
  }
  return fields;
}

function encodeArray(prefix, items, depth, out) {
  const pad = INDENT.repeat(depth);
  const header = `${prefix}[${items.length}]`;
  if (!items.length) return void out.push(`${pad}${header}:`);
  if (items.every(isPrimitive))
    return void out.push(`${pad}${header}: ${items.map(formatPrimitive).join(',')}`);
  const fields = tableFields(items);
  if (fields) {
    out.push(`${pad}${header}{${fields.map(formatKey).join(',')}}:`);
    const rowPad = INDENT.repeat(depth + 1);
    for (const item of items)
      out.push(rowPad + fields.map((key) => formatPrimitive(item[key])).join(','));
    return;
  }
  out.push(`${pad}${header}:`);
  for (const item of items) encodeListItem(item, depth + 1, out);
}

// A list item is written as if it stood one level deeper, with its first
// line's indent replaced by "- " (2 characters = one level).
function encodeListItem(item, depth, out) {
  const pad = INDENT.repeat(depth);
  if (isPrimitive(item)) return void out.push(`${pad}- ${formatPrimitive(item)}`);
  if (isObject(item) && !Object.keys(item).length) return void out.push(`${pad}-`);
  const lines = [];
  if (Array.isArray(item)) encodeArray('', item, depth + 1, lines);
  else encodeFields(item, depth + 1, lines);
  lines[0] = `${pad}- ${lines[0].slice(INDENT.length * (depth + 1))}`;
  out.push(...lines);
}

function encodeFields(obj, depth, out) {
  const pad = INDENT.repeat(depth);
  for (const [key, value] of Object.entries(obj)) {
    if (value === undefined || typeof value === 'function') continue;
    const name = formatKey(key);
    if (Array.isArray(value)) encodeArray(name, value, depth, out);
    else if (isObject(value)) {
      out.push(`${pad}${name}:`);
      encodeFields(value, depth + 1, out);
    } else out.push(`${pad}${name}: ${formatPrimitive(value)}`);
  }
}

/** Encodes any JSON value as TOON text (no trailing newline). */
function encode(value) {
  // Same data model as JSON: toJSON, dropped undefined/functions, Date → string.
  const data = value === undefined ? null : JSON.parse(JSON.stringify(value));
  const out = [];
  if (Array.isArray(data)) encodeArray('', data, 0, out);
  else if (isObject(data)) encodeFields(data, 0, out);
  else out.push(formatPrimitive(data));
  return out.join('\n');
}

// ── Decoding ──

function readQuoted(text, start) {
  let i = start + 1,
    s = '';
  while (i < text.length) {
    const c = text[i];
    if (c === '"') return { value: s, end: i + 1 };
    if (c === '\\') {
      const next = text[i + 1];
      const map = { '\\': '\\', '"': '"', n: '\n', r: '\r', t: '\t' };
      if (!(next in map)) throw new Error(`Bad escape \\${next}`);
      s += map[next];
      i += 2;
    } else {
      s += c;
      i += 1;
    }
  }
  throw new Error('Unterminated string');
}

function parsePrimitive(token) {
  const t = token.trim();
  if (t.startsWith('"')) {
    const { value, end } = readQuoted(t, 0);
    if (end !== t.length) throw new Error(`Unexpected text after string: ${t}`);
    return value;
  }
  if (t === 'true') return true;
  if (t === 'false') return false;
  if (t === 'null') return null;
  if (NUMERIC.test(t) && !LEADING_ZERO.test(t.replace(/^-/, ''))) return Number(t);
  return t;
}

function splitValues(text) {
  const values = [];
  let i = 0,
    start = 0;
  while (i <= text.length) {
    if (text[i] === '"') {
      i = readQuoted(text, i).end;
      continue;
    }
    if (i === text.length || text[i] === ',') {
      values.push(parsePrimitive(text.slice(start, i)));
      start = i + 1;
    }
    i += 1;
  }
  return values;
}

// `key[N]{a,b}: rest`, `key: rest`, `[N]: rest` → parts, or null for a value.
function parseHead(text) {
  let i = 0,
    key = '';
  if (text.startsWith('"')) {
    const q = readQuoted(text, 0);
    key = q.value;
    i = q.end;
  } else {
    while (i < text.length && text[i] !== ':' && text[i] !== '[') i += 1;
    key = text.slice(0, i);
    if (i >= text.length) return null;
  }
  let length = null,
    fields = null;
  if (text[i] === '[') {
    const close = text.indexOf(']', i);
    length = Number(text.slice(i + 1, close));
    i = close + 1;
    if (text[i] === '{') {
      const end = text.indexOf('}', i);
      fields = splitValues(text.slice(i + 1, end)).map(String);
      i = end + 1;
    }
  }
  if (text[i] !== ':') return null;
  return { key, length, fields, rest: text.slice(i + 1).replace(/^ /, '') };
}

/** Decodes TOON text written by `encode`. */
function decode(text) {
  const lines = String(text)
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '')
    .map((line) => {
      const spaces = line.length - line.trimStart().length;
      if (spaces % INDENT.length) throw new Error(`Bad indent: ${line}`);
      return { depth: spaces / INDENT.length, text: line.slice(spaces) };
    });
  let at = 0;
  const peek = () => lines[at];

  function readArray(head, depth) {
    if (head.rest !== '') return splitValues(head.rest);
    const items = [];
    for (let n = 0; n < head.length; n += 1) {
      const line = peek();
      if (!line || line.depth !== depth + 1) throw new Error('Array is shorter than its length');
      if (head.fields) {
        at += 1;
        const row = splitValues(line.text);
        items.push(Object.fromEntries(head.fields.map((key, k) => [key, row[k]])));
      } else items.push(readListItem(depth + 1));
    }
    return items;
  }

  function readListItem(depth) {
    const line = peek();
    if (line.text === '-') {
      at += 1;
      return {};
    }
    if (!line.text.startsWith('- ')) throw new Error(`Expected a list item: ${line.text}`);
    // Read it as the line one level deeper, without the "- ".
    line.text = line.text.slice(2);
    line.depth = depth + 1;
    const head = parseHead(line.text);
    if (!head) {
      at += 1;
      return parsePrimitive(line.text);
    }
    if (head.length !== null && head.key === '' && !line.text.startsWith('"')) {
      at += 1;
      return readArray(head, depth + 1);
    }
    return readObject(depth + 1);
  }

  function readObject(depth) {
    const obj = {};
    while (peek() && peek().depth === depth && !/^-( |$)/.test(peek().text)) {
      const line = peek();
      const head = parseHead(line.text);
      if (!head) throw new Error(`Expected a field: ${line.text}`);
      at += 1;
      if (head.length !== null) obj[head.key] = readArray(head, depth);
      else if (head.rest !== '') obj[head.key] = parsePrimitive(head.rest);
      else if (peek() && peek().depth === depth + 1) obj[head.key] = readObject(depth + 1);
      else obj[head.key] = {};
    }
    return obj;
  }

  if (!lines.length) return {};
  const first = lines[0];
  const head = parseHead(first.text);
  let value;
  if (head && head.key === '' && head.length !== null && first.text.startsWith('[')) {
    at = 1;
    value = readArray(head, 0);
  } else if (!head) {
    at = 1;
    value = parsePrimitive(first.text);
  } else value = readObject(0);
  if (at !== lines.length) throw new Error(`Unexpected line: ${lines[at].text}`);
  return value;
}

module.exports = { encode, decode, formatNumber };
