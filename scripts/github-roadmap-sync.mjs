#!/usr/bin/env node
// Sync ROADMAP.md to GitHub: milestones (section 5.12), a small label taxonomy, and one issue per
// roadmap milestone (Mnn), Track E item (En) and Track V test (Vn). Idempotent: issues are matched
// by the stable id at the start of the title, so a re-run never duplicates anything. A title alone is
// not an identity: the issue also needs the `roadmap` label or the sync's body marker.
//
// Usage:
//   node scripts/github-roadmap-sync.mjs [ROADMAP.md]                 dry run (default): prints the plan, writes nothing
//   node scripts/github-roadmap-sync.mjs [ROADMAP.md] --json          the plan as JSON (add --bodies to include issue bodies)
//   node scripts/github-roadmap-sync.mjs [ROADMAP.md] --apply         execute the plan with `gh`
//   --show <id>        dry run: also print the body that would be written for one id (e.g. M01)
//   --repo <o/n>       repository (default: the one `gh` resolves from the current directory)
//   --existing <file>  read GitHub state from a JSON file instead of `gh` (offline preview and tests; not with --apply)
//   --max-writes <n>   refuse a plan with more writes than n (default 25), exit 2, before writing anything
//   --allow-bulk       lift that ceiling for a deliberate bulk run
//   --trusted-author <login[,login]>  extra identities whose issues may be matched (repeatable); the repo owner and github-actions always are
//   --delay <ms>       pause between write calls (default 400)
//
// Exit codes follow the repository convention: 0 ok, 1 failed (an apply step failed, or drift: GitHub
// differs from the roadmap in a way this tool will not overwrite), 2 could not measure (gh missing or not
// authenticated, roadmap unreadable or unparsable).
// The roadmap is the source of truth. The tool never deletes a milestone, label or issue, never sets a
// due date, and never reopens an issue; a closed issue with unticked boxes is reported as drift.
// Node standard library only; it shells out to `gh`.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { parseRoadmap, RoadmapError } from './lib/roadmap-parse.mjs';
import { desiredState, planSync, isNoop, writeCount, trustedAuthors } from './lib/roadmap-plan.mjs';

export class MeasureError extends Error {}

const FLAGS = new Set(['--apply', '--json', '--bodies', '--help', '--allow-bulk']);
const VALUED = new Set(['--show', '--repo', '--existing', '--delay', '--max-writes', '--trusted-author']);
const DEFAULT_MAX_WRITES = 25;
const MAX_CONSECUTIVE_FAILURES = 3;

export function parseArgs(argv) {
  const out = { file: 'ROADMAP.md', apply: false, json: false, bodies: false, help: false, show: null, repo: null, existing: null, delay: 400, maxWrites: DEFAULT_MAX_WRITES, allowBulk: false, trustedAuthors: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (FLAGS.has(arg)) { out[arg === '--allow-bulk' ? 'allowBulk' : arg.slice(2)] = true; continue; }
    if (VALUED.has(arg)) {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith('--')) throw new MeasureError(`${arg} needs a value`);
      if (arg === '--delay') out.delay = Number(value);
      else if (arg === '--max-writes') out.maxWrites = Number(value);
      else if (arg === '--trusted-author') out.trustedAuthors = [...out.trustedAuthors, ...value.split(',').map((x) => x.trim()).filter(Boolean)];
      else out[arg.slice(2)] = value;
      i += 1;
      continue;
    }
    if (arg.startsWith('--')) throw new MeasureError(`unknown argument: ${arg}`);
    out.file = arg;
  }
  if (!Number.isFinite(out.delay) || out.delay < 0) throw new MeasureError('--delay must be a number of milliseconds');
  if (!Number.isInteger(out.maxWrites) || out.maxWrites < 0) throw new MeasureError('--max-writes must be a whole number of writes');
  if (out.apply && out.existing) throw new MeasureError('--existing is read-only and cannot be combined with --apply');
  if (out.apply && out.json) throw new MeasureError('--json prints the plan; it cannot be combined with --apply');
  return out;
}

/* ------------------------------------------------------------------ gh */

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const TRANSIENT = /rate limit|secondary|abuse|HTTP 429|HTTP 502|HTTP 503|timeout|ECONNRESET/i;

/** Run `gh`; throws with stderr on failure. Retries a rate-limit or transient failure with backoff. */
export async function gh(args, { input, retries = 3 } = {}) {
  for (let attempt = 0; ; attempt += 1) {
    const r = spawnSync('gh', args, { encoding: 'utf8', input, maxBuffer: 256 * 1024 * 1024 });
    if (r.error) throw new MeasureError(r.error.code === 'ENOENT' ? 'gh is not installed' : `gh could not run: ${r.error.message}`);
    if (r.status === 0) return r.stdout;
    if (attempt < retries && TRANSIENT.test(r.stderr)) { await sleep(5000 * 2 ** attempt); continue; }
    throw new Error(`gh ${args.slice(0, 3).join(' ')} failed (exit ${r.status}): ${r.stderr.trim().split('\n')[0]}`);
  }
}

