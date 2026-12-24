// Minimal front matter reader for the fields this engine uses (a small YAML subset, no dependencies).
// Supports: key: value, quoted strings, key: [a, b], and block lists ("- item") under a key.

function scalar(raw) {
  const value = raw.trim();
  if (value === '') return '';
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    return value.slice(1, -1).replace(/\\"/g, '"');
  }
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value);
  if (value.startsWith('[') && value.endsWith(']')) {
    const inner = value.slice(1, -1).trim();
    return inner ? splitList(inner).map(item => scalar(item)) : [];
  }
  return value;
}

function splitList(text) {
  const items = [];
  let current = '';
  let quote = '';
  for (const char of text) {
    if (quote) { current += char; if (char === quote) quote = ''; continue; }
    if (char === '"' || char === "'") { quote = char; current += char; continue; }
    if (char === ',') { items.push(current); current = ''; continue; }
    current += char;
  }
  if (current.trim()) items.push(current);
  return items;
}

export function parseFrontMatter(source) {
  const text = source.replace(/^\uFEFF/, '');
  if (!text.startsWith('---')) return { data: {}, body: text };
  const end = text.indexOf('\n---', 3);
  if (end === -1) return { data: {}, body: text };
  const header = text.slice(3, end).replace(/^\r?\n/, '');
  const body = text.slice(text.indexOf('\n', end + 1) + 1);
  const data = {};
  let listKey = null;
  for (const line of header.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const item = line.match(/^\s+-\s+(.*)$/);
    if (item && listKey) { data[listKey].push(scalar(item[1])); continue; }
    const pair = line.match(/^([A-Za-z0-9_]+):\s*(.*)$/);
    if (!pair) throw new Error(`Front matter line not understood: ${line}`);
    const [, key, rest] = pair;
    if (rest.trim() === '') { data[key] = []; listKey = key; continue; }
    data[key] = scalar(rest);
    listKey = null;
  }
  return { data, body };
}

function quote(value) {
  if (typeof value === 'boolean' || typeof value === 'number') return String(value);
  const text = String(value ?? '');
  return /^[\w ./:@+-]*$/.test(text) && text.trim() === text && text !== '' && !/^(true|false|-?\d)/.test(text)
    ? text : JSON.stringify(text);
}

export function stringifyFrontMatter(data, body) {
  const lines = ['---'];
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) lines.push(`${key}: [${value.map(quote).join(', ')}]`);
    else lines.push(`${key}: ${quote(value)}`);
  }
  lines.push('---', '');
  return lines.join('\n') + body.replace(/^\n+/, '');
}
