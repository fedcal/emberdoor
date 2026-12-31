/**
 * Has a row of the catalogue passed its day, and has a publisher brought out something newer? It reads and reports. It never
 * changes a row: that needs somebody to read the page. Node standard library only.
 */
import fs from 'node:fs';
import readline from 'node:readline';

/** A pack names the day it looked at a coming edition. After a quarter somebody looks again. */
export const PACK_DAYS = 92;
const DAY_MS = 86_400_000;
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);

/** What is past its day: rows of the catalogue, and packs that watch a coming edition. */
export function expired(rows, packs, on) {
  return [
    ...rows.filter((r) => !(r.expires >= on)).map((r) => `${r.id}: had to be read again by ${r.expires ?? 'a day nobody wrote'}`),
    ...packs.filter((p) => p.header.watch && daysBetween(p.header.watch.checkedOn, on) > PACK_DAYS).map((p) => `the pack ${p.id}: the coming edition was last looked at on ${p.header.watch.checkedOn}`),
  ];
}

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

/** The highest version among the folders of a listing, such as 04.01.01_60 at ETSI. */
const newestIn = (text) => [...text.matchAll(/\b(\d{2}\.\d{2}\.\d{2})_/g)].map((m) => m[1]).sort().at(-1) ?? null;

/**
 * One other row against its publisher's page. The page must still name the edition, in the words of `onPage` when the page
 * writes it another way. A listing of versions says more: `newestOnPage` is the highest one we read. Nothing else is concluded.
 */
export function comparePage(row, page) {
  const text = page.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const { value, onPage = value, newestOnPage } = row.edition;
  if (newestOnPage) {
    const newest = newestIn(page);
    if (!newest) return { why: `${row.id}: the listing of the publisher names no version` };
    return newest === newestOnPage ? {} : { finding: `${row.id}: the newest version in the listing is ${newest}, and the row was read at ${newestOnPage}` };
  }
  return text.includes(onPage) ? {} : { finding: `${row.id}: the page of the publisher no longer names "${onPage}". Read it` };
}
