/**
 * The catalogue of standards (ROADMAP 4.14.1): reads it and says what is wrong with a row. Every value was read somewhere
 * on a day, or is "unknown" with where somebody looked and the question that is open. Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDay } from './catalogue.mjs';
import { textOf } from './files.mjs';
import { isIsoAddress, repositoryOf } from './edition-watch.mjs';

export const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CATALOGUE = path.join(PLUGIN_ROOT, 'data', 'standards-catalogue.json');
export const CLASSES = ['mss', 'requirements', 'guidance', 'framework', 'law'];
export const CERTIFIABLE = ['certification', 'attestation', 'assessment', 'self-declared', 'none'];
const OBSERVABLE = ['full', 'partial', 'none'];
const CONFIDENCE = ['high', 'medium', 'low'];
const PACK = /^(none|planned:M\d+|shipped:[a-z0-9][a-z0-9-]*)$/;

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v) => typeof v === 'string' && v.trim() !== '';
const isTexts = (v) => Array.isArray(v) && v.every(isText);
export const packOf = (row) => (String(row.pack).startsWith('shipped:') ? row.pack.slice(8) : null);

/** { value } of a JSON file, or { why }. */
export function readJson(file) {
  const { text, why } = textOf(file);
  if (why) return { why: `${file} ${why}` };
  try { return { value: JSON.parse(text) }; } catch (e) { return { why: `${file} is not JSON (${e.message})` }; }
}

/** What is wrong with one value: it has a source and a day, or is unknown with a search and a question. */
function wrongValue(name, v, sources, allowed) {
  if (!isObject(v) || !isText(v.value)) return [`has no ${name}`];
  const wrong = isDay(v.checkedOn) ? [] : [`${name}: needs the day it was read, "checkedOn"`];
  if (v.value === 'unknown') {
    if (!isTexts(v.searched) || !v.searched.length) wrong.push(`${name}: is unknown and does not say where somebody looked, "searched"`);
    else wrong.push(...v.searched.filter((s) => !Object.hasOwn(sources, s)).map((s) => `${name}: searched "${s}", which the file does not describe`));
    if (!isText(v.question)) wrong.push(`${name}: is unknown and leaves no question`);
    return wrong;
  }
  if (!isText(v.source)) wrong.push(`${name}: has no source`);
  else if (!Object.hasOwn(sources, v.source)) wrong.push(`${name}: the source "${v.source}" is not described in the file`);
  if (allowed && !allowed.includes(v.value)) wrong.push(`${name}: "${v.value}" is not one of ${allowed.join(', ')}`);
  if (allowed && !CONFIDENCE.includes(v.confidence)) wrong.push(`${name}: needs a confidence: ${CONFIDENCE.join(', ')}`);
  return wrong;
}

function wrongLaw(row, legal) {
  const wrong = row.pack === 'none' ? [] : ['is a law and names a pack here: a law stays in the legal packs'];
  if (!Array.isArray(row.legalLinks)) return [...wrong, 'is a law and has no "legalLinks", which may be empty'];
  if (!row.legalLinks.length && !isText(row.packReason)) wrong.push('is a law without a link, and does not say why');
  return legal ? [...wrong, ...row.legalLinks.filter((l) => !legal.has(l)).map((l) => `links to ${l}, which no legal pack holds`)] : wrong;
}

/** The controls that a shipped pack holds for this row: those its fact of adoption brings in. */
const controlsFor = (row, pack) => pack.controls.filter((c) => ['allOf', 'anyOf'].some((k) => c.appliesWhen?.[k]?.includes(row.adopts)));

function wrongPack(row, packs) {
  const id = packOf(row);
  if (!id || !packs) return [];
  const pack = packs.get(id);
  if (!pack) return [`names the pack ${id}, which this plugin does not ship`];
  const controls = controlsFor(row, pack);
  if (!controls.length) return [`names the pack ${id}, which holds no control for ${row.adopts ?? 'it: the row has no "adopts"'}`];
  const other = [...new Set(controls.map((c) => c.edition).filter((e) => e !== row.edition?.value))];
  return [
    ...other.map((e) => `says edition ${row.edition?.value}, and the pack ${id} was written for ${e}`),
    ...(row.class?.value === 'guidance' ? controls.filter((c) => c.normative !== 'guidance').map((c) => `is guidance, and the pack holds ${c.controlId} as a ${c.normative}`) : []),
  ];
}

