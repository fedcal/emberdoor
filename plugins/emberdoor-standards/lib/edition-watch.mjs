/**
 * Has a row of the catalogue passed its day, and has a publisher brought out something newer? It reads and reports. It never
 * changes a row: that needs somebody to read the page. A program asks two places only: ISO Open Data, whose licence allows
 * it, and the version tags of public repositories. The terms of several publishers forbid programs on their pages, so a
 * person reads every other row on its day. Node standard library only.
 */
import fs from 'node:fs';
import readline from 'node:readline';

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

/** Map of a number without its publisher to its documents, from the lines of ISO Open Data. Or { why }. */
export async function readOpenData(input, wanted) {
  const byNumber = new Map();
  let count = 0;
  const lines = readline.createInterface({ input, crlfDelay: Infinity });
  for await (const l of lines) {
    if (!l.trim()) continue;
    const d = line(l);
    if (!d?.reference) return { why: 'ISO Open Data: a line is not a document' };
    count += 1;
    const m = YEAR.exec(d.reference);
    if (!m || d.supplementType || !wanted.has(plain(m[1]))) continue;
    byNumber.set(plain(m[1]), [...(byNumber.get(plain(m[1])) ?? []), { reference: d.reference, year: m[2], published: d.publicationDate, stage: d.currentStage, edition: d.edition }]);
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
  if (newer) return { newer };
  return inForce(ours.stage) ? {} : { finding: `${row.id}: ${ours.reference} is at stage ${ours.stage}, and no newer edition is there` };
}

const VERSION = /^v?(\d+(?:\.\d+)+)(?:_release)?$/;
const compare = (a, b) => a.localeCompare(b, 'en', { numeric: true });

/** The versions in the answer of "git ls-remote --tags". Drafts, dates and names such as "latest" are left out. */
export const versionsIn = (text) => text.split('\n').map((l) => VERSION.exec(l.split('refs/tags/')[1]?.trim() ?? '')?.[1]).filter(Boolean);

/** One row against the version tags of the public repository of its publisher, as far as the row says it: 1.7 covers 1.7.2. */
export function compareTags(row, text) {
  const ours = VERSION.exec(row.edition.value)?.[1];
  if (!ours) return { why: `${row.id}: its edition "${row.edition.value}" is not a version` };
  const parts = ours.split('.').length;
  const there = [...new Set(versionsIn(text).map((v) => v.split('.').slice(0, parts).join('.')))].sort(compare);
  if (!there.includes(ours)) return { why: `${row.id}: ${row.edition.tags} has no tag for ${ours}` };
  return there.at(-1) === ours ? {} : { finding: `${row.id}: ${row.edition.tags} has the version ${there.at(-1)}, and the row holds ${row.edition.value}` };
}
