/**
 * Briefs (ROADMAP M128, brief.v1): `emberdoor brief check <copy file>...`.
 *
 *   briefCommand(args, { root, cwd })  does each text name a brief that is there, valid, and meant for a text?
 *
 * A text names its brief in front matter (`brief: <id>`), a JSON file in a top-level "brief". A brief is kept in
 * briefs/<id>.json in the state folder. Exit 0: each text answers a brief. 1: one does not. 2: could not measure, also
 * when another file has a finding. Whether the text keeps to its brief is for a reader. Node standard library only.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { artifactProblems } from './contract-rules.mjs';
import { loadSchema, oneLine, parseFrontmatter } from './emberdoor.mjs';
import { readText, why } from './read-whole.mjs';
import { stateBase } from './state-folders.mjs';

const SCHEMAS = fileURLToPath(new URL('../schemas/', import.meta.url));
const USAGE = 'usage: emberdoor brief check <copy file>...';
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
/** Purposes of a brief that a text can answer. */
const FOR_TEXT = ['copy', 'announcement'];

const unread = (message) => Object.assign(new Error(message), { unread: true });
function textOf(file, shown) {
  try { return readText(file).replace(/^\uFEFF/, ''); } catch (err) { throw Object.assign(unread(`${shown} cannot be read (${why(err)})`), { missing: err.code === 'ENOENT' }); }
}
function jsonOf(file, shown) {
  const text = textOf(file, shown);
  try { return JSON.parse(text); } catch { throw unread(`${shown} is not JSON`); }
}

/** What keeps this text from answering a brief, or null with the id. Throws when it cannot be told. */
function answers(root, file, shown) {
  const id = path.extname(file).toLowerCase() === '.json' ? jsonOf(file, shown)?.brief : parseFrontmatter(textOf(file, shown)).data.brief;
  if (id === undefined || id === null || id === '') return { problem: 'names no brief: write "brief: <id>" in its front matter, or "brief" in the JSON' };
  if (!ID.test(String(id))) return { problem: `"${oneLine(String(id)).slice(0, 80)}" is not the id of a brief` };
  const name = `briefs/${id}.json`;
  let brief;
  try { brief = jsonOf(path.join(stateBase(root), 'briefs', `${id}.json`), name); } catch (err) {
    if (err.missing) return { problem: `there is no brief "${id}" (${name} in the state folder)` };
    throw err;
  }
  const wrong = artifactProblems('brief.v1', loadSchema('brief.v1', SCHEMAS), brief);
  if (wrong.length) return { problem: `the brief "${id}" is not valid: ${wrong.slice(0, 3).join('; ')}` };
  if (brief.id !== String(id)) return { problem: `${name} is another brief: its id is "${brief.id}"` };
  if (!FOR_TEXT.includes(brief.purpose)) return { problem: `the brief "${id}" is for ${brief.purpose}, not for a text` };
  return { id };
}

export function briefCommand([sub, ...files], { root, cwd = process.cwd(), out = console.log, errOut = console.error }) {
  if (sub !== 'check' || !files.length || files.some((f) => f.startsWith('--'))) { errOut(USAGE); return 2; }
  let code = 0;
  for (const shown of files) {
    try {
      const { id, problem } = answers(root, path.resolve(cwd, shown), shown);
      out(`${oneLine(shown)}: ${problem ?? `answers the brief "${id}"`}`);
      if (problem) code = Math.max(code, 1);
    } catch (err) {
      if (!err.unread) throw err;
      errOut(`could not measure: ${oneLine(err.message)}`);
      code = 2;
    }
  }
  if (code === 0) out('This says that a brief is there. It does not say that the text keeps to it: compare the claims and the mandatory points.');
  return code;
}
