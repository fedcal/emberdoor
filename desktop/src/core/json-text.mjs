/**
 * Changes one value in the text of a JSON file, and leaves every other character as it is: order, spaces, numbers as
 * they were typed, keys that nobody here knows, and comments. A person wrote the file by hand, and finds it again.
 *
 *   readText(text)             { root, comments, strict } or a JsonProblem with a code and a line
 *   valueOf(node)              the plain value, as JSON.parse gives it
 *   setAt(text, path, value)   the text with a value changed, or added after the others; `path` has keys and numbers
 *   removeAt(text, path)       the text without it
 *   withoutComments(text)      { text, comments }, for readers that know no comments
 *
 * It reads JSON, and besides it comments and a comma after the last value, because people write them. `strict` is false
 * when the file has either: the readers of the command line refuse it. A key written twice is refused, since two readers
 * may choose differently.
 */
export class JsonProblem extends Error {
  constructor(code, line) { super(code); this.code = code; this.line = line; }
}

const DEEPEST = 100;
const TOKEN = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?(?![\w.])|(?:true|false|null)(?!\w)/y;
const GAP = /[ \t\r\n]+|\/\/[^\r\n]*|\/\*[\s\S]*?\*\//y;
const CLOSES = { '{': '}', '[': ']' };

const lineAt = (text, offset) => text.slice(0, offset).split('\n').length;
/** `lineAt` for who asks many times: the text is read once, and each answer is looked up. */
export function linesOf(text) {
  const starts = [0];
  for (let at = text.indexOf('\n'); at >= 0; at = text.indexOf('\n', at + 1)) starts.push(at + 1);
  return (offset) => {
    let [low, high] = [0, starts.length];
    while (low < high) { const middle = (low + high) >> 1; if (starts[middle] <= offset) low = middle + 1; else high = middle; }
    return low;
  };
}
const match = (pattern, text, at) => { pattern.lastIndex = at; return pattern.exec(text)?.[0] ?? null; };

/** One pass over the text. `at` is where it is; `skip` goes over what is no value and keeps the comments. */
function reader(text) {
  const comments = [];
  const line = linesOf(text);
  let at = text.startsWith('\uFEFF') ? 1 : 0;
  let strict = true;
  const wrong = (code = 'syntax', where = at) => { throw new JsonProblem(code, lineAt(text, where)); };
  const skip = () => {
    for (let gap = match(GAP, text, at); gap !== null; gap = match(GAP, text, at)) {
      if (gap[0] === '/') comments.push({ start: at, end: at + gap.length, text: gap, line: line(at) });
      at += gap.length;
    }
  };
  const token = () => {
    const found = match(TOKEN, text, at) ?? wrong();
    const start = at;
    at += found.length;
    return { type: 'value', start, end: at, value: JSON.parse(found) };
  };

  /** What is before the colon, for an object; the place in the list, for an array. */
  const keyOf = (open, members, keys) => {
    if (open === '[') return { key: members.length, from: at };
    const from = at;
    if (text[at] !== '"') wrong();
    const { value: key } = token();
    if (keys.has(key)) wrong('twice', from);
    keys.add(key);
    skip();
    if (text[at] !== ':') wrong();
    at += 1;
    skip();
    return { key, from };
  };

  const container = (depth) => {
    const [start, open] = [at, text[at]];
    if (depth > DEEPEST) wrong();
    const [members, keys] = [[], new Set()];
    at += 1;
    skip();
    while (text[at] !== CLOSES[open]) {
      const { key, from } = keyOf(open, members, keys);
      const node = read(depth + 1);
      const end = at;
      skip();
      const comma = text[at] === ',' ? at : null;
      members.push({ key, node, start: from, end, comma });
      if (comma === null) { if (text[at] !== CLOSES[open]) wrong(); break; }
      at += 1;
      skip();
      if (text[at] === CLOSES[open]) strict = false;
    }
    at += 1;
    return { type: open === '{' ? 'object' : 'array', start, end: at, members };
  };
  const read = (depth) => (Object.hasOwn(CLOSES, text[at] ?? '') ? container(depth) : token());

  skip();
  const root = read(0);
  skip();
  if (at < text.length) wrong();
  return { root, comments, strict: strict && comments.length === 0 };
}

export const readText = (text) => reader(text);

export function valueOf(node) {
  if (node.type === 'value') return node.value;
  if (node.type === 'array') return node.members.map((member) => valueOf(member.node));
  return Object.fromEntries(node.members.map((member) => [member.key, valueOf(member.node)]));
}

/** The member at `path` and the container that holds it, or how far the path goes. */
function find(root, path) {
  let node = root;
  for (const [depth, key] of path.entries()) {
    const member = node.type === 'value' ? undefined : node.members.find((one) => one.key === key);
    if (!member) return { container: node, member: null, rest: path.slice(depth) };
    if (depth === path.length - 1) return { container: node, member, rest: [] };
    node = member.node;
  }
  return { container: node, member: null, rest: [] };
}

/** The spaces at the start of the line where `offset` is. */
const indentAt = (text, offset) => /^[ \t]*/.exec(text.slice(text.lastIndexOf('\n', offset - 1) + 1))[0];
const isOver = (text, { start, end }) => text.slice(start, end).includes('\n');

