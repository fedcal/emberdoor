/**
 * Read a saved copy of a public vulnerability list. The user downloads it, this file never does.
 *
 *   readKev(bytes)                 { ok, date, byCve: Map } or { error }
 *   readEpss(bytes, wanted, csv)   { ok, date, byCve: Map } or { error }
 *   loadSnapshots(rows, opts)      { kev, epss, problems[] }
 *
 * KEV fields are those of the schema CISA publishes beside the catalogue (cveID, dateAdded, dueDate,
 * knownRansomwareCampaignUse). EPSS holds cve, epss (a probability from 0 to 1) and percentile (the share of
 * scored vulnerabilities with the same score or a lower one). Any doubt about a file is an error, because a
 * vulnerability missing from half a list looks exactly like one that is not on it.
 */

import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';

import { isDay } from './plain-values.mjs';

const MAX_BYTES = 128 * 1024 * 1024;
const DAY = 86_400_000;
const CVE = /^CVE-\d{4}-\d{4,19}$/;
const dayOf = (text) => [String(text ?? '').slice(0, 10)].find(isDay) ?? null;
const packed = (bytes) => bytes[0] === 0x1f && bytes[1] === 0x8b;
const textOf = (bytes) => new TextDecoder('utf-8', { fatal: true }).decode(packed(bytes) ? gunzipSync(bytes, { maxOutputLength: MAX_BYTES }) : bytes);

export function readKev(bytes) {
  let doc;
  try { doc = JSON.parse(textOf(bytes)); } catch (e) { return { error: `it cannot be read as JSON (${e.message})` }; }
  const list = doc?.vulnerabilities;
  if (!Array.isArray(list) || !list.length) return { error: 'it holds no list of vulnerabilities' };
  if (doc.count !== list.length) return { error: `it announces ${doc.count} entries and holds ${list.length}: the copy is not whole` };
  const wrong = list.find((v) => !CVE.test(v?.cveID) || !dayOf(v.dateAdded));
  if (wrong) return { error: CVE.test(wrong.cveID) && wrong.dateAdded ? `dateAdded of ${wrong.cveID} says ${JSON.stringify(wrong.dateAdded).slice(0, 40)}, which is not a day of the calendar` : 'an entry has no CVE number or no date' };
  return { ok: true, date: dayOf(doc.dateReleased), byCve: new Map(list.map((v) => [v.cveID, v])) };
}

const share = (text) => (/^(0(\.\d+)?|1(\.0+)?|\d(\.\d+)?e-\d+)$/i.test(text) ? Number(text) : null);

/**
 * Only the lines of the wanted CVEs are taken apart: the whole list has hundreds of thousands. The file is read packed,
 * as FIRST publishes it: a cut packed file does not unpack, while a cut text file looks like a shorter list.
 */
export function readEpss(bytes, wanted, parseCsv) {
  if (!packed(bytes)) return { error: 'it is not the packed .csv.gz file: an unpacked one can be cut with nobody noticing. Save it as it is downloaded' };
  let text;
  try { text = textOf(bytes); } catch (e) { return { error: `it cannot be read (${e.message})` }; }
  const lines = text.split(/\r?\n/).filter((l) => l !== '');
  const comments = lines.filter((l) => l.startsWith('#'));
  const [head, ...body] = lines.filter((l) => !l.startsWith('#'));
  if (!body.length) return { error: 'it holds no scores' };
  const picked = body.filter((l) => wanted.has(l.split(',', 1)[0].replaceAll('"', '').trim()));
  const parsed = parseCsv([head, ...picked, body[0], body.at(-1)].join('\n'), { header: true });
  if (!parsed.ok || !['cve', 'epss', 'percentile'].every((c) => parsed.header.includes(c))) return { error: 'its columns are not cve, epss and percentile, or a line is cut' };
  const byCve = new Map();
  for (const row of parsed.value) {
    const [probability, percentile] = [share(row.epss), share(row.percentile)];
    if (!CVE.test(row.cve) || probability === null || percentile === null) return { error: `the line of ${JSON.stringify(row.cve.slice(0, 40))} does not hold a CVE number and two numbers from 0 to 1` };
    const before = byCve.get(row.cve);
    if (before && (before.probability !== probability || before.percentile !== percentile)) return { error: `it holds two different scores for ${row.cve}` };
    if (wanted.has(row.cve)) byCve.set(row.cve, { probability, percentile });
  }
  return { ok: true, date: dayOf(comments.map((c) => /score_date:\s*(\S+)/.exec(c)?.[1]).find(Boolean)), byCve };
}

/** The date inside the list decides how old it is: a list downloaded today can be years old. No date is no answer. */
function ageProblem({ date }, row, { today, maxAgeDays }) {
  const at = (day) => Date.parse(`${day}T00:00:00Z`);
  if (!date || Number.isNaN(at(date))) return 'it does not say its own date, so nobody can tell how old it is';
  if (at(date) > at(row.downloadedOn) + DAY) return `it says ${date}, later than the day recorded for its download (${row.downloadedOn})`;
  const age = Math.round((at(today) - at(date)) / DAY);
  return age <= maxAgeDays ? null : `it is dated ${date}, ${age} days ago, and your limit is ${maxAgeDays}: download a fresh copy`;
}

/**
 * `rows` come from a clean register. Each list must be there once, whole, and young enough.
 * `limits` is { kev, epss } in days, `today` the day of the check.
 */
export function loadSnapshots(rows, { root, wanted, parseCsv, today, limits }) {
  const out = { problems: [] };
  for (const list of ['kev', 'epss']) {
    const row = rows.find((r) => r.list === list);
    if (!row) { out.problems.push(`no copy of the ${list} list is recorded`); continue; }
    let got;
    try {
      const bytes = fs.readFileSync(path.join(root, row.file));
      if (bytes.length > MAX_BYTES) got = { error: 'it is larger than such a list can be' };
      else got = list === 'kev' ? readKev(bytes) : readEpss(bytes, wanted, parseCsv);
    } catch (e) { got = { error: `it cannot be read (${e.code ?? e.message})` }; }
    const problem = got.error ?? ageProblem(got, row, { today, maxAgeDays: limits[list] });
    if (problem) out.problems.push(`${row.file}: ${problem}`);
    else out[list] = { ...got, file: row.file, downloadedOn: row.downloadedOn, expires: row.expires, maxAgeDays: limits[list] };
  }
  return out;
}
