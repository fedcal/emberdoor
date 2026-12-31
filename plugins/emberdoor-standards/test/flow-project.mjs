/**
 * An invented organisation in which every flow left its record. The registers come from the examples of their own
 * descriptions. Some descriptions stand on branches that are not joined yet: a copy in fixtures/sibling-registers is used
 * until the plugin itself has them, and never after.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { after } from 'node:test';
import { PLUGIN, folder, git, json, read } from './search.mjs';
import { PLUGINS, records, register, profile } from './ims-project.mjs';

export const ON = '2026-12-31';
const SCRIPT = path.join(PLUGIN, 'scripts', 'flow-map-check.mjs');
const SIBLINGS = path.join(PLUGIN, 'test', 'fixtures', 'sibling-registers');
const R = '.emberdoor/registers';

/** A folder of plugins with nothing but their registers. */
function registersOnly() {
  const dir = folder({}, { git: false });
  const names = [...new Set([...fs.readdirSync(PLUGINS), ...fs.readdirSync(SIBLINGS)])].filter((n) => n.startsWith('emberdoor-'));
  for (const name of names) {
    const real = path.join(PLUGINS, name);
    const to = path.join(dir, name, 'registers');
    fs.mkdirSync(to, { recursive: true });
    fs.mkdirSync(path.join(dir, name, '.claude-plugin'), { recursive: true });
    const manifest = path.join(real, '.claude-plugin', 'plugin.json');
    fs.writeFileSync(path.join(dir, name, '.claude-plugin', 'plugin.json'), fs.existsSync(manifest) ? fs.readFileSync(manifest) : JSON.stringify({ name, version: '0.0.1' }));
    for (const from of [path.join(SIBLINGS, name), path.join(real, 'registers')]) for (const f of fs.existsSync(from) ? fs.readdirSync(from) : []) fs.copyFileSync(path.join(from, f), path.join(to, f));
  }
  return dir;
}
let dir = null;
export const pluginsDir = () => (dir ??= registersOnly());
after(() => { dir = null; });
/** The same folder without one register. */
export function pluginsWithout(id) {
  const less = folder({}, { git: false });
  fs.cpSync(pluginsDir(), less, { recursive: true });
  for (const name of fs.readdirSync(less)) fs.rmSync(path.join(less, name, 'registers', `${id}.json`), { force: true });
  return less;
}
const describe = (id) => { const name = fs.readdirSync(pluginsDir()).find((n) => fs.existsSync(path.join(pluginsDir(), n, 'registers', `${id}.json`))); return read(path.join(pluginsDir(), name, 'registers', `${id}.json`)); };
export const row = (id, more = {}) => ({ ...describe(id).example[0], ...more });
export const rows = (id, ...all) => ({ [`${R}/${id}.json`]: register(id, all) });

const HASHED = 'A signed permission.\n';
const sha256 = crypto.createHash('sha256').update(HASHED).digest('hex');
/** The files that a row points at, so that they exist. */
const pointed = (value) => (typeof value === 'string' && /^[\w.-]+(\/[\w.-]+)+\.\w+$/.test(value) ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(pointed) : []);

