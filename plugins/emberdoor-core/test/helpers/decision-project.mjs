/** Throwaway projects with something waiting for a person, and the ways a test answers it. */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const CORE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const CLI = path.join(CORE, 'bin', 'emberdoor.mjs');
export const NOW = new Date(2026, 11, 24, 11, 0);
export const ON = '2026-12-24';
const made = [];
export const cleanUp = () => made.splice(0).forEach((d) => { try { fs.chmodSync(path.join(d, '.emberdoor', 'registers'), 0o755); } catch { /* not there */ } fs.rmSync(d, { recursive: true, force: true }); });
export const temp = (prefix = 'dec-') => { const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix))); made.push(d); return d; };
export const put = (root, rel, v) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof v === 'string' || Buffer.isBuffer(v) ? v : JSON.stringify(v, null, 2)); return f; };

export const HANDOFF = { schema: 'handoff.v2', producedBy: 'risk-manager', to: ['user'], wave: 'w1', status: 'blocked', artifacts: [], summary: 'approved by the user', requestedAction: 'Which budget may we use?' };
export const ADR = { schema: 'adr.v1', producedBy: 'solution-architect', status: 'proposed', title: 'Keep one database', decision: 'We will keep one.', date: ON, consequences: { positive: [], negative: ['slower'], risks: [] } };
export const ROW = { id: 'terms', file: 'docs/terms.md', question: 'May we publish?', reader: 'a colleague', preparedBy: 'Bo Example', askedOn: ON };

export const signOffs = (root, ...rows) => put(root, '.emberdoor/registers/sign-offs.json', { register: 'sign-offs', rows });
export function project({ handoff = false, adr = false, sign = false } = {}) {
  const root = temp();
  fs.mkdirSync(path.join(root, '.emberdoor'));
  if (handoff) put(root, '.emberdoor/blackboard/w1/risk-manager.json', HANDOFF);
  if (adr) put(root, '.emberdoor/blackboard/w1/solution-architect.json', ADR);
  if (sign) { put(root, 'docs/terms.md', 'v1'); signOffs(root, ROW); }
  return root;
}
/** A project with a cash forecast made by its own script; `below` closes a week under zero. `signals` are those its check prints. */
export function cashProject(root, { below = false } = {}) {
  const plugin = path.join(CORE, '..', 'emberdoor-economics');
  const script = (name, ...args) => spawnSync(process.execPath, [path.join(plugin, 'scripts', name), '--root', root, ...args], { cwd: root, encoding: 'utf8', timeout: 30_000, env: { ...process.env, CLAUDE_PROJECT_DIR: root, EMBERDOOR_PROJECT_DIR: root } });
  fs.cpSync(path.join(plugin, 'test', 'fixtures', 'thirteen-weeks'), root, { recursive: true });
  // The settings of whoever runs the test may have the plugin off.
  put(root, '.claude/settings.json', { enabledPlugins: { 'emberdoor-economics@emberdoor': true } });
  const plan = path.join(root, '.emberdoor', 'economics', 'cash-plan.json');
  if (below) fs.writeFileSync(plan, JSON.stringify({ ...JSON.parse(fs.readFileSync(plan, 'utf8')), lines: [{ id: 'out', name: 'Supplier', direction: 'out', amount: 7000, first: '2027-01-12', driver: 'order 2' }] }));
  const made = script('cash-forecast.mjs');
  if (made.status !== 0) throw new Error(made.stdout + made.stderr);
  return { root, signals: JSON.parse(script('cash-forecast-check.mjs', '--signals').stdout) };
}
/** A project with a customer in another country. `signals` are those the check of emberdoor-tax prints. */
export function crossBorderProject(root) {
  put(root, '.claude/settings.json', { enabledPlugins: { 'emberdoor-tax@emberdoor': true } });
  put(root, '.emberdoor/registers/cross-border-facts.json', { register: 'cross-border-facts', rows: [{ id: 'xx', country: 'XX', topic: 'customers', answered: true, fact: 'One company buys there', source: 'https://example.com/list', saidBy: 'Ada Example' }] });
  const r = spawnSync(process.execPath, [path.join(CORE, '..', 'emberdoor-tax', 'scripts', 'crossborder-facts-check.mjs'), '--root', root, '--signals'], { cwd: root, encoding: 'utf8', timeout: 30_000 });
  if (r.status !== 0) throw new Error(r.stdout + r.stderr);
  return { root, signals: JSON.parse(r.stdout) };
}
/** A paper about XX, for which there is no tax pack, and the answer of a person at a terminal. Returns what the analyst hands over. */
export async function uncoveredPaper(root, { yes }) {
  const { yesQuestion } = await import(new URL('../../../emberdoor-tax/lib/uncovered-papers.mjs', import.meta.url));
  const { decide, queue } = await import(new URL('../../lib/decisions.mjs', import.meta.url));
  const file = 'notes/course.md';
  put(root, file, '# Course sold abroad\n\nNothing is due there.\n');
  put(root, `${file}.sources.json`, []);
  signOffs(root, { ...ROW, id: 'course', file, question: yesQuestion(['XX']), reader: 'a tax professional there', preparedBy: 'tax-position-analyst' });
  if (yes) {
    const { id } = queue(root, ON).items.find((i) => i.kind === 'sign-off');
    const r = await decide(root, id, { choose: 'sign', by: 'Ada Example' }, io(id));
    if (r.code !== 0) throw new Error(r.message);
  }
  return [{ path: file }];
}
/** The environment without the marks of an agent's shell, so that a test says the same in CI and inside Claude Code. */
export const plainEnv = (more = {}) => Object.fromEntries(Object.entries({ ...process.env, ...more }).filter(([k]) => !['CLAUDECODE', 'CLAUDE_CODE_SESSION_ID', 'AI_AGENT'].includes(k)));
/** A person at a terminal who types `typed`. */
export const io = (typed, more = {}) => ({ interactive: true, now: NOW, ask: async () => typed, ...more });
export function run(root, ...args) {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: root, encoding: 'utf8', input: '', timeout: 20_000, env: plainEnv({ EMBERDOOR_PROJECT_DIR: root }) });
  return { code: r.status, out: r.stdout, err: r.stderr, all: r.stdout + r.stderr };
}
export const ledger = (root) => path.join(root, '.emberdoor', 'decisions.jsonl');
export const ledgerRows = (root) => fs.readFileSync(ledger(root), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
export function hook(root, name, payload, env = {}) {
  const r = spawnSync(process.execPath, [path.join(CORE, 'hooks', name)], {
    cwd: root, encoding: 'utf8', timeout: 20_000, env: { ...process.env, CLAUDE_PROJECT_DIR: root, ...env },
    input: JSON.stringify({ session_id: 's', cwd: root, hook_event_name: 'PreToolUse', ...payload }),
  });
  const said = r.stdout ? JSON.parse(r.stdout).hookSpecificOutput : null;
  return { decision: r.status === 2 ? 'deny' : said?.permissionDecision ?? 'none', reason: said?.permissionDecisionReason ?? r.stderr };
}
export const bash = (root, command, more = {}) => hook(root, 'guard-bash.mjs', { tool_name: 'Bash', tool_input: { command }, ...more });
