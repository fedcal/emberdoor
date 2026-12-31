/**
 * Do the language files of a folder hold the same keys? (ROADMAP M104, REQ-ECCS-019, REQ-K410E-022.)
 *
 * Read: JSON and ARB, as `en.json`, `app_en.arb` or `en/common.json`. Other files in a language folder, such as pages,
 * are compared by name. PO, YAML, XLIFF and the like are named and not read. No text is ever returned: it
 * may be private, and the key is enough to find it.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pluralForms, shapeOf } from './text.mjs';

export const FORMS = Object.freeze(['NFC', 'NFD', 'NFKC', 'NFKD']);
const READ = new Set(['.json', '.arb']);
const NOT_READ = new Set(['.po', '.pot', '.yml', '.yaml', '.xlf', '.xliff', '.properties', '.strings', '.resx', '.ts', '.js', '.mjs', '.php']);
const MAX_BYTES = 10 * 1024 * 1024;
const MAX_FILES = 20_000;
const PLURAL_KEY = /^(.*)_(zero|one|two|few|many|other)$/s;

const canonical = (tag) => { try { return Intl.getCanonicalLocales(tag.replaceAll('_', '-'))[0]; } catch { return null; } };
/** A language Node knows, so that `app.json` is not taken for one. */
const known = (tag) => { const c = canonical(tag); return c && Intl.PluralRules.supportedLocalesOf([c]).length ? c : null; };

function filesUnder(dir, below = '') {
  return fs.readdirSync(path.join(dir, below), { withFileTypes: true }).flatMap((e) => {
    const rel = path.posix.join(below, e.name);
    if (e.name.startsWith('.')) return [];
    return e.isDirectory() ? filesUnder(dir, rel) : e.isFile() ? [rel] : [];
  });
}

/** `{ languages: Map tag -> Map name -> path shown, leftOut }`: `name` is the same in every language. */
function layout(dir, named) {
  const languages = new Map();
  const leftOut = [];
  const isOne = (tag) => (named.has(canonical(tag)) ? canonical(tag) : known(tag));
  const add = (tag, name, shown) => { if (!languages.has(tag)) languages.set(tag, new Map()); languages.get(tag).set(name, shown); };
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    if (e.isDirectory()) {
      const tag = isOne(e.name);
      if (!tag) { leftOut.push(`${e.name}/`); continue; }
      if (!languages.has(tag)) languages.set(tag, new Map());
      for (const rel of filesUnder(path.join(dir, e.name))) add(tag, rel, `${e.name}/${rel}`);
    } else if (e.isFile()) {
      const ext = path.extname(e.name);
      const stem = e.name.slice(0, -ext.length || undefined);
      // The whole name, or what follows a `_`, `.` or `-`: app_en.arb, messages.pt-BR.json.
      const at = [0, ...[...stem.matchAll(/[_.-]/g)].map((m) => m.index + 1)].find((i) => isOne(stem.slice(i)));
      if (at === undefined || !(READ.has(ext) || NOT_READ.has(ext))) leftOut.push(e.name);
      else add(isOne(stem.slice(at)), `${stem.slice(0, at)}*${ext}`, e.name);
    }
  }
  return { languages, leftOut };
}

/** key -> string, or throws with the reason. */
function strings(file) {
  if (fs.statSync(file).size > MAX_BYTES) throw new Error(`it is over ${MAX_BYTES} bytes`);
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(fs.readFileSync(file)); } catch (e) { throw new Error(e.code ?? 'it is not UTF-8'); }
  let doc;
  try { doc = JSON.parse(text); } catch { throw new Error('it is not JSON'); }
  if (doc === null || typeof doc !== 'object' || Array.isArray(doc)) throw new Error('it is not a JSON object');
  const found = new Map();
  const walk = (value, key) => {
    if (typeof value === 'string') found.set(key, value);
    else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) walk(v, key ? `${key}.${k}` : k);
  };
  walk(path.extname(file) === '.arb' ? Object.fromEntries(Object.entries(doc).filter(([k]) => !k.startsWith('@'))) : doc, '');
  return found;
}

/** The keys a language must have: a plural of the source becomes the forms this language uses. */
function wanted(source, forms) {
  const plural = (key) => { const m = PLURAL_KEY.exec(key); return m && source.has(`${m[1]}_other`) ? m : null; };
  const keys = new Map();
  for (const key of source.keys()) {
    const m = plural(key);
    if (!m) keys.set(key, key);
    else for (const form of forms) keys.set(`${m[1]}_${form}`, source.has(`${m[1]}_${form}`) ? `${m[1]}_${form}` : `${m[1]}_other`);
  }
  // A form the language does not count with is allowed, not asked for: `_zero` often is.
  return { keys, allowed: (key) => keys.has(key) || Boolean(plural(key)) };
}

