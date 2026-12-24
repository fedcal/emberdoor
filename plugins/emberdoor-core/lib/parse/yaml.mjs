import { ok, cnm, guard, dict } from './result.mjs';
import { readLines } from './text.mjs';

/**
 * Restricted YAML subset: block maps and block lists only, space indentation,
 * plain / single-quoted / double-quoted scalars, null, booleans and numbers.
 * Everything else is could-not-measure rather than guessed: anchors `&`, aliases `*`,
 * tags `!`, flow collections `{ [`, block scalars `| >`, merge keys, tabs, duplicate
 * keys, multiple documents, and inconsistent indentation. This is not a YAML parser.
 */

class Unsupported extends Error {
  constructor(reason, detail, line) {
    super(detail);
    this.reason = reason;
    this.line = line;
  }
}

function stripComment(text) {
  let quote = null;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quote) {
      if (c === '\\' && quote === '"') i += 1;
      else if (c === quote) quote = null;
    } else if ((c === '"' || c === "'") && (i === 0 || /[\s:,-]/.test(text[i - 1]))) {
      quote = c;
    } else if (c === '#' && (i === 0 || /\s/.test(text[i - 1]))) {
      return text.slice(0, i).trimEnd();
    }
  }
  return text.trimEnd();
}

function scalar(raw, line) {
  const s = raw.trim();
  if (s === '' || s === '~' || s === 'null') return null;
  if (s[0] === '&' || s[0] === '*') throw new Unsupported('anchor-or-alias', 'anchors and aliases are not supported', line);
  if (s[0] === '!') throw new Unsupported('tag', 'tags are not supported', line);
  if (s[0] === '{' || s[0] === '[') throw new Unsupported('flow-collection', 'flow collections are not supported', line);
  if (s[0] === '|' || s[0] === '>') throw new Unsupported('block-scalar', 'block scalars are not supported', line);
  if (s[0] === '"') {
    if (s.length < 2 || s[s.length - 1] !== '"') throw new Unsupported('bad-quote', 'unterminated double quote', line);
    try { return JSON.parse(s); } catch { throw new Unsupported('bad-quote', 'invalid double-quoted scalar', line); }
  }
  if (s[0] === "'") {
    if (s.length < 2 || s[s.length - 1] !== "'") throw new Unsupported('bad-quote', 'unterminated single quote', line);
    return s.slice(1, -1).replace(/''/g, "'");
  }
  if (/: |:$/.test(s)) throw new Unsupported('nested-mapping', 'a mapping value cannot appear here', line);
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (/^-?(0|[1-9]\d*)$/.test(s)) return Number(s);
  if (/^-?(0|[1-9]\d*)\.\d+$/.test(s)) return Number(s);
  return s;
}

function splitKey(text, line) {
  let key;
  let rest;
  if (text[0] === '"' || text[0] === "'") {
    const q = text[0];
    let i = 1;
    while (i < text.length && text[i] !== q) i += text[i] === '\\' && q === '"' ? 2 : 1;
    if (i >= text.length) throw new Unsupported('bad-quote', 'unterminated quoted key', line);
    key = scalar(text.slice(0, i + 1), line);
    rest = text.slice(i + 1);
    if (rest[0] !== ':') throw new Unsupported('bad-line', 'expected ":" after key', line);
    rest = rest.slice(1);
  } else {
    const m = /^([^:]+?):(?:\s+(.*))?$/.exec(text);
    if (!m) throw new Unsupported('bad-line', 'expected "key: value"', line);
    key = m[1];
    rest = m[2] ?? '';
    if (key === '<<') throw new Unsupported('merge-key', 'merge keys are not supported', line);
    if (/^[&*!{[]/.test(key)) scalar(key, line);
  }
  if (typeof key !== 'string') key = String(key);
  return [key, rest.trim()];
}

function looksLikeEntry(body) {
  if (body[0] === '"' || body[0] === "'") {
    const close = body.indexOf(body[0], 1);
    return close > 0 && /^:(\s|$)/.test(body.slice(close + 1));
  }
  return /^[^\s:#&*!{[|>'"][^:]*:(\s|$)/.test(body);
}

const isItem = (l) => l.text === '-' || l.text.startsWith('- ');

function parseLines(lines) {
  let pos = 0;

  function block(indent) {
    return isItem(lines[pos]) ? list(indent) : map(indent);
  }

  function child(parentIndent, allowSameIndentList) {
    const next = lines[pos];
    if (next && next.indent > parentIndent) return block(next.indent);
    if (allowSameIndentList && next && next.indent === parentIndent && isItem(next)) return list(parentIndent);
    return null;
  }

  function map(indent) {
    const out = dict();
    while (pos < lines.length && lines[pos].indent === indent && !isItem(lines[pos])) {
      const { text, no } = lines[pos];
      const [key, rest] = splitKey(text, no);
      if (key in out) throw new Unsupported('duplicate-key', `duplicate key "${key}"`, no);
      pos += 1;
      out[key] = rest === '' ? child(indent, true) : scalar(rest, no);
    }
    return endOfBlock(indent, out);
  }

  function list(indent) {
    const out = [];
    while (pos < lines.length && lines[pos].indent === indent && isItem(lines[pos])) {
      const { text, no } = lines[pos];
      const rest = text.slice(1);
      const body = rest.trimStart();
      if (body === '') {
        pos += 1;
        out.push(child(indent, false));
      } else if (isItem({ text: body })) {
        throw new Unsupported('inline-nested-list', 'a list item that starts another list is not supported', no);
      } else if (looksLikeEntry(body)) {
        const offset = indent + 1 + (rest.length - body.length);
        lines[pos] = { indent: offset, text: body, no };
        out.push(map(offset));
      } else {
        pos += 1;
        out.push(scalar(body, no));
      }
    }
    return endOfBlock(indent, out);
  }

  function endOfBlock(indent, value) {
    if (pos < lines.length && lines[pos].indent > indent) {
      throw new Unsupported('bad-indentation', 'inconsistent indentation', lines[pos].no);
    }
    return value;
  }

  if (lines.length === 0) return null;
  const rootIndent = lines[0].indent;
  const value = block(rootIndent);
  if (pos < lines.length) throw new Unsupported('bad-indentation', 'content outside the root block', lines[pos].no);
  return value;
}

export function parseYaml(input) {
  return guard(() => {
    const raw = readLines(input);
    if (!raw.ok) return raw;
    const lines = [];
    let seenContent = false;
    try {
      raw.value.forEach((original, idx) => {
        const no = idx + 1;
        if (/^\s*\t/.test(original)) throw new Unsupported('tab-indentation', 'tabs cannot indent YAML', no);
        const text = stripComment(original.trimEnd());
        if (text.trim() === '') return;
        if (/^(---|\.\.\.)(\s|$)/.test(text)) {
          if (text.startsWith('---') && !seenContent && text.trim() === '---') { seenContent = true; return; }
          throw new Unsupported('multi-document', 'document markers are not supported here', no);
        }
        seenContent = true;
        const indent = text.length - text.trimStart().length;
        lines.push({ indent, text: text.trimStart(), no });
      });
      return ok(parseLines(lines));
    } catch (error) {
      if (error instanceof Unsupported) return cnm(error.reason, error.message, error.line);
      throw error;
    }
  });
}