export function normaliseExisting(raw) {
  return {
    milestones: raw.milestones.map((m) => ({ number: m.number, title: m.title, state: m.state, description: m.description ?? '' })),
    labels: raw.labels.map((l) => ({ name: l.name, color: l.color ?? '', description: l.description ?? '' })),
    issues: raw.issues.map((i) => ({
      number: i.number,
      title: i.title,
      state: String(i.state).toLowerCase(),
      body: i.body ?? '',
      author: i.author?.login ?? null,
      labels: (i.labels ?? []).map((l) => (typeof l === 'string' ? l : l.name)),
      milestone: i.milestone ? { number: i.milestone.number, title: i.milestone.title } : null,
    })),
  };
}

async function readGitHub(opts) {
  try { await gh(['auth', 'status']); } catch (e) {
    throw new MeasureError(e instanceof MeasureError ? e.message : 'gh is not authenticated: run `gh auth login --scopes repo,workflow` (or set GH_TOKEN)');
  }
  const repoArgs = opts.repo ? ['-R', opts.repo] : [];
  const meta = JSON.parse(await gh(['repo', 'view', ...(opts.repo ? [opts.repo] : []), '--json', 'nameWithOwner,defaultBranchRef,isArchived,isFork,viewerPermission,owner']));
  if (meta.isArchived && opts.apply) throw new MeasureError(`${meta.nameWithOwner} is archived; nothing can be written`);
  const slug = meta.nameWithOwner;
  const milestones = [];
  for (let page = 1; ; page += 1) {
    const batch = JSON.parse(await gh(['api', `repos/${slug}/milestones?state=all&per_page=100&page=${page}`]));
    milestones.push(...batch);
    if (batch.length < 100) break;
  }
  const labels = JSON.parse(await gh(['label', 'list', ...repoArgs, '--limit', '500', '--json', 'name,color,description']));
  const issues = JSON.parse(await gh(['issue', 'list', ...repoArgs, '--state', 'all', '--limit', '3000', '--json', 'number,title,state,body,labels,milestone,author']));
  return {
    repo: { slug, branch: meta.defaultBranchRef?.name ?? 'main', permission: meta.viewerPermission, fork: meta.isFork, archived: meta.isArchived },
    existing: { ...normaliseExisting({ milestones, labels, issues }), trusted: trustedAuthors(meta.owner?.login, opts.trustedAuthors) },
  };
}

function readOffline(file, opts) {
  let raw;
  try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { throw new MeasureError(`cannot read --existing ${file}: ${e.message}`); }
  return {
    repo: { slug: opts.repo ?? raw.repo ?? 'fedcal/emberdoor', branch: raw.branch ?? 'main', permission: 'offline', fork: false, archived: false },
    existing: {
      ...normaliseExisting({ milestones: raw.milestones ?? [], labels: raw.labels ?? [], issues: raw.issues ?? [] }),
      trusted: opts.trustedAuthors.length ? trustedAuthors(null, opts.trustedAuthors) : null,
    },
  };
}

/* ------------------------------------------------------------------ rendering */

