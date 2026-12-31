#!/usr/bin/env node
/**
 * node unattended-run.mjs start <sheet>      one run of a sheet, with nobody present (ROADMAP M136)
 * node unattended-run.mjs wrap-up <sheet>    the account of the last run, when it was stopped from outside
 *
 * Your own scheduler (cron, launchd, a CI job) starts it: Emberdoor has no daemon. It starts `claude -p` once, with the
 * tools of the sheet and the name of the run in EMBERDOOR_RUN, and writes the wrap-up when that ends.
 * 0 the run ended and nothing waits, 1 something waits for a person or the run failed, 2 it could not be started.
 * It starts only a sheet that a person accepted as it is now (`emberdoor decide`), not from a shell an agent opened, and
 * never the same run twice. When a gate finds that the sheet or a file it names changed, it ends the session.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import process from 'node:process';
import { emberdoorInitialised, resolveProjectRoot } from '../lib/emberdoor.mjs';
import { clean } from '../lib/printable.mjs';
import { answerTo } from '../lib/decisions.mjs';
import { loadActions } from '../lib/unattended/classify.mjs';
import { RUN_ENV } from '../lib/unattended/presence.mjs';
import { sheetItem } from '../lib/unattended/requests.mjs';
import { sessionReader } from '../lib/unattended/session-output.mjs';
import { readSheet } from '../lib/unattended/sheet.mjs';
import { beat, nextNumber, readRun, startRun } from '../lib/unattended/store.mjs';
import { wrapUp } from '../lib/unattended/wrap-up.mjs';
import { planSpawn } from './win-spawn.mjs';

const AGENT_SHELL = ['CLAUDECODE', 'CLAUDE_CODE_SESSION_ID', 'AI_AGENT'];
const GATES = ['guard-bash.mjs', 'guard-write.mjs', 'connector-gate.mjs'];
const LOOK_MS = 1000;
const stop = (code, message) => { console.error(message); process.exitCode = code; };

function promptOf(sheet) {
  return [
    `${sheet.goal}`,
    sheet.skill ? `Use the skill ${sheet.skill}.` : '',
    sheet.inputs?.length ? `Inputs: ${sheet.inputs.join(', ')}` : '',
    'Nobody is present. What is outward, paid, irreversible or part of a regulated profession is refused unless a person allowed it for this run, and waits for one: do not look for another way, go on with the rest, and end with a list of what waits.',
  ].filter(Boolean).join('\n\n');
}

/**
 * What Claude Code may run without a question. The actions of the sheet are not here: with `dontAsk` they are refused
 * unless the gate itself allows one, so a session in which the gate does not run does none of them. Nor is a whole
 * shell: each command the sheet lists is allowed by its own text.
 */
function allowedTools(sheet) {
  const { shellTools } = loadActions();
  const shells = sheet.tools.filter((t) => shellTools.includes(t));
  return [...new Set([...sheet.tools.filter((t) => !shellTools.includes(t)), ...shells.flatMap((t) => (sheet.commands ?? []).map((c) => `${t}(${c})`))])];
}

/** Are the gates registered in the plugin this script belongs to? Without them no run starts. */
function gatesAreOn() {
  try { const on = JSON.stringify(JSON.parse(fs.readFileSync(new URL('../hooks/hooks.json', import.meta.url), 'utf8')).hooks.PreToolUse); return GATES.every((g) => on.includes(g)); } catch { return false; }
}

function runClaude(sheet, run, root) {
  const flags = ['--output-format', 'stream-json', '--verbose', '--permission-mode', 'dontAsk', '--allowedTools', allowedTools(sheet).join(',')];
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== 'CLAUDE_CODE_SESSION_ATTENDED'));
  const plan = planSpawn('claude', promptOf(sheet), flags, { cwd: root });
  return new Promise((resolve, reject) => {
    const child = spawn(plan.command, plan.args, { ...plan.options, cwd: root, env: { ...env, ...plan.options?.env, [RUN_ENV]: run }, stdio: [plan.stdin === null ? 'ignore' : 'pipe', 'pipe', 'inherit'] });
    if (plan.stdin !== null) {
      child.stdin.on('error', () => {}); // a child that ends without reading it is reported by its exit code
      child.stdin.end(plan.stdin);
    }
    const session = sessionReader();
    // A sign of life for the supervisor: whatever the session says.
    child.stdout.setEncoding('utf8').on('data', (d) => { session.push(d); try { beat(root, run); } catch { /* the supervisor then sees silence */ } });
    const look = setInterval(() => { if (readRun(root, run)?.stopped) child.kill('SIGTERM'); }, LOOK_MS);
    child.on('error', (e) => { clearInterval(look); reject(e); });
    child.on('close', (code) => { clearInterval(look); resolve({ exit: code, session: session.end() }); });
  });
}

