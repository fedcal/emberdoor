// What the REUSE files of a project say about an asset: `name.ext.license`, the comment header of an
// SVG, and `REUSE.toml`, with the precedence of https://reuse.software/spec-3.3/ (read 2026-12-24).
// `.reuse/dep5`, deprecated there, is not read.
import fs from 'node:fs';
import path from 'node:path';
import { globToRegExp } from './files.mjs';
import { parseReuseToml } from './toml.mjs';

const EMPTY = { authors: [], licences: [], ai: null };
const asList = (v) => (v === undefined ? [] : [].concat(v).filter((x) => typeof x === 'string' && x.trim()));

/** The tags of a .license file or of a comment header. */
export function parseTags(text) {
  // The end of a comment ends the line, so that a second comment beside it is read too.
  const clean = text.replace(/REUSE-IgnoreStart[\s\S]*?REUSE-IgnoreEnd/g, '').split(/--!?>|\*\//).join('\n');
  const all = (re) => [...clean.matchAll(re)].map((m) => m[1].trim()).filter(Boolean);
  return {
    authors: [...all(/SPDX-FileCopyrightText:[ \t]*([^\n]+)/g), ...all(/^\W*Copyright[ \t]+((?:\(c\)|©)?[^\n]*\d{4}[^\n]*)/gim)],
    licences: all(/SPDX-License-Identifier:[ \t]*([^\n]+)/g),
    ai: /^\W*AI-Made:[ \t]*(yes|no)\b/im.exec(clean)?.[1].toLowerCase() ?? null,
  };
}

/** Every REUSE.toml among the files, outermost first: [{ dir, tables }] plus the unreadable ones. */
export function readTomls(root, files) {
  const tomls = [];
  const errors = [];
  for (const file of files.filter((f) => path.posix.basename(f) === 'REUSE.toml')) {
    try {
      const tables = parseReuseToml(fs.readFileSync(path.join(root, file), 'utf8')).map((t) => ({ ...t, match: asList(t.path).map(globToRegExp) }));
      const dir = path.posix.dirname(file);
      tomls.push({ dir: dir === '.' ? '' : `${dir}/`, tables });
    } catch (e) {
      errors.push({ file, message: e.message });
    }
  }
  return { tomls: tomls.sort((a, b) => a.dir.length - b.dir.length), errors };
}

function ownTags(root, file) {
  const side = path.join(root, `${file}.license`);
  if (fs.existsSync(side)) return parseTags(fs.readFileSync(side, 'utf8'));
  if (file.toLowerCase().endsWith('.svg')) return parseTags(fs.readFileSync(path.join(root, file), 'utf8').slice(0, 4096));
  return EMPTY;
}

const tableTags = (t) => ({ authors: asList(t['SPDX-FileCopyrightText']), licences: asList(t['SPDX-License-Identifier']), ai: ['yes', 'no'].includes(t['AI-Made']) ? t['AI-Made'] : null });

/** The last matching table of each REUSE.toml that covers the file, outermost first. */
const covering = (tomls, file) => tomls
  .filter((t) => file.startsWith(t.dir))
  .map((t) => t.tables.filter((a) => a.match.some((re) => re.test(file.slice(t.dir.length)))).pop())
  .filter(Boolean);

export function reuseFor(root, tomls, file) {
  const tables = covering(tomls, file);
  const override = tables.find((t) => t.precedence === 'override');
  if (override) return tableTags(override);
  const own = ownTags(root, file);
  const aggregate = tables.filter((t) => t.precedence === 'aggregate').map(tableTags);
  const closest = [...tables].reverse().filter((t) => (t.precedence ?? 'closest') === 'closest').map(tableTags);
  const pick = (key) => {
    const first = own[key].length ? own[key] : closest.find((t) => t[key].length)?.[key] ?? [];
    return [...new Set([...aggregate.flatMap((t) => t[key]), ...first])];
  };
  return { authors: pick('authors'), licences: pick('licences'), ai: own.ai ?? [...tables].reverse().map((t) => tableTags(t).ai).find(Boolean) ?? null };
}
