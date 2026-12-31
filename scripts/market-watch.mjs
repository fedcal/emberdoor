#!/usr/bin/env node
/**
 * The quarterly competitor and communication watch (ROADMAP M91, REQ-MKT-014, Q77): an agent runs
 * it, the maintainer reads the difference.
 *
 *   node scripts/market-watch.mjs [--dry-run]
 *
 * Reads docs/growth/watchlist.json, asks GitHub (through `gh`, read only) and the pages in the list,
 * writes docs/growth/watch/<date>.json and compares it with the last one. A snapshot holds numbers,
 * dates, hashes, the headings of the pages (120 characters each) and which of our own sentences a README
 * contains; no other text of others. A page over PAGE_BYTES is not read: it counts as not retrieved.
 *
 * Triggers: a repository the list does not have, found by a search, with at least `minStars` stars;
 * a README that now has one of our sentences; a platform page that changed. A trigger is a reason to
 * read, not a finding about anybody.
 *
 * Exit 0 nothing to read, 1 a trigger, 2 something was not retrieved, or there is no earlier snapshot
 * to compare with. With something not retrieved no snapshot is written, so that a hole is never the
 * starting point of the next comparison.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TIMEOUT_MS = 30_000;
const SEARCH_LIMIT = '30';
const PAGE_BYTES = 4 * 1024 * 1024;
const REPOSITORY = /^[A-Za-z0-9][\w.-]*\/[A-Za-z0-9_.][\w.-]*$/;

const hash = (text) => createHash('sha256').update(text).digest('hex');
const plain = (text) => text.toLowerCase().replace(/[*_`]/g, '').replace(/\s+/g, ' ');
const headings = (text) => [...text.matchAll(/^#{1,3} +(.+?)\s*$/gm)].map((m) => m[1].replace(/\p{Cc}/gu, '').slice(0, 120));

export function readList(file) {
  const list = JSON.parse(fs.readFileSync(file, 'utf8'));
  const texts = (k) => Array.isArray(list[k]) && list[k].every((v) => typeof v === 'string' && v);
  if (list.v !== 1 || !Number.isInteger(list.minStars) || !['repositories', 'searches', 'ourSentences', 'pages'].every(texts)) throw new Error(`${file} does not have the expected shape`);
  if (!list.repositories.every((r) => REPOSITORY.test(r))) throw new Error('a repository is not written owner/name');
  if (!list.pages.every((p) => p.startsWith('https://'))) throw new Error('a page is not an https address');
  return list;
}

/** `source` answers for one address or throws. The result has `missing`, the addresses that did not answer. */
export async function takeSnapshot(list, source, date) {
  const missing = [];
  const ask = async (address, get) => { try { return await get(); } catch { missing.push(address); return null; } };
  const repositories = {};
  for (const name of list.repositories) {
    const facts = await ask(name, () => source.repo(name));
    const readme = facts && await ask(`${name} (README)`, () => source.readme(name));
    if (facts && readme !== null) repositories[name] = { ...facts, readme: hash(readme), ourSentences: list.ourSentences.filter((s) => plain(readme).includes(plain(s))) };
  }
  const found = {};
  for (const query of list.searches) {
    const answer = await ask(`search "${query}"`, async () => {
      const rows = await source.search(query);
      if (!rows.length) throw new Error('a search that finds nothing at all watches nothing');
      return rows;
    });
    for (const r of answer ?? []) {
      if (!list.repositories.includes(r.name) && r.stars >= list.minStars) found[r.name] = r.stars;
    }
  }
  const pages = {};
  for (const url of list.pages) {
    const text = await ask(url, () => source.page(url));
    if (text !== null) pages[url] = { hash: hash(text), headings: headings(text) };
  }
  return { v: 1, date, repositories, found, pages, missing };
}

