#!/usr/bin/env node
/**
 * Reads the issues of one Jira Cloud project, and refuses to call a board empty unless the token was
 * first proven to work, to be the account the organisation profile names (its field `account-jira`), and to
 * see that project. Jira can answer a search made with a wrong or expired
 * token with 200 and no issues, so the search alone proves nothing.
 *
 *   node jira-read.mjs [--jql "<query>"] [--out <file>]
 *
 * Reads JIRA_BASE_URL, JIRA_EMAIL, JIRA_API_TOKEN and JIRA_PROJECT_KEY from the environment; no
 * credential is taken as an argument. Prints one JSON object, or writes it to --out.
 * Exit: 0 read, 3 read in part (truncation warning), 1 connected to another account, 2 could not read, a
 * crash included. Node uses 1 for its own failures too: it counts only with `other-account` in the output.
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { startedDirectly } from '../lib/entry.mjs';
import { kernelPlaces } from '../lib/kernel.mjs';

const MAX_PAGES = 500;
const blocked = (reason) => ({ status: 'blocked', reason: `could not read: ${reason}` });
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

async function get(fetchImpl, url, auth) {
  try {
    const res = await fetchImpl(url, {
      headers: { Authorization: auth, Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(30_000),
    });
    return { status: res.status, body: await res.json().catch(() => null) };
  } catch (error) {
    return { status: 0, body: null, error: error.cause?.code ?? error.name };
  }
}

const answered = (r) => (r.status === 0 ? `no answer (${r.error})` : `HTTP ${r.status}`);

/** The comparison with the organisation profile, which the kernel plugin keeps, or `{ error }`. */
async function comparison() {
  const lib = kernelPlaces().find((dir) => fs.existsSync(path.join(dir, 'connected-account.mjs')));
  if (!lib) return { error: 'the organisation profile cannot be read: install, enable or update emberdoor-core' };
  const load = (file) => import(pathToFileURL(path.join(lib, file)).href);
  const [{ matchAccount }, { resolveProjectRoot }] = [await load('connected-account.mjs'), await load('emberdoor.mjs')];
  return { compare: (account) => matchAccount({ root: resolveProjectRoot(), source: 'jira', account }) };
}

/** `compare({ site, ids, email })` answers as `matchAccount` of the kernel does, before anything of the project is asked for. */
export async function readProject({ compare, base, email, token, key, jql, fetchImpl = fetch }) {
  const missing = Object.entries({ JIRA_BASE_URL: base, JIRA_EMAIL: email, JIRA_API_TOKEN: token, JIRA_PROJECT_KEY: key })
    .filter(([, v]) => !v).map(([k]) => k);
  if (missing.length) return blocked(`not set: ${missing.join(', ')}`);
  let root = null;
  try { root = new URL(base); } catch { /* reported below */ }
  const local = root && ['127.0.0.1', 'localhost', '[::1]'].includes(root.hostname);
  if (!root || (root.protocol !== 'https:' && !local)) return blocked('JIRA_BASE_URL is not an https address');

  const api = `${base.replace(/\/+$/, '')}/rest/api/3`;
  const auth = `Basic ${Buffer.from(`${email}:${token}`).toString('base64')}`;

  const me = await get(fetchImpl, `${api}/myself`, auth);
  if (me.status === 0) return blocked(`no answer from /myself (${me.error})`);
  if (me.status !== 200 || !me.body?.accountId) return blocked(`the token is not accepted by /myself: ${answered(me)}`);
  const who = compare({ site: root.host + root.pathname, ids: [me.body.accountId], email: me.body.emailAddress });
  if (who.code === 1) return { status: 'other-account', reason: who.reason };
  if (who.code !== 0) return blocked(who.reason);
  const account = { name: who.account, compared: who.outcome === 'named', readOn: who.checkedOn };
  const project = await get(fetchImpl, `${api}/project/${encodeURIComponent(key)}`, auth);
  if (project.status === 200 && project.body?.key && project.body.key !== key) {
    return blocked(`JIRA_PROJECT_KEY is ${key}, but Jira returned the key ${project.body.key}: use that one`);
  }
  if (project.status !== 200 || project.body?.key !== key) {
    return blocked(`the account does not see project ${key}: ${answered(project)}`);
  }

  const query = new URLSearchParams({
    jql: jql || `project = "${key}" ORDER BY created ASC`,
    fields: '*navigable',
    expand: 'changelog',
    maxResults: '100',
  });
  const issues = [];
  const warnings = [];
  const seen = new Set();
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const r = await get(fetchImpl, `${api}/search/jql?${query}`, auth);
    if (r.status !== 200) return blocked(`search page ${page}: ${answered(r)}`);
    if (!isObject(r.body) || !Array.isArray(r.body.issues)) return blocked(`search page ${page} has no issues array`);
    issues.push(...r.body.issues);
    warnings.push(...[r.body.warnings ?? []].flat());
    const next = r.body.nextPageToken;
    if (!next) {
      if (r.body.isLast !== true) return blocked(`search page ${page} has no nextPageToken and does not say isLast`);
      return {
        status: warnings.length ? 'partial' : 'ok',
        note: `${issues.length ? `${issues.length} issues` : 'no issues visible to this account'}${account.compared ? '' : ` (${who.reason})`}`,
        account,
        warnings,
        issues,
      };
    }
    if (seen.has(next)) return blocked(`search page ${page} repeats a nextPageToken`);
    seen.add(next);
    query.set('nextPageToken', next);
  }
  return blocked(`more than ${MAX_PAGES} pages`);
}

async function main(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i += 2) {
    if (!['--jql', '--out'].includes(argv[i]) || argv[i + 1] === undefined) throw new Error(`unknown or incomplete option ${argv[i]}`);
    options[argv[i].slice(2)] = argv[i + 1];
  }
  const { out, jql } = options;
  // A file from an earlier run must not pass for the answer of this one.
  if (out) fs.rmSync(out, { force: true });
  const env = process.env;
  const { compare, error } = await comparison();
  const result = error ? blocked(error) : await readProject({
    compare,
    base: env.JIRA_BASE_URL, email: env.JIRA_EMAIL, token: env.JIRA_API_TOKEN, key: env.JIRA_PROJECT_KEY, jql,
  });
  const text = `${JSON.stringify(result)}\n`;
  if (out && result.issues) {
    fs.writeFileSync(out, text);
    process.stdout.write(`${JSON.stringify({ status: result.status, note: result.note, out })}\n`);
  } else {
    process.stdout.write(text);
  }
  process.exitCode = { ok: 0, 'other-account': 1, partial: 3, blocked: 2 }[result.status];
}

if (startedDirectly(import.meta.url)) {
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    process.stdout.write(`${JSON.stringify(blocked(error.message))}\n`);
    process.exitCode = 2;
  }
}