/** How this file is written: the end of its lines, and one step to the right. */
function styleOf(text, root) {
  const first = root.type !== 'value' && isOver(text, root) ? root.members[0] : undefined;
  return { eol: text.includes('\r\n') ? '\r\n' : '\n', step: (first && indentAt(text, first.start)) || '  ' };
}

/** On one line, as somebody writes it by hand. */
function short(value) {
  if (Array.isArray(value)) return `[${value.map(short).join(', ')}]`;
  if (typeof value !== 'object' || value === null) return JSON.stringify(value);
  return `{ ${Object.entries(value).map(([key, one]) => `${JSON.stringify(key)}: ${short(one)}`).join(', ')} }`;
}
const long = (value, { eol, step }, indent) => JSON.stringify(value, null, step).replaceAll('\n', `${eol}${indent}`);

const nested = (path, value) => path.toReversed().reduce((inner, key) => (typeof key === 'number' ? [inner] : { [key]: inner }), value);

/** Puts a member after the others of its container, on a line of its own when they have one. */
function append(text, root, container, key, value) {
  const { type, members, start, end } = container;
  const style = styleOf(text, root);
  const last = members.at(-1);
  const from = last ? last.end : start + 1;
  const inside = text.slice(from, end - 1);
  const kept = inside.trimEnd();
  const over = isOver(text, container) || (!last && kept === '');
  const outer = indentAt(text, start);
  const indent = last && isOver(text, { start, end: last.start }) ? indentAt(text, last.start) : `${outer}${style.step}`;
  const likeLast = type === 'array' && last?.node.members?.length > 0 && !isOver(text, last.node);
  const entry = `${type === 'array' ? '' : `${JSON.stringify(key)}: `}${over && !likeLast ? long(value, style, indent) : short(value)}`;
  const before = `${text.slice(0, from)}${last?.comma === null ? ',' : ''}${kept}`;
  const tail = inside.slice(kept.length);
  if (!over && !kept.includes('//')) return `${before} ${entry}${tail}${text.slice(end - 1)}`;
  return `${before}${style.eol}${indent}${entry}${tail.includes('\n') ? tail : `${style.eol}${outer}`}${text.slice(end - 1)}`;
}

export function setAt(text, path, value) {
  const { root } = readText(text);
  const { container, member, rest } = find(root, path);
  if (!member) return append(text, root, container, rest[0], nested(rest.slice(1), value));
  const next = isOver(text, container) ? long(value, styleOf(text, root), indentAt(text, member.start)) : short(value);
  return `${text.slice(0, member.node.start)}${next}${text.slice(member.node.end)}`;
}

const isBlank = (char) => char === ' ' || char === '\t';

/**
 * Takes out ranges; a line that had nothing else goes away, and so do the spaces that are left over. It goes from the
 * last range to the first and reads each character once: before `head` nothing is touched yet, and what is kept after it
 * is `blanks`, the end of a line `eol` if it comes next, and `tail`, whose last piece is the first in the text.
 */
function cut(text, ranges) {
  const tail = [];
  let [head, blanks, eol] = [text.length, '', ''];
  for (const { start, end } of ranges.toSorted((a, b) => b.start - a.start)) {
    const between = text.slice(end, head);
    const [found, spaces, newline = ''] = /^([ \t]*)(\r?\n)?/.exec(between);
    if (found.length === between.length && newline === '') blanks = between + blanks;
    else { tail.push(between.slice(found.length) + blanks + eol); [blanks, eol] = [spaces, newline]; }
    let before = start;
    while (before > 0 && isBlank(text[before - 1])) before -= 1;
    const alone = before === 0 || text[before - 1] === '\n';
    if (alone && eol !== '') [head, blanks, eol] = [before, '', ''];
    else if (eol !== '') [head, blanks] = [before, ''];
    else [head, blanks] = [start, start === 0 || before < start ? '' : blanks];
  }
  return `${text.slice(0, head)}${blanks}${eol}${tail.toReversed().join('')}`;
}

export function removeAt(text, path) {
  const { container, member } = find(readText(text).root, path);
  if (!member) return text;
  const before = container.members[container.members.indexOf(member) - 1];
  const comma = member.comma ?? before?.comma ?? null;
  // The comma just after the value goes with it; one further away, beside a comment, goes by itself.
  const ranges = comma === member.end ? [{ start: member.start, end: comma + 1 }]
    : [{ start: member.start, end: member.end }, ...(comma === null ? [] : [{ start: comma, end: comma + 1 }])];
  const next = cut(text, ranges);
  // It starts where it started: everything that was taken out comes after.
  const rest = path.length === 1 ? readText(next).root : find(readText(next).root, path.slice(0, -1)).member.node;
  const empty = rest.members.length === 0 && next.slice(rest.start + 1, rest.end - 1).trim() === '';
  return empty ? `${next.slice(0, rest.start + 1)}${next.slice(rest.end - 1)}` : next;
}

/** The commas after which nothing comes. */
function lastCommas(node) {
  if (node.type === 'value') return [];
  const comma = node.members.at(-1)?.comma ?? null;
  return [...(comma === null ? [] : [{ start: comma, end: comma + 1 }]), ...node.members.flatMap((member) => lastCommas(member.node))];
}

export function withoutComments(text) {
  const { root, comments, strict } = readText(text);
  return { text: strict ? text : cut(text, [...comments, ...lastCommas(root)]), comments };
}