function renderPlan(plan, ctx) {
  const t = plan.totals;
  const fmt = (o) => Object.entries(o).map(([k, v]) => `${v} ${k}`).join(', ') || 'none';
  const out = [
    `github-roadmap-sync (${ctx.apply ? 'apply' : 'dry run'}): ${ctx.file} -> ${ctx.repo.slug} (default branch ${ctx.repo.branch}; token permission ${ctx.repo.permission})`,
    `roadmap: ${ctx.counts.milestone} milestones, ${ctx.counts.evidence} Track E items, ${ctx.counts.test} Track V tests`,
    `github now: ${ctx.existing.issues.length} issues, ${ctx.existing.milestones.length} milestones, ${ctx.existing.labels.length} labels`,
    '', 'MILESTONES (section 5.12)',
    ...plan.milestones.map((m) => `  ${m.action.padEnd(10)} ${m.title}${m.from ? `   (was: ${m.from})` : ''}${m.close ? '   (close)' : ''}`),
    '', `LABELS: ${fmt(t.labels)}`,
    ...plan.labels.filter((l) => l.action !== 'unchanged').map((l) => `  ${l.action.padEnd(10)} ${l.name}   ${l.description}`),
    '', `ISSUES: ${fmt(t.issues)}`,
    ...Object.entries(t.byGroup).map(([g, c]) => `  ${g.padEnd(9)} ${fmt(c)}`),
  ];
  const closing = plan.issues.filter((i) => i.desired.state === 'closed');
  out.push(`  closed as completed (every exit box ticked): ${closing.length}${closing.length ? ` (${closing.map((i) => i.id).join(' ')})` : ''}`);
  out.push(`  left open (unticked boxes): ${plan.issues.filter((i) => i.desired.state === 'open').length}; no boxes, state untouched: ${plan.issues.filter((i) => i.desired.state === null).length}`);
  const touched = plan.issues.filter((i) => i.action !== 'create' && i.action !== 'unchanged');
  if (touched.length) out.push('', 'ISSUES TO UPDATE OR CLOSE', ...touched.map((i) => `  #${i.number ?? '?'} ${i.id} ${i.action}: ${i.changes.join(', ')}`));
  if (plan.closeIssues.length) out.push('', 'SECTION 5.12 CLOSE ROWS (still open on GitHub)', ...plan.closeIssues.map((c) => `  close #${c.number} ${c.title}`));
  out.push('', `DRIFT (the sync will not overwrite these; exit 1): ${plan.drift.length}`, ...plan.drift.map((d) => `  ${d.kind}: ${d.detail}`));
  out.push('', `FOREIGN ISSUES USING A ROADMAP ID (ignored): ${plan.foreign.length}`, ...plan.foreign.map((f) => `  #${f.number} ${f.title} (author ${f.author ?? 'unknown'}; not a trusted author, so not matched, rewritten or counted)`));
  out.push('', `TITLED LIKE A ROADMAP ITEM, NOT THE SYNC'S (ignored): ${plan.unmarked.length}`, ...plan.unmarked.map((u) => `  #${u.number} ${u.title} (no roadmap label and no sync marker)`));
  out.push('', `WRITES: ${writeCount(plan)} (ceiling ${ctx.maxWrites}${ctx.allowBulk ? ', bulk allowed' : ''})`);
  out.push('', `NOT MAPPED: ${plan.unmapped.length}`, ...plan.unmapped.map((u) => `  ${u}`));
  out.push('', isNoop(plan) ? 'Nothing to change: GitHub already matches the roadmap.' : ctx.apply ? '' : 'Nothing was written. Re-run with --apply to execute this plan.');
  return out.join('\n');
}

/* ------------------------------------------------------------------ apply */

async function applyPlan(plan, ctx) {
  const { slug } = ctx.repo;
  const failures = [];
  let consecutive = 0;
  const step = async (label, fn) => {
    if (consecutive >= MAX_CONSECUTIVE_FAILURES) return;
    try {
      await fn();
      consecutive = 0;
      console.log(`  ok    ${label}`);
    } catch (e) {
      consecutive += 1;
      failures.push(`${label}: ${e.message}`);
      console.log(`  FAIL  ${label}: ${e.message}`);
      if (consecutive >= MAX_CONSECUTIVE_FAILURES) failures.push(`stopped after ${MAX_CONSECUTIVE_FAILURES} consecutive failed writes; later steps were not attempted`);
    }
    await sleep(ctx.delay);
  };
  console.log('milestones');
  for (const m of plan.milestones) {
    if (m.action === 'create') {
      await step(`create milestone ${m.title}`, () => gh(['api', `repos/${slug}/milestones`, '-X', 'POST', '-f', `title=${m.title}`, '-f', 'state=open', '-f', `description=Synced from ROADMAP.md section 5.12. No due date: targets, not identities.`]));
    } else if (m.action === 'retitle') {
      await step(`retitle milestone ${m.from} -> ${m.title}`, () => gh(['api', `repos/${slug}/milestones/${m.number}`, '-X', 'PATCH', '-f', `title=${m.title}`]));
    }
  }
  console.log('labels');
  for (const l of plan.labels.filter((x) => x.action !== 'unchanged')) {
    await step(`${l.action} label ${l.name}`, () => gh(['label', 'create', l.name, '-R', slug, '--color', l.color, '--description', l.description, '--force']));
  }
  console.log('issues');
  for (const i of plan.issues.filter((x) => x.action !== 'unchanged' && x.action !== 'skip')) {
    const d = i.desired;
    if (i.action === 'create') {
      await step(`create ${i.title}`, async () => {
        const args = ['issue', 'create', '-R', slug, '--title', d.title, '--body-file', '-', ...d.labels.flatMap((l) => ['--label', l]), ...(d.milestone ? ['--milestone', d.milestone] : [])];
        const url = (await gh(args, { input: d.body })).trim();
        const n = /\/issues\/(\d+)/.exec(url)?.[1];
        if (d.state === 'closed') {
          if (!n) throw new Error(`created, but no issue number in "${url}"; re-run to close it`);
          await gh(['issue', 'close', n, '-R', slug, '--reason', 'completed']);
        }
      });
      continue;
    }
    await step(`${i.action} #${i.number} ${i.id}`, async () => {
      const args = ['issue', 'edit', String(i.number), '-R', slug];
      if (i.changes.includes('title')) args.push('--title', d.title);
      if (i.changes.includes('body')) args.push('--body-file', '-');
      (i.labelsAdd ?? []).forEach((l) => args.push('--add-label', l));
      (i.labelsRemove ?? []).forEach((l) => args.push('--remove-label', l));
      if (i.changes.includes('milestone')) args.push('--milestone', d.milestone);
      if (args.length > 5) await gh(args, { input: i.changes.includes('body') ? d.body : undefined });
      if (i.changes.includes('close')) await gh(['issue', 'close', String(i.number), '-R', slug, '--reason', 'completed']);
    });
  }
  for (const c of plan.closeIssues) await step(`close #${c.number} (section 5.12 close row)`, () => gh(['issue', 'close', String(c.number), '-R', slug, '--reason', 'completed']));
  for (const m of plan.milestones.filter((x) => x.close)) await step(`close milestone ${m.title}`, () => gh(['api', `repos/${slug}/milestones/${m.number}`, '-X', 'PATCH', '-f', 'state=closed']));
  return failures;
}

