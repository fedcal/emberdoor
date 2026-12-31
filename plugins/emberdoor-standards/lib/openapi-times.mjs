/**
 * Properties of an OpenAPI document that are named like a time and are a plain text: without "format": "date-time" or
 * "date" each reader guesses. JSON is parsed; YAML is read by its indentation. Node standard library only.
 */
const TIME = /(?:^|_|-)(?:date|time|timestamp|datetime)$|(?:[a-z0-9])(?:At|On|Date|Time|Timestamp)$|_(?:at|on)$|^(?:timestamp|datetime)$/;
const FORMATS = ['date-time', 'date', 'time', 'duration'];
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (type) => type === 'string' || (Array.isArray(type) && type.includes('string'));
const say = (name) => `"${name}" reads like a time and has no format: date-time (or date)`;

/** Every { properties: {...} } in a parsed document. */
function inJson(node, file) {
  if (Array.isArray(node)) return node.flatMap((v) => inJson(v, file));
  if (!isObject(node)) return [];
  const here = isObject(node.properties) ? Object.entries(node.properties).filter(([name, p]) => TIME.test(name) && isObject(p) && isText(p.type) && !FORMATS.includes(p.format)).map(([name]) => ({ file, message: say(name) })) : [];
  return [...here, ...Object.values(node).flatMap((v) => inJson(v, file))];
}

const depth = (line) => line.length - line.trimStart().length;
function inYaml(text, file) {
  const lines = text.split(/\r?\n/);
  return lines.flatMap((line, i) => {
    const name = /^\s*["']?([\w-]+)["']?:\s*(?:#.*)?$/.exec(line)?.[1];
    if (!name || !TIME.test(name)) return [];
    const body = [];
    for (const l of lines.slice(i + 1)) { if (l.trim() && depth(l) <= depth(line)) break; body.push(l); }
    const own = Math.min(...body.filter((l) => l.trim()).map(depth));
    const value = (key) => body.filter((l) => depth(l) === own).map((l) => new RegExp(`^\\s*${key}:\\s*["']?([\\w-]+)`).exec(l)?.[1]).find(Boolean);
    return value('type') === 'string' && !FORMATS.includes(value('format')) ? [{ file, line: i + 1, message: say(name) }] : [];
  });
}

export function apiTimes(c) {
  const named = (f) => /openapi|swagger/i.test(f);
  const docs = c.files.filter((f) => /\.(?:json|ya?ml)$/i.test(f) && !/(^|\/)(?:package-lock|tsconfig)[^/]*\.json$/.test(f)).flatMap((file) => {
    // Only a file named like one is worth a complaint when it cannot be read; the others are looked into quietly.
    const text = named(file) ? c.read(file) : c.peek(file);
    if (text === null) return [];
    if (/\.json$/i.test(file)) {
      if (!/"(?:openapi|swagger)"\s*:/.test(text)) return [];
      const value = named(file) ? c.json(file) : c.quietJson(file);
      return isObject(value) && (value.openapi || value.swagger) ? [inJson(value, file)] : [];
    }
    return /^["']?(?:openapi|swagger)["']?\s*:/m.test(text) ? [inYaml(text, file)] : [];
  });
  return docs.length ? { findings: docs.flat() } : { findings: [], ...(c.unread() ? {} : { nothing: 'there is no OpenAPI document' }) };
}
