// The rows of the asset rights register, `.emberdoor/registers/asset-rights.json` or `.csv`. The register
// belongs to emberdoor-marketing, which describes it and checks its rows: this plugin only reads the
// fields it needs and never defines a second one.
import fs from 'node:fs';
import path from 'node:path';

import { stateName } from './state-folders.mjs';

/** Cells of a CSV text, with quotes; `;` when the header uses it. */
export function parseCsv(text) {
  const clean = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const header = clean.split('\n')[0];
  const sep = header.includes(';') && !header.includes(',') ? ';' : ',';
  const rows = [[]];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < clean.length; i += 1) {
    const c = clean[i];
    if (quoted) {
      if (c === '"' && clean[i + 1] === '"') { cell += c; i += 1; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === sep) { rows.at(-1).push(cell); cell = ''; } else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); } else cell += c;
  }
  if (quoted) throw new Error('a quoted cell is never closed');
  if (cell || rows.at(-1).length) rows.at(-1).push(cell);
  const [names, ...body] = rows;
  return body.filter((r) => r.some(Boolean)).map((r) => Object.fromEntries(names.flatMap((n, i) => {
    if (!r[i]) return [];
    const [head, part] = n.split('.');
    return [[part ? `${head}.${part}` : head, r[i]]];
  }))).map((r) => ({
    ...r,
    licence: r['licence.title'] || r['licence.url'] || r['licence.path'] || r['licence.expires']
      ? { title: r['licence.title'], url: r['licence.url'], path: r['licence.path'], expires: r['licence.expires'] } : undefined,
  }));
}

/** { rows, file } (no file: no rows) or { error, file }. */
export function readRights(root) {
  const found = ['.json', '.csv'].map((e) => `${stateName(root)}/registers/asset-rights${e}`).filter((f) => fs.existsSync(path.join(root, f)));
  if (!found.length) return { rows: [], file: null };
  const [file] = found;
  if (found.length > 1) return { error: 'both a .json and a .csv exist: keep one', file };
  try {
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    const rows = file.endsWith('.csv') ? parseCsv(text) : JSON.parse(text.replace(/^\uFEFF/, '')).rows;
    const ok = Array.isArray(rows) && rows.every((r) => r && typeof r === 'object');
    return ok ? { rows, file } : { error: 'has no list of rows', file };
  } catch (e) {
    return { error: `cannot be read (${e.message})`, file };
  }
}
