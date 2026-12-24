#!/usr/bin/env node
// Put every issue labelled `roadmap` on the Projects v2 board and fill its Phase and Priority.
// `Roadmap sync` does not do this: its workflow token cannot write Projects.
//
// Usage:
//   node scripts/project-fill.mjs <board number>            dry run (default): prints the plan, writes nothing
//   node scripts/project-fill.mjs <board number> --apply    execute the plan with `gh`
//   --owner <login>    board owner (default: the repository owner)
//   --repo <o/n>       repository (default: the one `gh` resolves from the current directory)
//   --delay <ms>       pause between write calls (default 400)
//
// A value already set on the board is never overwritten; an empty one is filled, so a re-run
// finishes what a failed run left. Nothing is removed from the board.
// Exit codes: 0 ok, 1 a write failed, 2 could not measure (gh, the board or its fields unreadable,
// or a list longer than this tool reads).
// The token needs the `project` scope: gh auth refresh -s project,read:project
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { gh as runGh, MeasureError } from './github-roadmap-sync.mjs';

const LIMIT = 3000;
const ITEM_LIMIT = 1000;
const MAX_CONSECUTIVE_FAILURES = 3;
const GROUPS = { 'track:e': 'Track E', 'track:v': 'Track V' };

export function parseArgs(argv) {
  const out = { number: null, owner: null, repo: null, apply: false, help: false, delay: 400 };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--apply' || arg === '--help') { out[arg.slice(2)] = true; continue; }
    if (arg === '--owner' || arg === '--repo' || arg === '--delay') {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith('--')) throw new MeasureError(`${arg} needs a value`);
      out[arg.slice(2)] = arg === '--delay' ? Number(value) : value;
      i += 1;
      continue;
    }
    if (arg.startsWith('--') || out.number !== null) throw new MeasureError(`unknown argument: ${arg}`);
    out.number = arg;
  }
  if (!out.help && !/^\d+$/.test(out.number ?? '')) throw new MeasureError('give the board number, as in users/<owner>/projects/<number>');
  if (!Number.isFinite(out.delay) || out.delay < 0) throw new MeasureError('--delay must be a number of milliseconds');
  return out;
}

/** The board's Phase option for a label: `phase:3` is "Phase 3", `rev:2e` is "Rev 2e". */
function phaseName(label) {
  const [, kind, value] = /^(phase|rev):(.+)$/.exec(label) ?? [];
  if (kind) return `${kind === 'phase' ? 'Phase' : 'Rev'} ${value}`;
  return GROUPS[label] ?? null;
}

/** What to write: one step per issue that is not on the board or lacks a value. */
export function planFill(issues, items, fields) {
  const onBoard = new Map(items.filter((i) => i.content?.url).map((i) => [i.content.url, i]));
  const unphased = [];
  const steps = [...issues].sort((a, b) => a.number - b.number).flatMap((issue) => {
    const names = issue.labels.map((l) => l.name);
    const item = onBoard.get(issue.url) ?? null;
    const label = names.find((n) => phaseName(n));
    const phase = label && fields.phase.options.find((o) => o.name === phaseName(label));
    if (label && !phase && !item?.phase) unphased.push({ number: issue.number, label });
    const priority = names.includes('priority:p0') || names.includes('sev:1') ? 'P0' : 'Normal';
    const set = [
      ...(phase && !item?.phase ? [{ field: fields.phase, option: phase }] : []),
      ...(!item?.priority ? [{ field: fields.priority, option: fields.priority.options.find((o) => o.name === priority) }] : []),
    ];
    return item && !set.length ? [] : [{ number: issue.number, url: issue.url, itemId: item?.id ?? null, set }];
  });
  return { steps, unphased };
}