function report(s) {
  console.log(`${s.run}: ${s.state}${s.stopped ? `, because ${clean(s.stopped)}` : s.exit ? ` (exit ${s.exit})` : ''}`);
  console.log(`files: ${s.files === null ? 'not measured (no git here)' : s.files.length ? s.files.map(clean).join(', ') : 'none'}`);
  for (const a of s.actions) console.log(`allowed: ${clean(a.tool)}, ${clean(a.howMuch)}, to ${clean(a.toWhom)}: ${a.outcome}`);
  for (const w of s.waits) console.log(`waits for you: ${w.id} (${w.class}) ${clean(w.shown)}`);
  for (const r of s.awaitingProfessional) console.log(`${r.state}: ${clean(r.file)} (${r.acts.join(', ')})`);
  console.log(`tokens: ${s.tokens ?? 'not measured'} of ${s.tokenBudget}${s.overBudget ? ', over the budget' : ''}`);
  if (s.quarantine?.length) console.log('The run did not end by itself: read the files above before you use them.');
  process.exitCode = s.state !== 'ended' || s.waits.length || s.awaitingProfessional.length || s.overBudget ? 1 : 0;
}

async function start(root, name) {
  const read = readSheet(root, name);
  const { sheet, problems, digest, pinned } = read;
  if (problems) return stop(2, problems.map((p) => `${name}: ${clean(p)}`).join('\n'));
  if (answerTo(root, sheetItem(name, read))?.choice !== 'accept') return stop(2, `${name}: no person accepted this sheet and the files it names as they are now, so it was not started. See emberdoor decisions`);
  const run = `${name}.${nextNumber(root, name)}`;
  try { startRun(root, { schema: 'unattended-run.v1', run, startedAt: new Date().toISOString(), endedAt: null, digest, pinned, sheet }); } catch (e) {
    return stop(2, e.code === 'EEXIST' ? `${run} was started by another process` : `${run} cannot be written down, so it was not started (${clean(e.message)})`);
  }
  beat(root, run);
  let ended;
  try { ended = await runClaude(sheet, run, root); } catch (e) {
    wrapUp(root, run, { exit: 127 });
    return stop(2, `claude could not be started (${clean(e.message)})`);
  }
  return report(wrapUp(root, run, { ...ended, exit: ended.exit ?? null }));
}

const [action, name, ...more] = process.argv.slice(2);
const root = resolveProjectRoot();
if (!['start', 'wrap-up'].includes(action) || !name || more.length) stop(2, 'usage: node unattended-run.mjs start|wrap-up <sheet>');
else if (!emberdoorInitialised(root)) stop(2, 'this project has no Emberdoor state folder: run emberdoor init');
else if (AGENT_SHELL.some((k) => process.env[k])) stop(2, 'this shell was opened by an agent. A run with nobody present is started by your own scheduler, or by you in a terminal of your own.');
else if (action === 'start' && !gatesAreOn()) stop(2, 'the gates that hold a run with nobody present are not registered in this release of emberdoor-core, so no run is started');
else if (action === 'start') await start(root, name);
else {
  const { problems } = readSheet(root, name);
  const last = problems ? 0 : nextNumber(root, name) - 1;
  const record = last > 0 && readRun(root, `${name}.${last}`);
  if (!record) stop(2, problems ? problems.map(clean).join('\n') : `${name} was never started`);
  else if (record.endedAt) stop(2, `${record.run} already has its wrap-up`);
  else report(wrapUp(root, record.run));
}