function compare(source, target, { forms, form }) {
  const said = [];
  const { keys, allowed } = wanted(source, forms);
  let same = 0;
  for (const [key, from] of keys) {
    if (!target.has(key)) { said.push(`${key} is missing`); continue; }
    same += 1;
    const a = shapeOf(source.get(from));
    const b = shapeOf(target.get(key));
    // A singular may leave its number out ("one item"), so a plural key is held only to what it adds.
    const lost = PLURAL_KEY.test(key) && from !== key.replace(PLURAL_KEY, '$1_other') ? [] : [...a.names].filter((n) => !b.names.has(n));
    const added = [...b.names].filter((n) => !a.names.has(n));
    if (lost.length) said.push(`${key} does not have the placeholder ${lost.join(', ')}`);
    if (added.length) said.push(`${key} has a placeholder the source does not have: ${added.join(', ')}`);
    const without = [...new Set(b.plurals.flatMap((has) => forms.filter((f) => !has.includes(f))))];
    if (without.length) said.push(`${key} has no plural form ${without.join(', ')}`);
  }
  for (const key of target.keys()) if (!allowed(key)) said.push(`${key} is not in the source`);
  return { said: [...said, ...inForm(target, form)], same, of: keys.size };
}

const inForm = (map, form) => (form ? [...map].filter(([, v]) => v.normalize(form) !== v).map(([k]) => `${k} is not in ${form}`) : []);

/** `{ found, unread, languages, pages, leftOut }`, or `{ stopped }` when there is nothing to compare. */
export function checkLocales(dir, { source, targets = null, form = null }) {
  const named = new Set([source, ...(targets ?? [])].map(canonical));
  if (named.has(null)) return { stopped: 'a language name is not valid: use names such as en, it or pt-BR' };
  let place;
  try { place = layout(dir, named); } catch (e) { return { stopped: `the folder cannot be read (${e.code ?? 'error'})` }; }
  const from = place.languages.get(canonical(source));
  if (!from) return { stopped: `no file or folder of the source language ${source} was found` };
  const others = targets ? targets.map(canonical) : [...place.languages.keys()].filter((l) => l !== canonical(source));
  const absent = others.filter((l) => !place.languages.has(l));
  if (absent.length) return { stopped: `no file or folder of ${absent.join(', ')} was found` };
  if (!others.length) return { stopped: 'there is only the source language' };
  if ([...place.languages.values()].reduce((n, m) => n + m.size, 0) > MAX_FILES) return { stopped: `there are more than ${MAX_FILES} files` };

  const found = [];
  const unread = [];
  const read = (shown) => { try { return strings(path.join(dir, shown)); } catch (e) { unread.push(`${shown} cannot be read: ${e.message}`); return null; } };
  const texts = new Map();
  for (const [name, shown] of from) {
    const ext = path.extname(name);
    if (NOT_READ.has(ext)) unread.push(`${shown} cannot be read: ${ext} files are not supported`);
    else if (READ.has(ext)) texts.set(name, read(shown));
    if (texts.get(name)) found.push(...inForm(texts.get(name), form).map((s) => `${shown}: ${s}`));
  }
  const languages = others.map((language) => {
    const files = place.languages.get(language);
    const count = { language, same: 0, of: 0, pages: 0 };
    for (const [name, shown] of from) {
      const its = files.get(name);
      const text = texts.get(name);
      if (!its) {
        found.push(`${shown.includes('/') ? `${language}/${name}` : name.replace('*', language)} is missing`);
        count.of += text ? wanted(text, pluralForms(language)).keys.size : 0;
      } else if (!texts.has(name)) {
        if (NOT_READ.has(path.extname(name))) unread.push(`${its} cannot be read: ${path.extname(name)} files are not supported`);
        else count.pages += 1;
      } else {
        const mine = read(its);
        if (!mine || !text) continue;
        const r = compare(text, mine, { forms: pluralForms(language), form });
        found.push(...r.said.map((s) => `${its}: ${s}`));
        count.same += r.same;
        count.of += r.of;
      }
    }
    for (const [name, shown] of files) if (!from.has(name)) found.push(`${shown} is not in the source`);
    return count;
  });
  const pages = [...from.keys()].filter((n) => !READ.has(path.extname(n)) && !NOT_READ.has(path.extname(n))).length;
  const keys = [...texts.values()].reduce((n, t) => n + (t?.size ?? 0), 0);
  if (!keys && !pages && !unread.length) return { stopped: 'the source language holds no text' };
  return { found, unread, languages, pages, keys, leftOut: place.leftOut };
}