/* ------------------------------------------------------------------ main */

export async function run(argv) {
  const opts = parseArgs(argv);
  if (opts.help) {
    console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('//')).slice(0, 23).map((l) => l.slice(3)).join('\n'));
    return 0;
  }
  let text;
  try { text = fs.readFileSync(opts.file, 'utf8'); } catch (e) { throw new MeasureError(`cannot read ${opts.file}: ${e.message}`); }
  let parsed;
  try { parsed = parseRoadmap(text); } catch (e) {
    if (e instanceof RoadmapError) throw new MeasureError(`${opts.file} is not parsable: ${e.message}`);
    throw e;
  }
  const { repo, existing } = opts.existing ? readOffline(opts.existing, opts) : await readGitHub(opts);
  const file = opts.file.split('/').pop();
  const desired = desiredState(parsed, { file, repo: repo.slug, branch: repo.branch });
  const plan = planSync(desired, existing);
  const counts = parsed.items.reduce((a, x) => ({ ...a, [x.kind]: (a[x.kind] ?? 0) + 1 }), {});
  const ctx = { file: opts.file, repo, existing, counts, apply: opts.apply, delay: opts.delay, maxWrites: opts.maxWrites, allowBulk: opts.allowBulk };

  if (opts.json) {
    const slim = { ...plan, issues: plan.issues.map(({ desired: d, ...rest }) => ({ ...rest, labels: d.labels, milestone: d.milestone, state: d.state, ...(opts.bodies ? { body: d.body } : {}) })) };
    console.log(JSON.stringify({ repo: repo.slug, branch: repo.branch, counts, plan: slim }, null, 2));
    return plan.drift.length ? 1 : 0;
  }
  console.log(renderPlan(plan, ctx));
  if (opts.show) {
    const hit = plan.issues.find((i) => i.id === opts.show);
    console.log(hit ? `\n--- body of ${hit.title} ---\n${hit.desired.body}` : `\n--show: no roadmap id ${opts.show}`);
  }
  if (!opts.apply) return plan.drift.length ? 1 : 0;
  const writes = writeCount(plan);
  if (writes > opts.maxWrites && !opts.allowBulk) {
    throw new MeasureError(`the plan has ${writes} writes, which exceeds --max-writes ${opts.maxWrites}; nothing was written. Read the dry run, then re-run with --max-writes ${writes} (or --allow-bulk) if the bulk change is deliberate`);
  }
  console.log('');
  const failures = await applyPlan(plan, ctx);
  if (failures.length) {
    console.error(`\n${failures.length} step(s) failed; re-run to resume (the plan is recomputed from GitHub):`);
    failures.forEach((f) => console.error(`  ${f}`));
    return 1;
  }
  console.log(`\napplied. ${plan.drift.length ? `${plan.drift.length} drift item(s) remain (see above).` : 'No drift.'}`);
  return plan.drift.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (e) => {
    console.error(e instanceof MeasureError ? `could not measure: ${e.message}` : `error: ${e.stack ?? e}`);
    process.exitCode = e instanceof MeasureError ? 2 : 1;
  });
}
