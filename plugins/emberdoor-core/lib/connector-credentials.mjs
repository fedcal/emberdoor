/**
 * Key material in a tree (ROADMAP M70, section 4.13): any `.p8` file, and any JSON file with a
 * `private_key` field, whatever the provider. Paths are reported, never a value.
 *
 * `.git` and `node_modules` are not walked and links are not followed. A directory or file that
 * cannot be read, and a JSON file over the size limit, make the result could-not-measure.
 */
import fs from 'node:fs';
import path from 'node:path';

const SKIPPED = new Set(['.git', 'node_modules']);
export const MAX_JSON_BYTES = 5 * 1024 * 1024;
const FIELD = 'private_key';

const holdsField = (node) => node !== null && typeof node === 'object'
  && Object.entries(node).some(([k, v]) => k === FIELD || holdsField(v));

/** True when a JSON text has the field. A text that does not parse is judged on its characters. */
function jsonHasField(source) {
  if (!source.includes(FIELD) && !source.includes('\\u')) return false;
  try { return holdsField(JSON.parse(source)); } catch { return /"private_key"\s*:/.test(source); }
}

/** @returns {{ findings: {file: string, what: string}[], unread: string[] }} */
export function findKeyMaterial(target) {
  const findings = [];
  const unread = [];
  const rel = (file) => (path.relative(target, file) || path.basename(file)).split(path.sep).join('/');
  const look = (file) => {
    const name = file.toLowerCase();
    if (name.endsWith('.p8')) { findings.push({ file: rel(file), what: 'a .p8 private key file' }); return; }
    if (!name.endsWith('.json')) return;
    try {
      const stat = fs.lstatSync(file);
      if (stat.isSymbolicLink()) return;
      if (stat.size > MAX_JSON_BYTES) { unread.push(`${rel(file)}: too large to read`); return; }
      if (jsonHasField(fs.readFileSync(file, 'utf8').replace(/^﻿/, ''))) findings.push({ file: rel(file), what: `a JSON file with a "${FIELD}" field` });
    } catch (e) {
      unread.push(`${rel(file)}: ${e.code || 'could not be read'}`);
    }
  };
  const walk = (dir) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { unread.push(`${rel(dir)}: ${e.code}`); return; }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (!entry.isDirectory()) look(full);
      else if (!SKIPPED.has(entry.name)) walk(full);
    }
  };
  try {
    if (fs.statSync(target).isDirectory()) walk(target);
    else if (fs.lstatSync(target).isSymbolicLink()) unread.push(`${path.basename(target)}: a link, not followed`);
    else look(target);
  } catch (e) {
    unread.push(`${target}: ${e.code || 'could not be read'}`);
  }
  return { findings, unread };
}
