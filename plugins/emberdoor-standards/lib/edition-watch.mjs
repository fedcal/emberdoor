/**
 * Has a row of the catalogue passed its day, and has a publisher brought out something newer? It reads and reports. It never
 * changes a row: that needs somebody to read the page. A program asks two places only: ISO Open Data, whose licence allows
 * it, and the public service that lists the version tags of repositories. The terms of several publishers forbid programs on their pages, so a
 * person reads every other row on its day. Node standard library only.
 */
import fs from 'node:fs';
import { isDay } from './catalogue.mjs';

/** A pack names the day it looked at a coming edition. After a quarter somebody looks again. */
export const PACK_DAYS = 92;
const DAY_MS = 86_400_000;
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);

/** What is past its day: rows of the catalogue, and packs that watch a coming edition. `sources` gives the address to read. */
export function expired(rows, packs, on, sources = {}) {
  return [
    ...rows.filter((r) => !(r.expires >= on)).map((r) => `${r.id}: a person had to read it again by ${r.expires ?? 'a day nobody wrote'}, at ${sources[r.edition?.source]?.url ?? 'its publisher'}`),
    ...packs.filter((p) => p.header.watch && daysBetween(p.header.watch.checkedOn, on) > PACK_DAYS).map((p) => `the pack ${p.id}: the coming edition was last looked at on ${p.header.watch.checkedOn}`),
  ];
}

/** Rows read after the day that was asked about: they say nothing of that day. */
export const readLater = (rows, on) => rows.filter((r) => r.edition?.checkedOn > on).map((r) => `${r.id}: it was read on ${r.edition.checkedOn}, after ${on}`);

const YEAR = /^(.*?):(\d{4})(?:\([A-Z]\))?$/;
/** Published and in force, or confirmed or under review: stages 60.60 to 90.93. Later ones are being withdrawn. */
const inForce = (stage) => stage >= 6060 && stage <= 9093;
/** "ISO/IEC/IEEE 12207" and "ISO 9001" as Open Data writes them, whatever the order of the publishers. */
const plain = (number) => number.replace(/^[A-Z/]+ /, '');
const line = (l) => { try { return JSON.parse(l); } catch { return null; } };

/** The lines of a stream of text or bytes. An input that breaks off throws here, where a reader of lines would not notice. */
async function* linesOf(input) {
  const decoder = new TextDecoder();
  let rest = '';
  for await (const chunk of input) {
    const parts = (rest + (typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true }))).split('\n');
    rest = parts.pop();
    yield* parts;
  }
  yield rest + decoder.decode();
}

/** Map of a number without its publisher to its documents, from the lines of ISO Open Data. Or { why }. */
export async function readOpenData(input, wanted) {
  const byNumber = new Map();
  let count = 0;
  for await (const l of linesOf(input)) {
    if (!l.trim()) continue;
    const d = line(l);
    if (!d?.reference) return { why: 'ISO Open Data: a line is not a document' };
    count += 1;
    const m = YEAR.exec(d.reference);
    if (!m || d.supplementType || !wanted.has(plain(m[1]))) continue;
    byNumber.set(plain(m[1]), [...(byNumber.get(plain(m[1])) ?? []), { reference: d.reference, year: m[2], published: isDay(d.publicationDate) ? d.publicationDate : null, stage: Number(d.currentStage), edition: d.edition }]);
  }
  return count ? { byNumber, count } : { why: 'ISO Open Data: the file holds no document' };
}
export const openFile = (file) => fs.createReadStream(file, { encoding: 'utf8' });

export const isIso = (row) => row.edition.source === 'iso-open-data';
export const wantedNumbers = (rows) => new Set(rows.filter(isIso).map((r) => plain(r.number)));

/** One ISO row against Open Data: { newer }, { finding }, { why } or {} when it still says the same. */
export function compareIso(row, byNumber) {
  const all = byNumber.get(plain(row.number));
  const year = row.edition.value.slice(0, 4);
  const ours = all?.find((d) => d.year === year);
  if (!ours) return { why: `${row.id}: ISO Open Data has no ${row.number}:${year}` };
  const newer = all.filter((d) => d.year > year && inForce(d.stage)).sort((a, b) => a.year.localeCompare(b.year)).at(-1);
  if (newer) return newer.published ? { newer } : { why: `${row.id}: ISO Open Data has the edition ${newer.year} of ${row.number}, with no day of publication` };
  return inForce(ours.stage) ? {} : { finding: `${row.id}: ${ours.reference} is at stage ${ours.stage}, and no newer edition is there` };
}

const VERSION = /^v?(\d{1,6}(?:\.\d{1,6}){1,3})(?:_release)?$/;
const TAGS_AT = /^https:\/\/api\.github\.com\/repos\/([\w-]+\/[\w-]+)\/git\/matching-refs\/tags\/$/;
const compare = (a, b) => a.localeCompare(b, 'en', { numeric: true });

/** Is this an address on the host of ISO Open Data? The licence that lets a program ask is about that file. */
export const isIsoAddress = (url) => URL.canParse(url) && new URL(url).origin === 'https://isopublicstorageprod.blob.core.windows.net' && !new URL(url).username;

/** The repository whose tags a row names, or undefined when its address is not one that this plugin asks. */
export const repositoryOf = (row) => TAGS_AT.exec(row.edition.tags)?.[1];

/** The names in the answer of the service, or { why }. The answer is data: nothing of it is repeated in the reason. */
export function tagNames(text) {
  const list = line(text);
  const whole = Array.isArray(list) && list.every((t) => typeof t?.ref === 'string' && t.ref.startsWith('refs/tags/'));
  return whole ? { names: list.map((t) => t.ref.slice('refs/tags/'.length)) } : { why: 'gave something that is not a list of tags' };
}

/** One row against the version tags of its publisher's repository, as far as the row says it: 1.7 covers 1.7.2. Drafts, dates and names such as "latest" are left out. */
export function compareTags(row, names) {
  const ours = VERSION.exec(row.edition.value)?.[1];
  if (!ours) return { why: `${row.id}: its edition "${row.edition.value}" is not a version` };
  const parts = ours.split('.').length;
  const versions = names.map((n) => VERSION.exec(n)?.[1]).filter(Boolean);
  const there = [...new Set(versions.map((v) => v.split('.').slice(0, parts).join('.')))].sort(compare);
  if (!there.includes(ours)) return { why: `${row.id}: ${repositoryOf(row)} has no tag for ${ours}` };
  return there.at(-1) === ours ? {} : { finding: `${row.id}: ${repositoryOf(row)} has the version ${there.at(-1)}, and the row holds ${row.edition.value}` };
}