/** What differs between two snapshots: `{ changes, triggers, exitCode }`. */
export function compareSnapshots(before, after) {
  const changes = [];
  const triggers = [];
  for (const [name, now] of Object.entries(after.repositories)) {
    const was = before.repositories[name];
    if (!was) { changes.push(`${name}: new in the list`); continue; }
    for (const k of ['stars', 'forks', 'pushed', 'licence', 'archived']) if (was[k] !== now[k]) changes.push(`${name}: ${k} ${was[k]} -> ${now[k]}`);
    if (was.readme !== now.readme) changes.push(`${name}: README changed`);
    for (const s of now.ourSentences.filter((x) => !was.ourSentences.includes(x))) triggers.push(`${name}: its README now has our sentence "${s}"`);
  }
  for (const [name, stars] of Object.entries(after.found)) if (!Object.hasOwn(before.found, name)) triggers.push(`${name}: found by a search, not in the list, ${stars} stars`);
  for (const [url, now] of Object.entries(after.pages)) {
    const was = before.pages[url];
    if (!was || was.hash === now.hash) continue;
    const added = now.headings.filter((h) => !was.headings.includes(h));
    const gone = was.headings.filter((h) => !now.headings.includes(h));
    triggers.push(`${url}: changed; headings added: ${added.join(', ') || 'none'}; removed: ${gone.join(', ') || 'none'}`);
  }
  return { changes, triggers, exitCode: triggers.length ? 1 : 0 };
}

const lastSnapshot = (dir, date) => {
  const names = fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => /^\d{4}-\d{2}-\d{2}\.json$/.test(n) && n < `${date}.json`).sort() : [];
  return names.length ? JSON.parse(fs.readFileSync(path.join(dir, names.at(-1)), 'utf8')) : null;
};

export async function watch({ list, dir, date, source, out = console.log, write = true }) {
  const now = await takeSnapshot(list, source, date);
  for (const m of now.missing) out(`not retrieved: ${m}`);
  const before = lastSnapshot(dir, date);
  const result = before ? compareSnapshots(before, now) : null;
  if (result) {
    out(`${before.date} -> ${date}: ${result.changes.length} change(s), ${result.triggers.length} trigger(s)`);
    for (const c of result.changes) out(`  ${c}`);
    for (const t of result.triggers) out(`  READ  ${t}`);
  } else out(`No snapshot before ${date} in ${dir}: nothing was compared.`);
  if (now.missing.length) { out('Not complete, so no snapshot was written.'); return 2; }
  if (write) {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${date}.json`), `${JSON.stringify({ ...now, missing: undefined }, null, 2)}\n`);
  }
  return result ? result.exitCode : 2;
}

function gh(args) {
  const r = spawnSync('gh', args, { encoding: 'utf8', timeout: TIMEOUT_MS, maxBuffer: 16 * 1024 * 1024 });
  if (r.error || r.status !== 0) throw new Error('gh did not answer');
  return r.stdout;
}

/** The text of a page of at most `maxBytes`. A longer one throws, and the rest of it is not taken. */
export async function readPage(url, { maxBytes = PAGE_BYTES } = {}) {
  const r = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const parts = [];
  let size = 0;
  for await (const part of r.body ?? []) {
    size += part.length;
    // Leaving the loop cancels the body.
    if (size > maxBytes) throw new Error(`over ${maxBytes} bytes`);
    parts.push(part);
  }
  return Buffer.concat(parts).toString('utf8');
}

const live = {
  repo: (name) => {
    const r = JSON.parse(gh(['api', `repos/${name}`]));
    return { stars: r.stargazers_count, forks: r.forks_count, pushed: r.pushed_at.slice(0, 10), licence: r.license?.spdx_id ?? null, archived: r.archived };
  },
  readme: (name) => gh(['api', `repos/${name}/readme`, '-H', 'Accept: application/vnd.github.raw+json']),
  search: (query) => JSON.parse(gh(['search', 'repos', '--limit', SEARCH_LIMIT, '--sort', 'stars', '--json', 'fullName,stargazersCount', '--', query])).map((r) => ({ name: r.fullName, stars: r.stargazersCount })),
  page: (url) => readPage(url),
};

async function main(args) {
  if (args.some((a) => a !== '--dry-run')) { console.error('usage: node scripts/market-watch.mjs [--dry-run]'); return 2; }
  const list = readList(path.join(ROOT, 'docs', 'growth', 'watchlist.json'));
  return watch({ list, dir: path.join(ROOT, 'docs', 'growth', 'watch'), date: new Date().toISOString().slice(0, 10), source: live, write: !args.length });
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (err) => { console.error(`could not measure: ${err.message}`); process.exitCode = 2; });
}
