/** The files the two cash-forecast scripts share. Node standard library only. */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { openingBalance } from './bank-export.mjs';
import { stateBase, stateName } from './state-folders.mjs';

/** Where the plan and the forecast are kept when no file is named, in the state folder the project has. */
export const planFile = (root) => `${stateName(root)}/economics/cash-plan.json`;
export const forecastFile = (root) => `${stateName(root)}/economics/cash-forecast.json`;

const read = (file) => fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
export const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex');

/** { value, text } or { error }. A file nobody can read is never an empty one. */
export function readJson(file, what) {
  let text;
  try { text = read(file); } catch (e) { return { error: `${what} cannot be read: ${file} (${e.code ?? e.message})` }; }
  try { return { value: JSON.parse(text), text }; } catch (e) { return { error: `${what} is not valid JSON: ${file} (${e.message})` }; }
}

/** The balance the bank shows before `start`: openingBalance() plus the hash of the export. */
export function readOpening(root, spec, start, decimals, currency) {
  if (!/^[A-Z]{3}$/.test(currency ?? '')) return { error: 'nothing says which currency the forecast is in, as a three-letter code' };
  let text;
  try { text = read(path.resolve(root, spec.file)); } catch (e) { return { error: `the bank export cannot be read: ${spec.file} (${e.code ?? e.message})` }; }
  return { ...openingBalance(text, spec, start, decimals, currency), sha256: sha256(text) };
}

/** finance.* of .emberdoor/config.json; { error } when the file is there and cannot be used. */
export function financeConfig(root) {
  const file = path.join(stateBase(root), 'config.json');
  if (!fs.existsSync(file)) return { value: {} };
  const got = readJson(file, 'the configuration');
  return got.error ? got : { value: got.value?.finance ?? {} };
}

/** --name value and bare words, with every unknown option reported. */
export function parseArgs(argv, options, flags = []) {
  const out = { rest: [], error: null };
  for (let i = 0; i < argv.length; i += 1) {
    const name = argv[i].replace(/^--/, '');
    if (!argv[i].startsWith('--')) out.rest.push(argv[i]);
    else if (flags.includes(name)) out[name] = true;
    else if (options.includes(name) && argv[i + 1] !== undefined) { out[name] = argv[i + 1]; i += 1; }
    else return { ...out, error: options.includes(name) ? `--${name} needs a value` : `unknown option ${argv[i]}` };
  }
  return out;
}
