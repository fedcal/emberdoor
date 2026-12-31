/**
 * The run sheet: what a run with nobody present is for and what it may use (ROADMAP M136, REQ-K410B-029).
 * One JSON file per sheet, `run-sheets/<name>.json` in the state folder.
 *
 * A sheet gives nothing until a PERSON accepts it, and what they accept is its content: the sheet, and every file its
 * commands name or `programs` lists (lib/unattended/pinned.mjs). After any change no run starts, and one that is
 * under way stops. `actions` are asked for apart, one run at a time.
 *
 *   sheetProblems(sheet, name)   every reason it cannot be used; empty when it can
 *   readSheet(root, name)        { sheet, digest, pinned } or { problems }
 *
 *   { "schema": "run-sheet.v1", "name": "weekly-review", "goal": "...", "skill": "emberdoor-core:runbook",
 *     "inputs": ["docs/x.md"], "tokenBudget": 50000, "schedule": "0 7 * * 1", "heartbeatSeconds": 900,
 *     "tools": ["Read", "Write", "Bash"], "writes": ["reports"], "commands": ["npm test"], "programs": ["package.json", "src", "test"],
 *     "actions": [{ "tool": "mcp__mail__send_email", "input": { "to": "ann@example.com" }, "free": ["subject", "body"],
 *                   "howMuch": "one message", "toWhom": "ann@example.com" }],
 *     "regulated": [{ "path": "reports/vat.md", "act": "tax-return-filing" }] }
 */
import path from 'node:path';
import { actIds } from '../reserved-acts.mjs';
import { readInside } from '../safe-write.mjs';
import { stateBase } from '../state-folders.mjs';
import { HELD_CLASSES, classifyCall, classifyShell, loadActions } from './classify.mjs';
import { digestOf, isInside, pin } from './pinned.mjs';

export const SHEETS = 'run-sheets';
export const NAME = /^[a-z][a-z0-9-]{0,63}$/;
const KEYS = ['schema', 'name', 'goal', 'skill', 'inputs', 'tokenBudget', 'schedule', 'heartbeatSeconds', 'tools', 'writes', 'commands', 'programs', 'actions', 'regulated', 'preparedBy'];
const ACTION_KEYS = ['tool', 'input', 'free', 'howMuch', 'toWhom', 'regulated'];
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = (v) => typeof v === 'string' && v.trim() !== '';
const texts = (v) => Array.isArray(v) && v.every(text);
/** Never left unchecked: a person who allows an action must read how much and to whom. */
const MUST_HOLD = /(?:^|[_-]|(?<=[a-z]))(?:amount|price|quantity|qty|total|sum|currency|fee|cost|payee|iban|account|recipients?|to|cc|bcc)$/i;
/** The tools a gate sees before they run: only there can a permission be checked and used. */
const GATED = (tool) => tool.startsWith('mcp__') || ['Bash', 'PowerShell'].includes(tool);
const CRON = /^(?:[\d*,/-]+\s+){4}[\d*,/-]+$/;

/** Is `words` written out in a value the call is held to? So what a person reads cannot differ from what is checked. */
export function isInInput(words, input) {
  if (Array.isArray(input)) return input.some((v) => isInInput(words, v));
  if (isObject(input)) return Object.values(input).some((v) => isInInput(words, v));
  if (String(input) === words) return true;
  return typeof input === 'string' && ` ${input.replace(/["']/g, ' ')} `.split(/\s+/).includes(words);
}

export function actionProblems(a, at, root = '/') {
  if (!isObject(a)) return [`${at} must be an object`];
  const out = Object.keys(a).filter((k) => !ACTION_KEYS.includes(k)).map((k) => `${at}.${k} is not a field of an action`);
  if (!text(a.tool)) return [...out, `${at}.tool must name one tool`];
  if (/[*?]/.test(a.tool)) out.push(`${at}.tool must be one exact name: a pattern would allow more than one action`);
  if (!isObject(a.input) || !Object.keys(a.input).length) return [...out, `${at}.input must hold the exact values the call is held to`];
  if (!GATED(a.tool)) out.push(`${at}.tool must be a connector tool or a shell: no gate sees ${a.tool} before it runs`);
  if (a.free !== undefined && !texts(a.free)) out.push(`${at}.free must list the names of the values that are not checked`);
  else for (const f of a.free ?? []) if (MUST_HOLD.test(f)) out.push(`${at}.free: ${f} says how much or to whom, so it cannot be left unchecked`);
  const shell = loadActions().shellTools.includes(a.tool);
  if (shell && (!text(a.input.command) || a.free?.length)) out.push(`${at}: a shell action is one whole command, with nothing left free`);
  const { class: cls } = classifyCall({ tool: a.tool, input: a.input, root });
  if (!text(a.toWhom)) out.push(`${at}.toWhom must say to whom, as it is written in input`);
  else if (!isInInput(a.toWhom, a.input)) out.push(`${at}.toWhom is not a value of input, so nothing would hold the call to it`);
  if (!text(a.howMuch)) out.push(`${at}.howMuch must say how much: the amount as it is written in input, or "once"`);
  else if (cls === 'paid' && !(/\d/.test(a.howMuch) && isInInput(a.howMuch, a.input))) out.push(`${at}.howMuch must be the amount, as it is written in input: this action costs money`);
  else if (cls !== 'paid' && a.howMuch !== 'once' && !isInInput(a.howMuch, a.input)) out.push(`${at}.howMuch must be "once" or a value of input`);
  if (a.regulated !== undefined && !actIds().includes(a.regulated)) out.push(`${at}.regulated is not a reserved act this release knows`);
  return out;
}

