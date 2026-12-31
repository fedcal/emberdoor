/**
 * What a forge knows and a repository does not: merged pull requests and releases, saved as files by a person or a job. No
 * network here. The commands that write the two files are below, and they stand in the message when a file is missing.
 * Logins are never printed. Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { readJson } from './standards-catalogue.mjs';

export const COMMANDS = {
  'pull-requests': 'gh pr list --state merged --limit 5000 --json number,url,author,mergedAt,reviews',
  releases: 'gh api "repos/{owner}/{repo}/releases" --paginate',
};
/** The sizes at which gh stops by itself, so a list of this length may be cut. */
const PAGE_ENDS = [30, 100, 1000, 5000];
const isTime = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v) && !Number.isNaN(Date.parse(v));
const inside = (project, time) => time.slice(0, 10) >= project.from && time.slice(0, 10) <= project.on;

/** { rows, file }, { absent, why } or { why } for one export in .emberdoor/exports. */
export function readExport(project, name) {
  const file = path.join(project.base, 'exports', `${name}.json`);
  if (!fs.existsSync(file)) return { absent: true, why: `no exports/${name}.json beside the registers. Save it with: ${COMMANDS[name]}` };
  const { value, why } = readJson(file);
  if (why) return { why };
  return Array.isArray(value) ? { rows: value, file } : { why: `exports/${name}.json is not a list` };
}

const SETTLES = ['APPROVED', 'CHANGES_REQUESTED', 'DISMISSED'];
/** The export of gh does not always say "is_bot": an app is "app/<name>" or "<name>[bot]", and some come with a bare name. */
const PROGRAMS = ['dependabot', 'renovate', 'renovate-bot', 'github-actions', 'copilot-pull-request-reviewer'];
const isProgram = ({ is_bot: bot, login }) => bot === true || /^app\/|\[bot\]$/i.test(login) || PROGRAMS.includes(login.toLowerCase());

/** The first approval by another person that still stood at the merge, or null. A comment does not change an approval. */
function approval(pr) {
  const before = pr.reviews.filter((r) => SETTLES.includes(r?.state) && r.author?.login && r.author.login !== pr.author?.login && !isProgram(r.author) && isTime(r.submittedAt) && Date.parse(r.submittedAt) <= Date.parse(pr.mergedAt));
  const byTime = [...before].sort((a, b) => Date.parse(a.submittedAt) - Date.parse(b.submittedAt));
  const last = Object.values(Object.groupBy(byTime, (r) => r.author.login)).map((all) => all.at(-1));
  return last.filter((r) => r.state === 'APPROVED').map((r) => r.submittedAt).sort()[0] ?? null;
}

/** The pull requests merged in the period: { merged: [{ number, url, mergedOn, approvedOn }], file, cut } or { absent, why }. */
export function mergedIn(project) {
  const read = readExport(project, 'pull-requests');
  if (read.why) return read;
  const odd = read.rows.findIndex((p) => !Number.isInteger(p?.number) || !isTime(p.mergedAt) || !Array.isArray(p.reviews) || !p.author?.login);
  if (odd >= 0) return { why: `exports/pull-requests.json: entry ${odd + 1} lacks its number, author, mergedAt or reviews. Save it with: ${COMMANDS['pull-requests']}` };
  const merged = read.rows.filter((p) => inside(project, p.mergedAt)).map((p) => ({ number: p.number, url: p.url ?? null, mergedOn: p.mergedAt.slice(0, 10), approvedOn: approval(p)?.slice(0, 10) ?? null }));
  return { merged, file: read.file, cut: PAGE_ENDS.includes(read.rows.length) };
}

/** The releases published in the period: { released: [{ tag, on, assets, notes }], file } or { absent, why }. */
export function releasedIn(project) {
  const read = readExport(project, 'releases');
  if (read.why) return read;
  const out = read.rows.filter((r) => r?.draft !== true);
  const odd = out.findIndex((r) => typeof r?.tag_name !== 'string' || !isTime(r.published_at) || !Array.isArray(r.assets));
  if (odd >= 0) return { why: `exports/releases.json: entry ${odd + 1} lacks tag_name, published_at or assets. Save it with: ${COMMANDS.releases}` };
  return { released: out.filter((r) => inside(project, r.published_at)).map((r) => ({ tag: r.tag_name, on: r.published_at.slice(0, 10), assets: r.assets.map((a) => String(a?.name ?? '')), notes: String(r.body ?? '').trim() !== '' })), file: read.file };
}
