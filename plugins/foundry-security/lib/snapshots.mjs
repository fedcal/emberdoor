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

const MAX_BYTES = 128 * 1024 * 1024;
const CVE = /^CVE-\d{4}-\d{4,19}$/;
const dayOf = (text) => /\d{4}-\d{2}-\d{2}/.exec(text ?? '')?.[0] ?? null;

function textOf(bytes) {
  const raw = bytes[0] === 0x1f && bytes[1] === 0x8b ? gunzipSync(bytes, { maxOutputLength: MAX_BYTES }) : bytes;
  return new TextDecoder('utf-8', { fatal: true }).decode(raw);
}

export function readKev(bytes) {
  let doc;
  try { doc = JSON.parse(textOf(bytes)); } catch (e) { return { error: `it cannot be read as JSON (${e.message})` }; }
  const list = doc?.vulnerabilities;
  if (!Array.isArray(list) || !list.length) return { error: 'it holds no list of vulnerabilities' };
  if (doc.count !== list.length) return { error: `it announces ${doc.count} entries and holds ${list.length}: the copy is not whole` };
  if (list.some((v) => !CVE.test(v?.cveID) || !dayOf(v.dateAdded))) return { error: 'an entry has no CVE number or no date' };
  if (!dayOf(doc.dateReleased)) return { error: 'it does not say when it was released' };
  return { ok: true, date: dayOf(doc.dateReleased), byCve: new Map(list.map((v) => [v.cveID, v])) };
}

const share = (text) => (/^(0(\.\d+)?|1(\.0+)?|\d(\.\d+)?e-\d+)$/i.test(text) ? Number(text) : null);

/** Only the lines of the wanted CVEs are taken apart: the whole list has hundreds of thousands. */
export function readEpss(bytes, wanted, parseCsv) {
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
    if (wanted.has(row.cve)) byCve.set(row.cve, { probability, percentile });
  }
  return { ok: true, date: dayOf(comments.map((c) => /score_date:\s*(\S+)/.exec(c)?.[1]).find(Boolean)), byCve };
}

/** `rows` come from a clean register. Each list must be there once, and its own date must fit the day recorded. */
export function loadSnapshots(rows, { root, wanted, parseCsv }) {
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
    const dayAfter = new Date(Date.parse(`${row.downloadedOn}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
    if (got.ok && got.date && got.date > dayAfter) got = { error: `it says ${got.date}, later than the day recorded for its download (${row.downloadedOn})` };
    if (got.error) out.problems.push(`${row.file}: ${got.error}`);
    else out[list] = { ...got, file: row.file, downloadedOn: row.downloadedOn, expires: row.expires };
  }
  return out;
}