export function sheetProblems(s, name, root = '/') {
  if (!isObject(s) || s.schema !== 'run-sheet.v1') return ['must be a JSON object with "schema": "run-sheet.v1"'];
  const out = Object.keys(s).filter((k) => !KEYS.includes(k)).map((k) => `${k} is not a field of a run sheet`);
  if (!NAME.test(s.name ?? '') || (name && s.name !== name)) out.push('name must be the name of the file, in lower-case letters, digits and hyphens');
  if (!text(s.goal)) out.push('goal must say what the run is for');
  if (!Number.isInteger(s.tokenBudget) || s.tokenBudget <= 0) out.push('tokenBudget is missing: a run with nobody present needs a limit, in whole tokens');
  if (!texts(s.tools) || !s.tools.length) out.push('tools must list the tools the run may use');
  else for (const t of s.tools) {
    const v = loadActions().shellTools.includes(t) ? null : classifyCall({ tool: t, input: {}, root });
    if (v && HELD_CLASSES.includes(v.class)) out.push(`tools: ${t} is ${v.class}: put the one call you want in actions, where a person allows it for one run`);
  }
  if ((s.tools ?? []).includes?.('Monitor')) out.push('tools: Monitor can open a connection that no gate reads');
  const plain = (p) => text(p) && !path.isAbsolute(p) && !/[*?]/.test(p) && p.split(/[\\/]/).every((x) => x && x !== '..' && x !== '.');
  for (const key of ['writes', 'programs']) {
    if (s[key] !== undefined && !(Array.isArray(s[key]) && s[key].every(plain))) out.push(`${key} must list files or folders of the project, by their plain path`);
  }
  if (Array.isArray(s.writes) && s.writes.some((w) => text(w) && w.split(/[\\/]/).some((x) => x.startsWith('.')))) out.push('writes: a folder whose name starts with a dot holds settings, not documents');
  if (Array.isArray(s.tools) && s.tools.some((t) => Object.hasOwn(loadActions().writeTools, t)) && !s.writes?.length) out.push('writes must name the folders the run may write documents in');
  if (s.skill !== undefined && !text(s.skill)) out.push('skill must be the name of a skill');
  if (s.preparedBy !== undefined && !text(s.preparedBy)) out.push('preparedBy must be a name');
  if (s.inputs !== undefined && !texts(s.inputs)) out.push('inputs must be a list of texts');
  if (s.schedule !== undefined && !CRON.test(s.schedule)) out.push('schedule must be five cron fields, for example "0 7 * * 1"; your own scheduler reads it, not Emberdoor');
  if (s.heartbeatSeconds !== undefined && !(Number.isInteger(s.heartbeatSeconds) && s.heartbeatSeconds >= 10)) out.push('heartbeatSeconds must be a whole number, 10 or more');
  if (s.commands !== undefined && !texts(s.commands)) out.push('commands must be a list of whole commands');
  else for (const c of s.commands ?? []) {
    const v = classifyShell(c);
    if (HELD_CLASSES.includes(v.class)) out.push(`commands: ${JSON.stringify(c.slice(0, 80))} is ${v.class}: put it in actions, where a person allows it for one run`);
  }
  if (s.actions !== undefined && !Array.isArray(s.actions)) out.push('actions must be a list');
  else out.push(...(s.actions ?? []).flatMap((a, i) => actionProblems(a, `actions[${i}]`, root)));
  if (s.regulated !== undefined && !Array.isArray(s.regulated)) out.push('regulated must be a list');
  else for (const [i, r] of (s.regulated ?? []).entries()) {
    if (!isObject(r) || !text(r.path) || path.isAbsolute(r.path) || r.path.split(/[\\/]/).includes('..')) out.push(`regulated[${i}].path must be a file of the project`);
    if (!actIds().includes(r?.act)) out.push(`regulated[${i}].act is not a reserved act this release knows`);
  }
  return out;
}

export function readSheet(root, name) {
  if (!NAME.test(name ?? '')) return { problems: ['the name of a sheet is lower-case letters, digits and hyphens'] };
  const file = path.join(stateBase(root), SHEETS, `${name}.json`);
  let sheet;
  try {
    const raw = readInside(root, file);
    if (raw === null) return { problems: [`${path.relative(root, file)} is missing, or is not a plain file of this project`] };
    sheet = JSON.parse(raw.replace(/^\uFEFF/, ''));
  } catch { return { problems: [`${path.relative(root, file)} is not valid JSON`] }; }
  const problems = sheetProblems(sheet, name, root);
  if (problems.length) return { problems };
  const pinned = pin(root, sheet);
  const open = pinned.files.find((f) => (sheet.writes ?? []).some((w) => isInside(f.path, w)));
  if (open) pinned.problems.push(`writes covers ${open.path}, which a command of this sheet runs: a run could change its own program`);
  return pinned.problems.length ? { problems: pinned.problems } : { sheet, pinned: pinned.files, digest: digestOf(sheet, pinned.files) };
}
