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

const CVE = /^CVE-\d{4}-\d{4,19}$/;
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

const rank = (e) => [e.exploitation.kev === 'listed' ? 0 : 1, e.row.publiclyExposed === true ? 0 : 1, -(e.exploitation.epss?.probability ?? 0)];
function order(a, b) {
  const [x, y] = [rank(a), rank(b)];
  const i = x.findIndex((v, n) => v !== y[n]);
  return i === -1 ? String(a.row.id).localeCompare(String(b.row.id)) : x[i] - y[i];
}

export function triage(rows, lists, doubted = new Set()) {
  const all = rows.filter((r) => !CLOSED.includes(r.state)).map((row) => ({ row, exploitation: exploitation(row, lists), cvss: cvssOf(row) })).sort(order);
  const answer = (row) => (row.reachability === 'not-reachable' && doubted.has(String(row.id)) ? 'not-determined' : row.reachability);
  const group = (name) => all.filter((e) => answer(e.row) === name);
  const undetermined = group('not-determined');
  const findings = undetermined.filter((e) => e.exploitation.kev === 'listed').map((e) => ({
    id: e.row.id, rule: 'exploited-and-nobody-looked', message: `${e.row.vulnerability} is known to be exploited and nobody has determined whether it can be reached on ${e.row.asset}`,
  }));
  return { reachable: group('reachable'), undetermined, unreachable: group('not-reachable'), closed: rows.length - all.length, findings };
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