/** A program asks these addresses, so each is written out, and on a service this plugin knows. */
const wrongTags = (row) => (row.edition?.tags === undefined || repositoryOf(row) ? [] : ['edition: "tags" is not an address of the version tags of a public repository']);

function wrongRow(row, { ids, sources, domains, packs, legal }) {
  if (!isObject(row)) return ['is not an object'];
  const wrong = ['id', 'publisher', 'number', 'title'].filter((k) => !isText(row[k])).map((k) => `has no ${k}`);
  if (ids.filter((id) => id === row.id).length > 1) wrong.push('has the id of another row');
  wrong.push(...wrongValue('edition', row.edition, sources), ...wrongTags(row), ...wrongValue('class', row.class, sources, CLASSES), ...wrongValue('certifiable', row.certifiable, sources, CERTIFIABLE));
  if (!isTexts(row.domains) || !row.domains.length) wrong.push('has no domain');
  else wrong.push(...row.domains.filter((d) => !domains.includes(d)).map((d) => `names the domain "${d}", which the file does not list`));
  if (!isText(row.owner?.value)) wrong.push('has no owner');
  if (!OBSERVABLE.includes(row.repoObservable)) wrong.push(`needs repoObservable: ${OBSERVABLE.join(', ')}`);
  if (!PACK.test(row.pack ?? '')) wrong.push('needs a pack: none, planned:<milestone> or shipped:<pack>');
  else if (row.pack === 'none' && !isText(row.packReason)) wrong.push('has no pack, and does not say why');
  if (!Array.isArray(row.flows)) wrong.push('has no list of flows, which may be empty');
  if (!isDay(row.expires)) wrong.push('needs the last day it holds, "expires"');
  return [...wrong, ...(row.class?.value === 'law' ? wrongLaw(row, legal) : []), ...wrongPack(row, packs)];
}

/** What is wrong in a catalogue. `packs` and `legal` may be absent: what needs them is then not looked at. */
export function wrongIn(catalogue, { packs, legal } = {}) {
  if (!isObject(catalogue) || !Array.isArray(catalogue.rows) || !catalogue.rows.length || !isObject(catalogue.sources) || !isTexts(catalogue.domains)) return null;
  const { rows, sources, domains } = catalogue;
  const ids = rows.map((r) => r?.id);
  const context = { ids, sources, domains, packs, legal };
  const covered = new Set(rows.flatMap((r) => (Array.isArray(r?.domains) ? r.domains : [])));
  return [
    ...Object.entries(sources).filter(([, s]) => !isText(s?.title) || !/^https?:\/\//.test(s?.url ?? '')).map(([k]) => `the source ${k}: needs a title and an address`),
    ...(sources['iso-open-data'] && !isIsoAddress(sources['iso-open-data'].url) ? ['the source iso-open-data: is not on the host of ISO Open Data'] : []),
    ...rows.flatMap((row, i) => wrongRow(row, context).map((w) => `${isText(row?.id) ? row.id : `row ${i + 1}`}: ${w}`)),
    ...domains.filter((d) => !covered.has(d)).map((d) => `the domain ${d}: no row`),
  ];
}

/** Map of pack id to { pack, controls } in a folder, or { why }. */
export function packsIn(dir) {
  let names;
  try { names = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort(); } catch (e) { return { why: `${dir} cannot be read (${e.code ?? e.message})` }; }
  const packs = new Map();
  for (const name of names) {
    const { value, why } = readJson(path.join(dir, name));
    if (why) return { why };
    if (!isText(value?.pack?.id) || !Array.isArray(value?.controls)) return { why: `${name} is not a pack` };
    packs.set(value.pack.id, value);
  }
  return packs.size ? { packs } : { why: `${dir} holds no pack` };
}

/** Set of <pack>#<control> for the links of a law. */
export const controlLinks = (packs) => new Set([...packs].flatMap(([id, p]) => p.controls.map((c) => `${id}#${c.controlId}`)));
