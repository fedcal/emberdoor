#!/usr/bin/env node
/**
 * node unattended-run.mjs start <sheet>      one run of a sheet, with nobody present (ROADMAP M136)
 * node unattended-run.mjs wrap-up <sheet>    the account of the last run, when it was stopped from outside
 *
 * Experimental: see EXPERIMENTAL below, which the help prints. The assumptions are on the limits page.
 *
 * Your own scheduler (cron, launchd, a CI job) starts it: Emberdoor has no daemon. It starts `claude -p` once, with the
 * tools of the sheet and the name of the run in EMBERDOOR_RUN, and writes the wrap-up when that ends.
 * 0 the run ended and nothing waits, 1 something waits for a person or the run failed, 2 it could not be started.
 * It starts only a sheet that a person accepted as it is now (`emberdoor decide`), not from a shell an agent opened, and
 * never the same run twice, and not with a Claude Code older than the floor of data/runtime-support.json. It ends the
 * session when a gate stops the run, for example because the sheet changed, or when it is asked to end itself.
 */
import { spawn, spawnSync } from 'node:child_process';
import process from 'node:process';
import { emberdoorInitialised, resolveProjectRoot } from '../lib/emberdoor.mjs';
import { clean } from '../lib/printable.mjs';
import { answerTo } from '../lib/decisions.mjs';
import { loadRuntimeSupport } from '../lib/preflight.mjs';
import { claudeVersionFromPath, compareVersions } from '../lib/runtime-version.mjs';
import { allowedTools, builtInTools, promptOf, runSettings, whyNoGates } from '../lib/unattended/launch.mjs';
import { RUN_ENV } from '../lib/unattended/presence.mjs';
import { sheetItem } from '../lib/unattended/requests.mjs';
import { sessionReader } from '../lib/unattended/session-output.mjs';
import { readSheet } from '../lib/unattended/sheet.mjs';
import { PROMPT, beat, nextNumber, readRun, removeSettings, signed, startRun, updateRun, writeSettings } from '../lib/unattended/store.mjs';
import { wrapUp } from '../lib/unattended/wrap-up.mjs';
import { planCommand } from './win-spawn.mjs';

const AGENT_SHELL = ['CLAUDECODE', 'CLAUDE_CODE_SESSION_ID', 'AI_AGENT'];
const LOOK_MS = 1000;
/** How long a session has to end when it is asked to. Shorter than the 10 seconds of supervise-run.mjs, so that the account is still written. */
const END_MS = 5000;
const REST_MS = 2000;
const EXPERIMENTAL = 'experimental: not yet tried with a real unattended run; if one of two assumptions about Claude Code is wrong, a run refuses to start or stops, it does not go on without its checks';
/** The vendor cuts what a hook gives as a prompt at 10,000 characters. */
const LONGEST_PROMPT = 9500;
const stop = (code, message) => { console.error(message); process.exitCode = code; };

function runClaude(sheet, run, root, settings) {
  // No prompt here: hooks/run-proof.mjs gives it, once the plugin has shown that its hooks run.
  const flags = ['-p', '--output-format', 'stream-json', '--verbose', '--permission-mode', 'dontAsk', '--tools', builtInTools(sheet).join(','), '--settings', settings, '--allowedTools', allowedTools(sheet).join(',')];
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== 'CLAUDE_CODE_SESSION_ATTENDED'));
  const plan = planCommand('claude', flags, { cwd: root });
  return new Promise((resolve, reject) => {
    const child = spawn(plan.command, plan.args, { ...plan.options, cwd: root, env: { ...env, ...plan.options?.env, [RUN_ENV]: run }, stdio: ['ignore', 'pipe', 'inherit'] });
    const session = sessionReader();
    let force;
    const end = () => { if (force) return; child.kill('SIGTERM'); force = setTimeout(() => kill(child), END_MS); };
    // A sign of life for the supervisor: whatever the session says.
    child.stdout.setEncoding('utf8').on('data', (d) => { session.push(d); try { beat(root, run); } catch { /* the supervisor then sees silence */ } });
    const look = setInterval(() => { if (readRun(root, run)?.stopped) end(); }, LOOK_MS);
    for (const name of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(name, () => { try { markStopped(root, run, `the launcher got ${name}`); } finally { end(); } });
    const over = () => { clearInterval(look); clearTimeout(force); };
    const done = (code) => { over(); child.stdout.destroy(); resolve({ exit: code, session: session.end() }); };
    child.on('error', (e) => { over(); reject(e); });
    child.on('close', done);
    // What the session left behind can hold its output open: the session is over all the same.
    child.on('exit', (code) => { setTimeout(() => done(code), REST_MS).unref(); over(); });
  });
}

