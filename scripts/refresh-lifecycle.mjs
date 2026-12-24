#!/usr/bin/env node
/**
 * Read every vendor page behind plugins/foundry-dev/references/stack-lifecycle.json again and write the
 * new table (ROADMAP M44). Run every month by .github/workflows/lifecycle-refresh.yml, which proposes the
 * result for review. It never commits, pushes or opens anything itself.
 *
 *   node scripts/refresh-lifecycle.mjs --write              fetch, then rewrite the table
 *   node scripts/refresh-lifecycle.mjs                      fetch, print what would change, write nothing
 *   node scripts/refresh-lifecycle.mjs --from <dir>         read saved pages instead of the network
 *   node scripts/refresh-lifecycle.mjs --validate           only check the two files already on disk
 *
 *   --save <dir>        keep the pages it fetched, in the form --from reads
 *   --on <YYYY-MM-DD>   the day of reading, for --from only (default: today, UTC)
 *   --summary <file>    also write the list of changes to this file, as Markdown
 *   --record-verified   set verifiedOn in stack-versions.json. Only a CI run may: it is refused unless
 *                       GitHub Actions started this process, and the address of the run is stored with it.
 *
 * Exit codes: 0 read (and written); 2 a page could not be fetched or no longer says what it said, or the
 * arguments are unusable. Then nothing is written, whatever the other pages answered.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { buildSnapshot, renderSnapshot, sourceUrls, stampResolver, summarise } from './lib/lifecycle-refresh.mjs';
import { isDay, loadLifecycle } from '../plugins/foundry-dev/scripts/lib/lifecycle.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REFERENCES = 'plugins/foundry-dev/references';
const MAX_BYTES = 8 * 1024 * 1024;
const TRIES = 3;
const TIMEOUT_MS = 45_000;
// Without a language some pages answer in the reader's own, and every quoted statement would be missing.
const HEADERS = { 'user-agent': 'stack-lifecycle-refresh', 'accept-language': 'en-US,en' };

const fileFor = (url) => `${new URL(url).hostname}-${createHash('sha256').update(url).digest('hex').slice(0, 12)}.txt`;
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

async function fetchOnce(url) {
  const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(TIMEOUT_MS), headers: HEADERS });
  if (!res.ok) throw new Error(`answered ${res.status}`);
  if (new URL(res.url).protocol !== 'https:') throw new Error('redirected away from https');
  const body = Buffer.from(await res.arrayBuffer());
  if (body.length > MAX_BYTES) throw new Error(`is larger than ${MAX_BYTES} bytes`);
  return body.toString('utf8');
}

async function fetchPage(url) {
  for (let n = 1; ; n += 1) {
    try { return await fetchOnce(url); } catch (e) {
      if (n === TRIES) throw new Error(`${url} ${e.name === 'TimeoutError' ? 'did not answer in time' : e.message}`);
      await wait(2000 * n);
    }
  }
}

async function readBodies({ from, save }) {
  const urls = sourceUrls();
  const errors = [];
  const pairs = await Promise.all(urls.map(async (url) => {
    try {
      return [url, from ? fs.readFileSync(path.join(from, fileFor(url)), 'utf8') : await fetchPage(url)];
    } catch (e) {
      errors.push(from ? `${url}: no saved page (${e.code ?? e.message})` : e.message);
      return [url, null];
    }
  }));
  if (save && !errors.length) {
    fs.mkdirSync(save, { recursive: true });
    for (const [url, body] of pairs) fs.writeFileSync(path.join(save, fileFor(url)), body);
  }
  return { bodies: Object.fromEntries(pairs), errors };
}

function runAddress(env) {
  if (env.GITHUB_ACTIONS !== 'true' || !env.GITHUB_RUN_ID) throw new Error('--record-verified is for a CI run: verifiedOn is a date CI records, never one written by hand');
  return `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`;
}

function validate(dir) {
  const table = loadLifecycle(path.join(dir, 'stack-lifecycle.json'));
  if (!table.ok) throw new Error(table.reason);
  const { verifiedOn, verifiedBy } = JSON.parse(fs.readFileSync(path.join(dir, 'stack-versions.json'), 'utf8'));
  if ((verifiedOn === null) !== (verifiedBy === null) || (verifiedOn !== null && !isDay(verifiedOn))) throw new Error('verifiedOn and verifiedBy must both be null, or a day and the CI run that recorded it');
  process.stdout.write(`${Object.keys(table.data.products).length} entries are valid; verifiedOn is ${verifiedOn}\n`);
}

async function main(argv) {
  const { values: o } = parseArgs({ args: argv, options: {
    write: { type: 'boolean' }, validate: { type: 'boolean' }, 'record-verified': { type: 'boolean' },
    from: { type: 'string' }, save: { type: 'string' }, on: { type: 'string' }, summary: { type: 'string' }, root: { type: 'string', default: ROOT },
  } });
  const dir = path.join(o.root, REFERENCES);
  if (o.validate) { validate(dir); return 0; }
  if (o.on && !o.from) throw new Error('--on goes with --from: a page fetched now was read today');
  if (o['record-verified'] && (o.from || !o.write)) throw new Error('--record-verified needs --write and pages fetched now');
  const by = o['record-verified'] ? runAddress(process.env) : null;
  const today = o.on ?? new Date().toISOString().slice(0, 10);
  const table = path.join(dir, 'stack-lifecycle.json');
  const previous = fs.existsSync(table) ? JSON.parse(fs.readFileSync(table, 'utf8')) : null;
  const { bodies, errors: unread } = await readBodies(o);
  const { data, errors = [] } = unread.length ? { errors: unread } : buildSnapshot({ bodies, previous, today });
  if (errors.length) {
    for (const e of errors) process.stderr.write(`${process.env.GITHUB_ACTIONS === 'true' ? '::error title=Support data::' : ''}${e}\n`);
    process.stderr.write('Nothing was written. Read the page, then correct its reader in scripts/lib/lifecycle-sources.mjs.\n');
    return 2;
  }
  const summary = summarise(previous, data);
  process.stdout.write(summary);
  if (o.summary) fs.writeFileSync(o.summary, summary);
  if (!o.write) return 0;
  const resolver = path.join(dir, 'stack-versions.json');
  const stamped = by ? stampResolver(fs.readFileSync(resolver, 'utf8'), { on: today, by }) : null;
  fs.writeFileSync(table, renderSnapshot(data));
  if (stamped) fs.writeFileSync(resolver, stamped);
  return 0;
}

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (e) {
  process.stderr.write(`could not refresh: ${e.message}\n`);
  process.exitCode = 2;
}
