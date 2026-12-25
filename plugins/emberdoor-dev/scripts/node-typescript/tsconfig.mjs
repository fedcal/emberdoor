/**
 * What a tsconfig.json says once `extends` is followed. Node standard library only.
 *
 *   openConfig(file)                 { config } or { problem }.
 *   optionOf(config, name)           { value, file, line }, {} when nobody sets it, or { problem }.
 *   configsOf(dir)                   { configs, problems }: tsconfig.json, or the projects it lists when it holds
 *                                    no code itself (`files: []` with references, as Vite and Angular write it).
 *   installedTypeScript(dirs)        the major version in node_modules, or null.
 *
 * As the compiler does it: the file itself wins, then the entries of `extends`, the last one first. A name
 * that is not a path is a package in node_modules. An entry that cannot be found is a problem only when
 * the answer depends on it: an option the file sets itself does not.
 */

import path from 'node:path';

import { lineOf, readJson, readJsonc, upwards } from './project.mjs';

const MAX_DEPTH = 20;

export function openConfig(file) {
  const { doc, text, missing, problem } = readJsonc(file);
  if (missing) return { problem: `${path.basename(file)} is not there` };
  return problem ? { problem } : { config: { file, doc, text } };
}

const isPath = (name) => /^\.{1,2}([\\/]|$)/.test(name) || path.isAbsolute(name);

function packageFiles(dir, name) {
  const base = path.join(dir, 'node_modules', ...name.split('/'));
  const field = readJson(path.join(base, 'package.json')).doc?.tsconfig;
  return [...(/\.json$/.test(name) ? [base] : [`${base}.json`]), ...(typeof field === 'string' ? [path.join(base, field)] : []), path.join(base, 'tsconfig.json')];
}

function openExtended(name, from) {
  const dir = path.dirname(from);
  const target = path.resolve(dir, name);
  const files = isPath(name) ? (/\.json$/.test(name) ? [target] : [`${target}.json`]) : upwards(dir).flatMap((d) => packageFiles(d, name));
  for (const file of files) {
    const { doc, text, missing, problem } = readJsonc(file);
    if (doc) return { config: { file, doc, text } };
    if (!missing) return { problem };
  }
  return { problem: `"extends" names ${name}, which is not here${isPath(name) ? '' : ': install the packages first'}` };
}

export function optionOf(config, name, depth = 0) {
  const own = config.doc.compilerOptions?.[name];
  if (own !== undefined) return { value: own, file: config.file, line: lineOf(config.text, name) };
  if (depth === MAX_DEPTH) return { problem: '"extends" goes in a circle or is too deep' };
  const entries = [config.doc.extends ?? []].flat();
  if (entries.some((e) => typeof e !== 'string')) return { problem: `"extends" in ${path.basename(config.file)} is not a name or a list of names` };
  for (const entry of entries.reverse()) {
    const { config: parent, problem } = openExtended(entry, config.file);
    if (problem) return { problem };
    const found = optionOf(parent, name, depth + 1);
    if (found.problem || found.value !== undefined) return found;
  }
  return {};
}

const onlyLists = ({ doc }) => Array.isArray(doc.files) && doc.files.length === 0 && Array.isArray(doc.references) && doc.references.length > 0 && !doc.include;

/** A listed project beside the file is opened; one in another directory has its own package, and is named. */
function openListed(dir, reference) {
  const name = typeof reference?.path === 'string' ? reference.path : null;
  if (!name) return { problem: 'an entry of "references" has no path' };
  const target = path.resolve(dir, name);
  if (path.dirname(target) !== dir || !/\.json$/.test(target)) return { problem: `tsconfig.json lists a project in ${name}: run this there too, with --at` };
  return openConfig(target);
}

export function configsOf(dir) {
  const own = openConfig(path.join(dir, 'tsconfig.json'));
  if (own.problem) return { configs: [], problems: [own.problem] };
  if (!onlyLists(own.config)) return { configs: [own.config], problems: [] };
  const listed = own.config.doc.references.map((r) => openListed(dir, r));
  return { configs: listed.flatMap((l) => (l.config ? [l.config] : [])), problems: listed.flatMap((l) => (l.problem ? [l.problem] : [])) };
}

export function installedTypeScript(dir) {
  for (const d of upwards(dir)) {
    const major = /^(\d+)\./.exec(readJson(path.join(d, 'node_modules', 'typescript', 'package.json')).doc?.version ?? '');
    if (major) return Number(major[1]);
  }
  return null;
}
