/**
 * What the scripts of this plugin share: arguments, an export of the project read whole, and one answer.
 * 0 nothing found, 1 something found, 2 could not measure. 1 wins over 2, as in `emberdoor register check`,
 * and what was not measured is still printed. Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { flat, printJson } from './printable.mjs';

const MAX_BYTES = 20_000_000;

/** `--name value` for each name in `values`, `--name` for each in `flags`. Anything else is an error, never ignored. */
export function args(argv, { values = [], flags = [] }) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const name = argv[i].startsWith('--') ? argv[i].slice(2) : null;
    if (flags.includes(name)) out[name] = true;
    else if (values.includes(name) && argv[i + 1] !== undefined && !argv[i + 1].startsWith('--')) { out[name] = argv[i + 1]; i += 1; } else return { error: `does not know ${JSON.stringify(argv[i])}, or its value is missing` };
  }
  return out;
}

/** A file that is there and may not be read: nothing was measured in it. */
const noRead = (rel, e) => ({ error: `${rel} cannot be read (${e.code ?? 'error'})`, unreadable: true });

/** The text of a file inside the project, or why it was not read. A link that leads outside is refused. */
export function projectText(root, rel) {
  let file;
  try { file = fs.realpathSync(path.resolve(root, rel)); } catch (e) { return ['ENOENT', 'ENOTDIR'].includes(e.code) ? { error: `${rel} does not exist` } : noRead(rel, e); }
  if (!file.startsWith(fs.realpathSync(root) + path.sep)) return { error: `${rel} is outside the project` };
  let text;
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > MAX_BYTES) return { error: `${rel} is not a file of at most ${MAX_BYTES} bytes` };
    text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  } catch (e) { return noRead(rel, e); }
  return text.trim() ? { text } : { error: `${rel} is empty` };
}

/** An export as { rows, comma } with the columns it must have, or { error }. The separator is read from the header. */
export function csvExport(kernel, root, rel, need) {
  const read = projectText(root, rel);
  if (read.error) return read;
  const head = read.text.split(/\r?\n|\r/, 1)[0];
  const comma = !head.includes(',') && head.includes(';');
  const parsed = kernel.parseCsv(read.text, { header: true, delimiter: comma ? ';' : ',' });
  if (!parsed.ok) return { error: `${rel}: ${parsed.detail ?? parsed.reason}` };
  const absent = need.filter((c) => !parsed.header.includes(c));
  if (absent.length) return { error: `${rel} has no column ${absent.join(', ')}` };
  return parsed.value.length ? { rows: parsed.value, comma } : { error: `${rel} has no row of data` };
}

/**
 * A figure, or null when it could be read two ways. `comma` is true for an export separated by ";", which writes
 * 1.234,50 for what the others write 1234.50. "1,500.00" and "12.000 €" are nobody's guess.
 */
export function decimal(value, comma = false) {
  const s = String(value).trim();
  if (!comma) return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null;
  return /^-?(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$/.test(s) ? Number(s.replaceAll('.', '').replace(',', '.')) : null;
}

/** 12.000 typed in a file separated by "," is twelve thousand in Rome and twelve in London. An amount like it is refused. */
export const twoWays = (value, comma = false) => !comma && /^-?[1-9]\d{0,2}(\.\d{3})+$/.test(String(value).trim());

/** The figures of a register, as they were typed, that can be read two ways: the kernel has already chosen one reading. */
export function doubtfulFigures(kernel, root, id, fields) {
  const { file } = kernel.rowsFile(root, id);
  if (!file) return [];
  let text;
  try { text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''); } catch (e) { return [noRead(`the register ${id}`, e).error]; }
  const say = (where, field, value) => `${id}${where}: ${field} ${value} can be read two ways. Write it with no separator for the thousands, or with two decimals`;
  if (!/\.csv$/i.test(file)) return fields.flatMap((f) => [...text.matchAll(new RegExp(`"${f}"\\s*:\\s*"?(-?\\d[\\d.]*)`, 'g'))].filter((m) => twoWays(m[1])).map((m) => say('', f, m[1])));
  const head = text.split(/\r?\n|\r/, 1)[0];
  const comma = !head.includes(',') && head.includes(';');
  const parsed = kernel.parseCsv(text, { header: true, delimiter: comma ? ';' : ',' });
  if (!parsed.ok) return []; // the register check says why it cannot be read
  return parsed.value.flatMap((row, i) => fields.filter((f) => twoWays(row[f] ?? '', comma)).map((f) => say(` row ${i + 1}`, f, row[f])));
}

/** Names compared without case or spacing: `example mail` and `Example  Mail` are one supplier. */
export const sameName = (s) => String(s ?? '').normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();

export function createCheck() {
  const found = [];
  const unmeasured = [];
  const facts = [];
  let sure = 0;
  return {
    find: (rule, message) => { sure += 1; found.push({ rule, message }); },
    /** Something that follows from a source nobody could read: it is shown, and alone it is a 2. */
    doubt: (rule, message) => { found.push({ rule, message }); },
    unmeasured: (message) => { unmeasured.push(message); },
    fact: (message) => { facts.push(message); },
    /**
     * What the register itself says is part of the answer: a script never hides a finding of its own list. Where the
     * register check answers 2, its findings only follow from rows nobody wrote, and give no 1 of their own.
     */
    register: (id, r) => {
      if (r.code !== 2) sure += r.findings.length;
      for (const f of r.findings) found.push({ rule: `${id}/${f.rule}`, message: `${f.id ?? '*'} ${f.field}: ${f.message}` });
      for (const u of r.unmeasured) unmeasured.push(`${id}: ${u}`);
    },
    finish({ limit, json = false, extra = {} }) {
      const code = sure ? 1 : unmeasured.length || found.length ? 2 : 0;
      if (json) process.stdout.write(`${printJson({ code, findings: found, unmeasured, facts, limit, ...extra })}\n`);
      else {
        const lines = [...facts, ...found.map((f) => `FOUND  ${f.rule}: ${f.message}`), ...unmeasured.map((u) => `NOT MEASURED  ${u}`),
          `result ${code}: ${found.length} found, ${unmeasured.length} not measured. ${limit}`];
        process.stdout.write(`${lines.map((l) => flat(l)).join('\n')}\n`);
      }
      return code;
    },
  };
}