const check = (checkId) => JSON.stringify({ schema: 'check-result.v1', producedBy: 'example', checkId, plugin: 'example', kind: 'script', target: 'scripts/x.mjs', status: 'pass', exitCode: 0, reason: null, evidence: [], startedAt: '2026-12-01T10:00:00Z', finishedAt: '2026-12-01T10:01:00Z', durationMs: 60000, tool: { name: 'example', version: '1.0.0' } });
export const pull = (number, more = {}) => ({ number, url: `https://example.com/pull/${number}`, author: { login: 'ada' }, mergedAt: '2026-12-02T10:00:00Z', reviews: [{ author: { login: 'bruno' }, state: 'APPROVED', submittedAt: '2026-12-02T09:00:00Z' }], ...more });
export const release = (more = {}) => ({ tag_name: 'v1.2.0', published_at: '2026-12-05T10:00:00Z', draft: false, body: 'What is new', assets: [{ name: 'app.cdx.json' }, { name: 'app.intoto.jsonl' }], ...more });
const ruleset = (target) => JSON.stringify({ name: target, target, enforcement: 'active', rules: [{ type: 'deletion' }] });
/** What the work on code left: F01 to F08. */
const CODE = {
  'docs/quality/fast.json': JSON.stringify({ schema: 'requirement.v1', producedBy: 'example', id: 'REQ-1', kind: 'non-functional', title: 'Pages answer fast', priority: 'must', acceptanceCriteria: [{ given: 'a normal day', when: 'a page is asked for', then: '95% of the answers take less than 300 ms' }] }),
  '.emberdoor/audit/actions.jsonl': `${JSON.stringify({ ts: '2026-12-02T11:00:00Z', agent: 'main', class: 'irreversible', tool: 'Bash', outcome: 'ok', authorisedBy: 'ADR-0001' })}\n`,
  'docs/adr/0001-shop.md': '# 0001. The shop\n\n- **Date:** 2026-09-01\n\n## Fitness function\n\nA test opens the shop.\n',
  'docs/adr/0001-one-database.md': '# 0001. One database\n\n- **Date:** 2026-10-01\n\n## Fitness function\n\nA test counts the connections.\n',
  '.emberdoor/exports/pull-requests.json': JSON.stringify([pull(1), pull(2)]),
  '.emberdoor/exports/releases.json': JSON.stringify([release()]),
  '.github/CODEOWNERS': '* @example/team\n', '.github/rulesets/ruleset-main.json': ruleset('branch'), '.github/rulesets/ruleset-tags.json': ruleset('tag'),
  'SECURITY.md': '# Security\n\n## Supported versions\n\nEach version, for 12 months.\n',
  ...Object.fromEntries(['unit-tests', 'codeql', 'dependency-audit', 'secret-scan'].map((id) => [`docs/checks/${id}.json`, check(id)])),
  'docs/postmortems/inc-1.md': '# What we learnt\n',
  'package-lock.json': '{"lockfileVersion":3,"packages":{}}', 'docs/sbom/app.cdx.json': '{"bomFormat":"CycloneDX","specVersion":"1.7"}',
  'docs/reviews/licences.json': JSON.stringify({ schema: 'review.v1', producedBy: 'example', target: 'app', dimension: 'licence', verdict: 'pass', findings: [], summary: 'Looked at.' }),
};

const REVIEW = '.emberdoor/ims/management-reviews/2026-11-20.md';
const EXAMPLES = {
  'ai-systems': {}, datasets: {}, 'accessibility-tests': {}, 'accessibility-claims': {}, 'personal-data-uses': {}, 'app-releases': {},
  'service-incidents': {}, problems: {}, 'host-baselines': {}, backups: {}, 'detection-rules': {}, 'joiners-leavers': {}, 'leaver-accounts': { notTheirs: ['ada'] }, 'access-campaigns': {},
  landscape: {}, 'chart-of-accounts': {}, 'accounting-periods': {}, 'account-reconciliations': {}, 'invoice-intents': {}, 'control-matrix': {}, vendors: {}, 'sales-handovers': {}, campaigns: {}, 'social-posts': {}, complaints: {},
  'satisfaction-results': {}, objectives: {}, 'key-results': {},
  'obligation-controls': { controls: ['gbl-iso27001-a5-24-incident'] },
  obligations: { department: 'emberdoor-tax', obligation: 'File the yearly return', source: { title: 'Example page', url: 'https://example.com/filing', checkedOn: '2026-12-24' } },
  processes: { runbook: '.emberdoor/runbooks/invoices.md' },
  incidents: { state: 'closed', closedAt: '2026-12-24T10:00:00Z', closedBy: 'Ada Example', review: 'docs/postmortems/inc-1.md' }, 'incident-notices': {},
  contracts: { obligations: undefined },
  services: { restoreProcedure: '.emberdoor/runbooks/invoices.md' },
  'test-authorisations': { document: { path: 'docs/security/permission.pdf', sha256 }, validFrom: '2026-12-10T08:00:00Z', validTo: '2027-01-15T17:00:00Z', signedOn: '2026-12-01' },
  'security-tests': { startsAt: '2026-12-15T09:00:00Z', endsAt: '2026-12-15T11:00:00Z', state: 'done' },
  vulnerabilities: { due: '2027-01-31' },
};
const LINES = ['objectives', 'alert-route', 'restore-tested', 'rollback-rehearsed', 'runbook', 'owner-reachable', 'known-errors'];

