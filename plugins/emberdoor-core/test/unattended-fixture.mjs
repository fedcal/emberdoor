/** A project with a run sheet, for the tests of ROADMAP M136. No test here starts a Claude Code session. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from './bounded-spawn.mjs';
import { after } from 'node:test';
import { decide, queue } from '../lib/decisions.mjs';
import { nextNumber, startRun } from '../lib/unattended/store.mjs';
import { readSheet } from '../lib/unattended/sheet.mjs';
import { programsOnPath } from '../scripts/win-spawn.mjs';

export const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
/** The person's own folder, for this process and every program it starts: never the real one. */
export const OWN = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-own-')));
after(() => fs.rmSync(OWN, { recursive: true, force: true }));
process.env.CLAUDE_CONFIG_DIR = OWN;
delete process.env.CI;
export const MAIL = { tool: 'mcp__mail__send_email', input: { to: 'ann@example.com' }, free: ['subject'], howMuch: 'once', toWhom: 'ann@example.com' };
export const PAY = { tool: 'mcp__bank__pay_invoice', input: { payee: 'ACME', amount: 120, currency: 'EUR' }, howMuch: '120', toWhom: 'ACME' };
export const PUSH = { tool: 'Bash', input: { command: 'git push origin main' }, howMuch: 'once', toWhom: 'origin' };
export const DROP = { tool: 'mcp__crm__delete_contact', input: { id: 'c-7' }, howMuch: 'once', toWhom: 'c-7' };
export const SHEET = { schema: 'run-sheet.v1', name: 'weekly', goal: 'Review the week', tokenBudget: 1000, tools: ['Read', 'Write', 'Bash'], writes: ['reports'], commands: ['npm test', 'node src/a.mjs'], programs: ['package.json', 'src'], actions: [MAIL, PAY, PUSH, DROP] };
const FUTURE = '2099-12-31';

export function project(t, sheet = SHEET, cfg = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-unattended-')));
  // A hook of a session that was just ended may still write its refusal here.
  t.after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(path.join(root, '.emberdoor', 'run-sheets'), { recursive: true });
  fs.mkdirSync(path.join(root, 'src'));
  fs.writeFileSync(path.join(root, 'src', 'a.mjs'), 'export {};\n');
  fs.writeFileSync(path.join(root, 'package.json'), '{"scripts":{"test":"node src/a.mjs"}}');
  fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), JSON.stringify(cfg));
  if (sheet) writeSheet(root, sheet);
  return root;
}
export const writeSheet = (root, sheet) => fs.writeFileSync(path.join(root, '.emberdoor', 'run-sheets', `${sheet.name}.json`), JSON.stringify(sheet));
export const requests = (root) => queue(root).items.filter((i) => i.kind === 'pre-authorisation');

/** A person at a terminal answers the request for one action. */
export async function answer(root, action, choose = 'allow', extra = { expires: FUTURE }) {
  const item = requests(root).find((i) => i.question.includes(`Action: ${action.tool} `));
  return decide(root, item.id, { choose, by: 'Maria Rossi', ...extra }, { interactive: true, ask: async () => item.id });
}
/** A person accepts the sheet as it is now. */
export async function accept(root, name = 'weekly', choose = 'accept', extra = {}) {
  const item = queue(root).items.find((i) => i.kind === 'run-sheet' && i.subject.endsWith(`/${name}.json`));
  return decide(root, item.id, { choose, by: 'Maria Rossi', ...extra }, { interactive: true, ask: async () => item.id });
}
/** What scripts/unattended-run.mjs writes when it starts a run. */
export function begin(root, name = 'weekly') {
  const run = `${name}.${nextNumber(root, name)}`;
  const { sheet, digest, pinned, problems } = readSheet(root, name);
  if (problems) throw new Error(problems.join('\n'));
  startRun(root, { schema: 'unattended-run.v1', run, startedAt: new Date().toISOString(), endedAt: null, digest, pinned, sheet });
  return run;
}

/**
 * A PATH with git and no `claude`: a test must never start the real program, which costs money. The launcher skips a
 * stand-in it does not trust and takes the next one on PATH, so there must be no next one.
 */
function pathWithoutClaude() {
  if (process.platform === 'win32') return process.env.PATH.split(';').filter((d) => d && !['claude', 'claude.exe', 'claude.cmd', 'claude.bat', 'claude.ps1'].some((f) => fs.existsSync(path.join(d, f)))).join(';');
  const dir = path.join(OWN, 'programs');
  fs.mkdirSync(dir);
  const git = programsOnPath('git')[0]?.file;
  if (git) fs.symlinkSync(git, path.join(dir, 'git'));
  return dir;
}
export const CLEAN = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|EMBERDOOR|AI_AGENT|ANTHROPIC|PATH$)/i.test(k) && k !== 'CI')), PATH: pathWithoutClaude(), HOME: OWN, USERPROFILE: OWN, CLAUDE_CONFIG_DIR: OWN, CLAUDE_CODE_SESSION_ATTENDED: '' };
if (programsOnPath('claude', { env: CLEAN }).length) throw new Error('the real claude can be reached from a test: no test may run');
export const ATTENDED = { CLAUDE_CODE_SESSION_ATTENDED: '1' };
/** The gate that Claude Code runs before this tool, or null: hooks/hooks.json. */
export const gateOf = (tool) => (tool.startsWith('mcp__') ? 'connector-gate.mjs' : { Bash: 'guard-bash.mjs', PowerShell: 'guard-bash.mjs', Monitor: 'guard-bash.mjs', Write: 'guard-write.mjs', Edit: 'guard-write.mjs' }[tool]);
export function call(root, action, { run, env = {}, event = 'PreToolUse', id = 'toolu_1', raw } = {}) {
  const input = { cwd: root, session_id: 's-1', hook_event_name: event, tool_name: action.tool, tool_input: action.input, tool_use_id: id};
  const r = spawnSync(process.execPath, [path.join(CORE, 'hooks', gateOf(action.tool))], { input: raw ?? JSON.stringify(input), cwd: root, encoding: 'utf8', env: { ...CLEAN, ...(run && { EMBERDOOR_RUN: run }), ...env } });
  const out = r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput : null;
  return { status: r.status, says: r.status === 2 ? 'deny' : out?.permissionDecision ?? 'none', reason: r.status === 2 ? r.stderr : out?.permissionDecisionReason ?? '' };
}
const lines = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
export const ledger = (root) => lines(path.join(root, '.emberdoor', 'audit', 'actions.jsonl'));
export const held = (root) => lines(path.join(root, '.emberdoor', 'unattended', 'held.jsonl'));