/** End a session that did not end when it was asked to. What it started itself is ended by supervise-run.mjs, not here. */
function kill(child) {
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
  else child.kill('SIGKILL');
}

function markStopped(root, run, why) {
  const record = readRun(root, run);
  if (record && !record.stopped) updateRun(root, { ...record, stopped: why });
}

/** Why this Claude Code cannot be given a run, or null. Before the floor a hook over its time limit lets the call through. */
function tooOld(root) {
  const { floor } = loadRuntimeSupport().protections.find((p) => p.id === 'gate-failure-deny');
  const { version, reason } = claudeVersionFromPath({ avoid: root });
  if (!version) return `the version of claude is not known (${reason})`;
  return compareVersions(version, floor) < 0 ? `claude is ${version}, and a run needs ${floor} or later: before it, a check that runs over its time limit lets the call through` : null;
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
  const off = whyNoGates(root) ?? tooOld(root);
  if (off) return stop(2, `${off}, so no run is started`);
  if (promptOf(sheet).length > LONGEST_PROMPT) return stop(2, `${name}: goal and inputs together are too long: a session can be given ${LONGEST_PROMPT} characters`);
  let gates;
  try { gates = runSettings(); } catch { return stop(2, 'the gates that hold a run with nobody present are not registered in this release of emberdoor-core, so no run is started'); }
  const run = `${name}.${nextNumber(root, name)}`;
  try { startRun(root, { schema: 'unattended-run.v1', run, startedAt: new Date().toISOString(), endedAt: null, digest, pinned, sheet }); } catch (e) {
    return stop(2, e.code === 'EEXIST' ? `${run} was started by another process` : `${run} cannot be written down, so it was not started (${clean(e.message)})`);
  }
  beat(root, run);
  let ended;
  try { ended = await runClaude(sheet, run, root, writeSettings(root, run, gates)); } catch (e) {
    wrapUp(root, run, { exit: 127 });
    return stop(2, `claude could not be started (${clean(e.message)})`);
  } finally { removeSettings(root, run); }
  if (!signed(root, run, PROMPT)) {
    const why = 'emberdoor-core did not answer when the session started, so the session got nothing to do';
    markStopped(root, run, why);
    wrapUp(root, run, { ...ended, exit: ended.exit ?? null });
    return stop(2, `${run}: ${why}. Is the plugin installed and on for this project, in this release (claude plugin list), and may its hooks run?`);
  }
  return report(wrapUp(root, run, { ...ended, exit: ended.exit ?? null }));
}

const [action, name, ...more] = process.argv.slice(2);
const root = resolveProjectRoot();
if (!['start', 'wrap-up'].includes(action) || !name || more.length) stop(2, `usage: node unattended-run.mjs start|wrap-up <sheet>\n${EXPERIMENTAL}`);
else if (!emberdoorInitialised(root)) stop(2, 'this project has no Emberdoor state folder: run emberdoor init');
else if (AGENT_SHELL.some((k) => process.env[k])) stop(2, 'this shell was opened by an agent. A run with nobody present is started by your own scheduler, or by you in a terminal of your own.');
else if (action === 'start') await start(root, name);
else {
  const { problems } = readSheet(root, name);
  const last = problems ? 0 : nextNumber(root, name) - 1;
  const record = last > 0 && readRun(root, `${name}.${last}`);
  if (!record) stop(2, problems ? problems.map(clean).join('\n') : `${name} was never started`);
  else if (record.endedAt) stop(2, `${record.run} already has its wrap-up, in the state folder: unattended/${name}/wrap-up-${last}.json`);
  else report(wrapUp(root, record.run));
}