export function flowRecords() {
  const kept = Object.entries(EXAMPLES).map(([id, more]) => [id, [row(id, more)]]);
  kept.push(['readiness', LINES.map((line) => row('readiness', { id: `shop-web-${line}`, line }))]);
  const base = records();
  const files = Object.fromEntries(kept.flatMap(([, all]) => pointed(all)).map((f) => [f, `Kept: ${f}\n`]));
  return {
    ...base,
    ...files,
    ...CODE,
    ...Object.assign({}, ...kept.map(([id, all]) => rows(id, ...all))),
    'docs/security/permission.pdf': HASHED,
    'exports/repo-accounts.csv': 'login,owner,last_used\nada,Ada Example,2026-12-10\n',
    'docs/support/q4.csv': 'answer;score\n1;5\n2;4,5\n3;4\n4;2\n5;\n',
    'docs/holidays.txt': '# covers: 2026-2027\n2026-12-08 Holiday\n2026-12-25 Christmas\n',
    'docs/changes/price.json': JSON.stringify({ schema: 'change-impact.v1', producedBy: 'Ada Example', id: 'price-1', change: { event: 'pricing-change', summary: 'New price' }, departments: [{ department: 'sales', artefacts: [{ path: 'docs/prices.md' }] }] }),
    'docs/plans/site.json': JSON.stringify({ schema: 'plan.v1', producedBy: 'Ada Example', goal: 'A new site', rollback: 'Put the old site back.', waves: [{ id: 'w1', tasks: [{ id: 't1', description: 'Draw the pages', agent: 'design' }], gate: {} }] }),
    '.emberdoor/runbooks/invoices.md': '---\ntitle: Invoices\nowner: Ada Example\nlastVerified: 2026-11-30\n---\n\nSteps.\n',
    '.emberdoor/ims/objectives.json': null,
    '.emberdoor/ims/attestations.json': register('attestations', ['F33', 'F36', 'F41'].map((about) => ({ ...read(path.join(PLUGIN, 'ims', 'attestations.json')).example[0], id: `att-${about}`, about }))),
    [REVIEW]: base[REVIEW].replace(/(## Objectives and their results\n\n)[^\n]*/, '$1o1: half of the customers get an answer the same day.'),
    '.emberdoor/compliance/profile.json': profile({ 'adopts.iso9001': true, 'adopts.iso27001': true, 'product.ai-system': true, 'product.web-ui': true, 'product.mobile-app': true, 'data.personal': true, 'site.operates-premises': true, 'site.has-employees': true }),
    '.emberdoor/config.json': JSON.stringify({ scale: 'enterprise', business: { processRunbookAbove: 4 }, infra: { backups: { maxRestoreAgeDays: 180, maxCopyAgeDays: 30 } }, legal: { noticeWindowDays: 60 }, support: { complaints: { acknowledgeWorkingDays: 2, holidays: 'docs/holidays.txt' } } }),
  };
}

export function company(over = {}) {
  const files = { ...flowRecords(), ...over };
  const root = folder(Object.fromEntries(Object.entries(files).filter(([, text]) => text !== null)));
  git(root, 'add', '-A');
  const when = { ...process.env, GIT_AUTHOR_DATE: '2026-12-20T10:00:00Z', GIT_COMMITTER_DATE: '2026-12-20T10:00:00Z' };
  const r = spawnSync('git', ['-C', root, '-c', 'user.name=Example', '-c', 'user.email=ada@example.com', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'Records'], { encoding: 'utf8', env: when });
  if (r.status !== 0) throw new Error(r.stderr);
  return root;
}
export const checkFlows = (root, ...more) => spawnSync(process.execPath, [SCRIPT, '--root', root, '--on', ON, '--plugins-dir', pluginsDir(), ...more], { encoding: 'utf8', timeout: 60_000 });
/** One flow of the invented organisation, with some files changed: { exit, text, state, ... }. */
export function flow(id, over = {}, ...more) {
  const r = checkFlows(company(over), '--flow', id, '--json', ...more);
  const [result] = json(r).results;
  return { exit: r.status, text: [...result.why, ...result.ask].join('\n'), ...result };
}