async function readBoard(opts, gh) {
  const json = async (args) => {
    try { return JSON.parse(await gh(args)); } catch (e) { throw new MeasureError(e.message); }
  };
  const repo = await json(['repo', 'view', ...(opts.repo ? [opts.repo] : []), '--json', 'nameWithOwner,owner']);
  const owner = opts.owner ?? repo.owner.login;
  const project = (verb, ...rest) => json(['project', verb, opts.number, '--owner', owner, '--format', 'json', ...rest]);
  const { id } = await project('view');
  const found = (await project('field-list', '--limit', '100')).fields;
  const fields = { phase: found.find((f) => f.name === 'Phase'), priority: found.find((f) => f.name === 'Priority') };
  if (!fields.phase?.options || !fields.priority?.options) throw new MeasureError('the board needs single-select fields named Phase and Priority');
  for (const name of ['P0', 'Normal']) {
    if (!fields.priority.options.some((o) => o.name === name)) throw new MeasureError(`the Priority field has no option "${name}"`);
  }
  const issues = await json(['issue', 'list', '--repo', repo.nameWithOwner, '--state', 'all', '--label', 'roadmap', '--limit', String(LIMIT), '--json', 'number,url,labels']);
  if (issues.length >= LIMIT) throw new MeasureError(`${LIMIT} or more roadmap issues: the list is truncated`);
  const list = await project('item-list', '--limit', String(ITEM_LIMIT));
  if (list.totalCount > list.items.length) throw new MeasureError(`the board holds ${list.totalCount} items and only ${list.items.length} were read`);
  return { owner, repo: repo.nameWithOwner, projectId: id, fields, issues, items: list.items };
}

const describe = (s) => [`#${s.number} ${s.itemId ? 'set' : 'add'}`, ...s.set.map((x) => `${x.field.name} = ${x.option.name}`)].join(', ');

async function applyStep(step, projectId, gh, owner, number) {
  const id = step.itemId ?? JSON.parse(await gh(['project', 'item-add', number, '--owner', owner, '--url', step.url, '--format', 'json'])).id;
  for (const { field, option } of step.set) {
    await gh(['project', 'item-edit', '--project-id', projectId, '--id', id, '--field-id', field.id, '--single-select-option-id', option.id]);
  }
}

export async function run(argv, { gh = runGh, log = console.log } = {}) {
  const opts = parseArgs(argv);
  if (opts.help) {
    log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('//')).map((l) => l.slice(3)).join('\n'));
    return 0;
  }
  const board = await readBoard(opts, gh);
  const { steps, unphased } = planFill(board.issues, board.items, board.fields);
  log(`project-fill (${opts.apply ? 'apply' : 'dry run'}): ${board.repo} -> ${board.owner} board ${opts.number}; ${board.issues.length} roadmap issues, ${board.items.length} board items`);
  steps.forEach((s) => log(`  ${describe(s)}`));
  if (unphased.length) log([`NO PHASE OPTION (add it to the board, then re-run): ${unphased.length}`, ...unphased.map((u) => `  #${u.number} ${u.label}`)].join('\n'));
  if (!steps.length) { log('Nothing to change.'); return 0; }
  if (!opts.apply) { log(`Nothing was written. Re-run with --apply to execute ${steps.length} step(s).`); return 0; }

  let consecutive = 0;
  let failed = 0;
  for (const step of steps) {
    try {
      await applyStep(step, board.projectId, gh, board.owner, opts.number);
      consecutive = 0;
    } catch (e) {
      consecutive += 1;
      failed += 1;
      log(`  FAIL  #${step.number}: ${e.message}`);
      if (consecutive >= MAX_CONSECUTIVE_FAILURES) { log(`stopped after ${MAX_CONSECUTIVE_FAILURES} consecutive failures; later steps were not attempted`); break; }
    }
    await new Promise((resolve) => setTimeout(resolve, opts.delay));
  }
  log(failed ? `${failed} step(s) failed; re-run to resume.` : `applied ${steps.length} step(s).`);
  return failed ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (e) => {
    console.error(e instanceof MeasureError ? `could not measure: ${e.message}` : `error: ${e.stack ?? e}`);
    process.exitCode = e instanceof MeasureError ? 2 : 1;
  });
}
