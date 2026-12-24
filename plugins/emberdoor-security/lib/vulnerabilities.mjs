/**
 * Join triaged vulnerabilities with the saved lists and put them in three groups. Pure: no file, no network.
 *
 *   triage(rows, { kev, epss }, doubted)   { reachable[], undetermined[], unreachable[], closed, findings[] }
 *   toFinding(entry)              a finding.v1 object for one reachable, open row
 *
 * ORDER inside a group: known to be exploited, publicly exposed, higher EPSS probability, then the id. The CVSS
 * score is printed and never used: it neither orders the rows nor touches the severity, which a person writes.
 * `doubted` holds the ids whose reachability evidence is missing, changed or past its day. Such a "not reachable"
 * is counted as not determined: an answer nobody can show must not make a vulnerability disappear.
 * "Not on the list" is a fact about the list on its day, never a sign that nobody exploits it.
 */

/** Zeros at the front only fill the number up to four digits: CVE-2099-00001 is nobody's number. */
const CVE = /^CVE-\d{4}-(\d{4}|[1-9]\d{4,18})$/;
const LIKE_CVE = /cve|^\d{4}-\d+|^[cev]{2,4}[-_ ]?\d{4}\b/i;
const CLOSED = ['fixed', 'mitigated'];
/** A score that does not say which metrics it holds is a Base score, and that says nothing about risk. */
export const cvssOf = (row) => (typeof row.cvssScore === 'number'
  ? { score: row.cvssScore, nomenclature: row.cvssNomenclature ?? 'CVSS-B', assumed: !row.cvssNomenclature, version: row.cvssVersion ?? null } : null);

function exploitation(row, { kev, epss }) {
  const cve = row.vulnerability.toUpperCase();
  if (!CVE.test(cve)) return { kev: 'not-comparable', epss: null };
  const k = kev.byCve.get(cve);
  return {
    kev: k ? 'listed' : 'not-listed',
    ...(k ? { kevAdded: k.dateAdded, kevDue: k.dueDate ?? null, ransomware: k.knownRansomwareCampaignUse === 'Known' } : {}),
    epss: epss.byCve.get(cve) ?? null,
  };
}

/** No score is not a low score: such a row stands before the scored ones. */
const rank = (e) => [e.exploitation.kev === 'listed' ? 0 : 1, e.row.publiclyExposed === true ? 0 : 1, -(e.exploitation.epss?.probability ?? 2)];
function order(a, b) {
  const [x, y] = [rank(a), rank(b)];
  const i = x.findIndex((v, n) => v !== y[n]);
  return i === -1 ? String(a.row.id).localeCompare(String(b.row.id)) : x[i] - y[i];
}

const written = (row) => [row.vulnerability, row.asset, row.component].map((v) => v.normalize('NFC').trim().replace(/\s+/g, ' '));

/** Rows about one problem, also when they differ in letter case: the register sees only those written the same. */
function twins(rows) {
  const by = new Map();
  for (const r of rows) {
    const key = JSON.stringify(written(r)).toLowerCase();
    by.set(key, [...(by.get(key) ?? []), r]);
  }
  const pairs = [...by.values()].filter((g) => g.length > 1);
  return {
    disagree: new Set(pairs.filter((g) => new Set(g.map((r) => r.reachability)).size > 1).flat().map((r) => String(r.id))),
    findings: pairs.filter((g) => new Set(g.map((r) => JSON.stringify(written(r)))).size > 1).map((g) => ({
      id: g[1].id, rule: 'reported-twice', message: `is the same problem as ${g[0].id}, written with other letters. Two rows for one problem can disagree`,
    })),
  };
}

/** What the lists say against what a person wrote about one row. */
function rowFindings({ row, exploitation: x }, answer) {
  const out = [];
  const say = (rule, message) => out.push({ id: row.id, rule, message });
  if (x.kev === 'not-comparable' && LIKE_CVE.test(row.vulnerability)) say('not-a-cve-number', `${row.vulnerability} looks like a CVE number and is not one, so the lists were not asked`);
  if (x.kev === 'listed' && answer === 'not-determined') say('exploited-and-nobody-looked', `${row.vulnerability} is known to be exploited and nobody has determined whether it can be reached on ${row.asset}`);
  if (x.kev === 'listed' && row.severity === 'info') say('exploited-and-only-info', `${row.vulnerability} is known to be exploited and its severity is info`);
  if (x.kev !== 'listed' && row.severityBecause?.includes('known-exploited')) say('not-on-the-list', `the severity rests on known-exploited and ${row.vulnerability} is not on the saved KEV list`);
  return out;
}

export function triage(rows, lists, doubted = new Set()) {
  const all = rows.filter((r) => !CLOSED.includes(r.state)).map((row) => ({ row, exploitation: exploitation(row, lists), cvss: cvssOf(row) })).sort(order);
  const same = twins(rows);
  const answer = (row) => (row.reachability === 'not-reachable' && (doubted.has(String(row.id)) || same.disagree.has(String(row.id))) ? 'not-determined' : row.reachability);
  const group = (name) => all.filter((e) => answer(e.row) === name);
  return {
    reachable: group('reachable'), undetermined: group('not-determined'), unreachable: group('not-reachable'), closed: rows.length - all.length,
    findings: [...same.findings, ...all.flatMap((e) => rowFindings(e, answer(e.row)))],
  };
}

function evidenceOf(value) {
  if (typeof value === 'string') return { kind: /^https?:/i.test(value) ? 'url' : 'file', ref: value };
  return value.path ? { kind: 'file', ref: value.path } : { kind: 'command', ref: value.command, excerpt: value.output.slice(0, 600) };
}

export function toFinding({ row, exploitation: x }) {
  const known = x.kev === 'listed' ? `On the KEV list since ${x.kevAdded}.` : 'Not on the saved KEV list.';
  const likely = x.epss ? ` EPSS probability ${x.epss.probability}.` : '';
  return {
    schema: 'finding.v1',
    producedBy: 'triage-vulnerabilities',
    id: row.id,
    severity: row.severity,
    category: 'vulnerability',
    title: `${row.vulnerability} on ${row.asset}`.slice(0, 120),
    summary: `${row.component} can be reached. ${known}${likely} Severity rests on: ${row.severityBecause.join(', ')}.`.slice(0, 600),
    failureScenario: row.whatCouldHappen,
    location: { component: row.asset },
    confidence: 'medium',
    evidence: [evidenceOf(row.reachabilityEvidence), evidenceOf(row.reportedBy)],
  };
}
