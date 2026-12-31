// The files the experience checks read. A file that cannot be read is not measured.
import fs from 'node:fs';
import path from 'node:path';

import { isObject, readJson } from './report.mjs';

export function json(args, out, name) {
  const got = readJson(path.resolve(args.root, name));
  if (!got.error && isObject(got.value)) return got.value;
  out.unmeasured.push(`${name} ${got.error ?? 'is not a JSON object'}`);
  return null;
}

/** Is this a file inside the project? */
export function inProject(root, name) {
  if (typeof name !== 'string' || !name) return false;
  const file = path.resolve(root, name);
  if (path.relative(root, file).startsWith('..')) return false;
  try { return fs.statSync(file).isFile(); } catch { return false; }
}
