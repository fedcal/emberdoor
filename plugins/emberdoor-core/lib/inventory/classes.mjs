/**
 * What a path is, by its name alone: its class and its language, from data/inventory-rules.json.
 * Pure but for the reading of that file.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RULES_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'data', 'inventory-rules.json');

let rulesCache = null;
export function loadRules() {
  if (!rulesCache) {
    const raw = JSON.parse(fs.readFileSync(RULES_FILE, 'utf8'));
    rulesCache = {
      ...raw,
      classes_: raw.classes.map(([name, list, kind]) => [name, list.map((p) => new RegExp(p, kind === 'exact-case' ? '' : 'i'))]),
      sensitive_: raw.sensitiveNames.map((p) => new RegExp(p, 'i')),
      byExtension_: new Map(Object.entries(raw.languages).flatMap(([lang, exts]) => exts.map((e) => [e, lang]))),
    };
  }
  return rulesCache;
}

export const languageOf = (rel, rules = loadRules()) => rules.byExtension_.get(/\.([A-Za-z0-9]+)$/.exec(rel)?.[1].toLowerCase()) ?? null;

/** `app.env.js` is code and `.env.js` is an environment file: only the second starts as one. */
const isCodeOnly = (rel, rules) => languageOf(rel, rules) !== null && !/(?:^|\/)\.env[^/]*(?:$|\/[^/]*$)/i.test(rel);

export function classOf(rel, rules = loadRules()) {
  const found = rules.classes_.find(([name, list]) => list.some((re) => re.test(rel)) && !(name === 'environment' && isCodeOnly(rel, rules)))?.[0];
  return found ?? (languageOf(rel, rules) ? 'source' : 'other');
}

/** A word of the name that recalls an environment, whatever the class of the file. */
export const recallsEnvironment = (rel) => rel.normalize('NFKC').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^\p{L}]+/u).some((w) => /^env(?!elop|oy|y|ious|iabl|ision|isag|enom)|env$/.test(w));

export const isCompose = (rel) => /(^|\/)(docker-)?compose[^/]*\.ya?ml$/i.test(rel);
export const isDockerfile = (rel) => /(^|\/)([^/]*\.)?(dockerfile|containerfile)(\.[^/]*)?$/i.test(rel);
export const isYaml = (rel) => /\.ya?ml$/i.test(rel);
