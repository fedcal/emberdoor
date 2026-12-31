/** A project with a run sheet, for the tests of ROADMAP M136. No test here starts a Claude Code session. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from './bounded-spawn.mjs';
import { decide, queue } from '../lib/decisions.mjs';
import { nextNumber, startRun } from '../lib/unattended/store.mjs';
import { readSheet } from '../lib/unattended/sheet.mjs';

export const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const HOOK = path.join(CORE, 'hooks', 'unattended-gate.mjs');
export const MAIL = { tool: 'mcp__mail__send_email', input: { to: 'ann@example.com' }, free: ['subject'], howMuch: 'once', toWhom: 'ann@example.com' };
export const PAY = { tool: 'mcp__bank__pay_invoice', input: { payee: 'ACME', amount: 120, currency: 'EUR' }, howMuch: '120', toWhom: 'ACME' };
export const PUSH = { tool: 'Bash', input: { command: 'git push origin main' }, howMuch: 'once', toWhom: 'origin' };
export const DROP = { tool: 'mcp__crm__delete_contact', input: { id: 'c-7' }, howMuch: 'once', toWhom: 'c-7' };
export const SHEET = { schema: 'run-sheet.v1', name: 'weekly', goal: 'Review the week', tokenBudget: 1000, tools: ['Read', 'Write', 'Bash'], commands: ['npm test'], actions: [MAIL, PAY, PUSH, DROP] };
const FUTURE = '2099-12-31';

export function project(t, sheet = SHEET, cfg = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-unattended-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(path.join(root, '.emberdoor', 'run-sheets'), { recursive: true });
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
/** What scripts/unattended-run.mjs writes when it starts a run. */
export function begin(root, name = 'weekly') {
  const run = `${name}.${nextNumber(root, name)}`;
  startRun(root, { schema: 'unattended-run.v1', run, startedAt: new Date().toISOString(), endedAt: null, sheet: readSheet(root, name).sheet });
  return run;
}

const CLEAN = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|EMBERDOOR|AI_AGENT)/.test(k)));
export const ATTENDED = { CLAUDE_CODE_SESSION_ATTENDED: '1' };
export function call(root, action, { run, env = {}, event = 'PreToolUse', id = 'toolu_1', hook = HOOK, raw, response } = {}) {
  const input = { cwd: root, session_id: 's-1', hook_event_name: event, tool_name: action.tool, tool_input: action.input, tool_use_id: id, ...(response && { tool_response: response }) };
  const r = spawnSync(process.execPath, [hook], { input: raw ?? JSON.stringify(input), cwd: root, encoding: 'utf8', env: { ...CLEAN, ...(run && { EMBERDOOR_RUN: run }), ...env } });
  const out = r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput : null;
  return { status: r.status, says: r.status === 2 ? 'deny' : out?.permissionDecision ?? 'none', reason: r.status === 2 ? r.stderr : out?.permissionDecisionReason ?? '' };
}
const lines = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
export const ledger = (root) => lines(path.join(root, '.emberdoor', 'audit', 'actions.jsonl'));
export const held = (root) => lines(path.join(root, '.emberdoor', 'unattended', 'held.jsonl'));
