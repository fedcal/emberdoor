// Reads who contributed from GitHub's public data through `gh api`. Only logins, profile URLs,
// account types, dates, file paths and labels are read: never commit authors or e-mail addresses
// (no `anon=1`, no user profile lookups). Anything unreadable throws; it is never "nobody".
// Node standard library only.
import { KINDS, LOGIN } from './contributors.mjs';

const MAX_COMMITS_READ = 30;
// A tool named in commit trailers is not a contributor.
const TOOLS = new Set(['claude']);
const REFUSED = new Set(['invalid', 'duplicate', 'spam', 'wontfix']);

const parse = (text, what) => {
  try { return JSON.parse(text); } catch { throw new Error(`unreadable answer for ${what}: not JSON`); }
};

async function list(gh, path) {
  const pages = parse(await gh(['api', '--paginate', '--slurp', path]), path);
  if (!Array.isArray(pages) || !pages.every(Array.isArray)) throw new Error(`unreadable answer for ${path}: not a list`);
  return pages.flat();
}

/** Contribution kinds that a set of changed paths shows. `design` cannot be read from paths. */
export function kindsOfFiles(paths) {
  return paths.map((p) => {
    if (/(^|\/)(test|tests|e2e)\/|\.(test|spec)\.[cm]?[jt]sx?$/.test(p)) return 'tests';
    if (/^site\/src\/content\/docs\/(?!en\/)[a-z]{2}\/|^README\.[a-z]{2}\.md$/.test(p)) return 'translation';
    if (/^(docs|site\/src\/content\/docs)\/|^[^/]+\.md$/.test(p)) return 'documentation';
    return 'code';
  });
}

const paths = (files, what) => files.map((f) => {
  if (typeof f?.filename !== 'string') throw new Error(`unreadable answer for ${what}: a file without a name`);
  return f.filename;
});

/** One record per thing a person did: who, which kind, and the day. */
function collector(leftOut) {
  const people = new Map();
  const bots = new Map();
  const add = (user, kinds, at) => {
    if (user === null) return; // a deleted account
    if (typeof user?.login !== 'string' || !LOGIN.test(user.login) || typeof user.html_url !== 'string') {
      throw new Error('unreadable answer: a user without a login and a profile URL');
    }
    const { login, html_url: profile, type } = user;
    if (TOOLS.has(login.toLowerCase()) || leftOut.has(login.toLowerCase())) return;
    if (type === 'Bot' || login.endsWith('[bot]')) { bots.set(login, { github: login, profile }); return; }
    const seen = people.get(login) ?? { github: login, profile, kinds: new Set(), days: [] };
    people.set(login, {
      ...seen,
      kinds: new Set([...seen.kinds, ...kinds]),
      days: at ? [...seen.days, String(at).slice(0, 10)] : seen.days,
    });
  };
  const result = () => ({
    people: [...people.values()]
      .filter((p) => p.kinds.size > 0 && p.days.length > 0)
      .map((p) => ({ github: p.github, profile: p.profile, contributions: KINDS.filter((k) => p.kinds.has(k)), since: [...p.days].sort()[0] })),
    automations: [...bots.values()],
  });
  return { add, result };
}

const counts = (user, creator, leftOut) =>
  Boolean(user?.login) && user.type !== 'Bot' && user.login !== creator
  && !TOOLS.has(user.login.toLowerCase()) && !leftOut.has(user.login.toLowerCase());

async function fromPulls(gh, base, pulls, creator, leftOut, add) {
  for (const pull of pulls) {
    if (!pull.merged_at) { if (pull.user?.type === 'Bot') add(pull.user, [], null); continue; }
    if (!counts(pull.user, creator, leftOut)) { add(pull.user, [], null); continue; }
    const path = `${base}/pulls/${pull.number}/files?per_page=100`;
    add(pull.user, kindsOfFiles(paths(await list(gh, path), path)), pull.created_at);
  }
}

function fromIssues(issues, add) {
  for (const issue of issues.filter((i) => !i.pull_request)) {
    const labels = (issue.labels ?? []).map((l) => l.name);
    const refused = ['not_planned', 'duplicate'].includes(issue.state_reason) || labels.some((l) => REFUSED.has(l));
    if (refused) continue;
    add(issue.user, [labels.includes('enhancement') ? 'ideas' : 'reports'], issue.created_at);
  }
}

function fromReviewComments(comments, pulls, add) {
  const author = new Map(pulls.map((p) => [String(p.number), p.user?.login]));
  for (const comment of comments) {
    const number = String(comment.pull_request_url ?? '').split('/').pop();
    if (comment.user && comment.user.login !== author.get(number)) add(comment.user, ['review'], comment.created_at);
  }
}

/** People with commits on the default branch and no merged pull request. */
async function fromCommits(gh, base, contributors, authors, creator, leftOut, add) {
  for (const user of contributors) {
    if (!counts(user, creator, leftOut) || authors.has(user.login)) { add(user, [], null); continue; }
    const commits = await list(gh, `${base}/commits?author=${encodeURIComponent(user.login)}&per_page=100`);
    for (const commit of commits.slice(-MAX_COMMITS_READ)) {
      const path = `${base}/commits/${commit.sha}`;
      const detail = parse(await gh(['api', path]), path);
      if (!Array.isArray(detail?.files)) throw new Error(`unreadable answer for ${path}: no files`);
      add(user, kindsOfFiles(paths(detail.files, path)), commit.commit?.committer?.date);
    }
  }
}

/** What GitHub shows: `{ people, automations }`, without the creator's inferred work or anyone left out. */
export async function readGitHub({ gh, repository, creator, leftOut }) {
  const base = `repos/${repository}`;
  const contributors = await list(gh, `${base}/contributors?per_page=100`);
  if (contributors.length === 0) throw new Error('unreadable answer: GitHub lists no contributor at all');
  const pulls = await list(gh, `${base}/pulls?state=all&per_page=100`);
  const issues = await list(gh, `${base}/issues?state=all&per_page=100`);
  const comments = await list(gh, `${base}/pulls/comments?per_page=100`);
  const out = new Set(leftOut.map((login) => login.toLowerCase()));
  const { add, result } = collector(out);
  await fromPulls(gh, base, pulls, creator, out, add);
  fromIssues(issues.filter((i) => i.user?.login !== creator), add);
  fromReviewComments(comments.filter((c) => c.user?.login !== creator), pulls, add);
  const authors = new Set(pulls.filter((p) => p.merged_at).map((p) => p.user?.login));
  await fromCommits(gh, base, contributors, authors, creator, out, add);
  return result();
}
