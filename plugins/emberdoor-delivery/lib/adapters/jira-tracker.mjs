/**
 * The items of a project whose tracker is Jira Cloud: the part `tracker` of lib/platform-parts.mjs. Node standard library only.
 * It only reads, and its client can do nothing else. Never tried with a token on a real site.
 *
 *   create({ tenant, client }) -> { readItems, readItem }
 *   baseFor(site) -> the origin that is asked, or null when the site is not one of Atlassian's own addresses
 *
 * Calls (https://developer.atlassian.com/cloud/jira/platform/swagger-v3.v3.json, read 2026-12-31): one item, and its changelog, oldest
 * first, in pages. Both need "Browse projects" on the project, and `read:jira-work` for a token with scopes.
 *
 * Address, in `tracker.site` (https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/, read 2026-12-31):
 *   https://<name>.atlassian.net                  a token without scopes: it may do all that its account may
 *   https://api.atlassian.com/ex/jira/<cloud id>  a token with scopes, so one that can only read
 * The credential goes to no other host: whoever changes the delivery file cannot send it to a server of their own.
 *
 * The history of an item comes from its changelog. When that does not lead to the state and the person that the item has now, something is
 * missing or changed between the two calls. Then nothing is said of it, and the next run reads it again. One case cannot be seen: with no
 * change of the state in the changelog, the state now counts from the day the item was made.
 */
import { say } from '../messages.mjs';

export const READ_ONLY = true;
const platform = 'Jira';
const SITE = /^[a-z0-9][a-z0-9-]{0,62}\.atlassian\.net$/;
const GATEWAY = 'api.atlassian.com';
const CLOUD = /^\/ex\/jira\/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const KEY = /^[A-Z][A-Z0-9_]{1,30}-[1-9]\d{0,8}$/;
const PAGE = 100;
const PAGES = 5;

const pathIn = (url) => url.pathname.replace(/\/$/, '');
function placeOf(site) {
  let url;
  try { url = new URL(site); } catch { return null; }
  if (url.protocol !== 'https:' || url.port || url.username || url.password || url.search || url.hash) return null;
  const own = SITE.test(url.hostname) && pathIn(url) === '';
  return own || (url.hostname === GATEWAY && CLOUD.test(pathIn(url))) ? { origin: url.origin, prefix: pathIn(url) } : null;
}
export const baseFor = (site) => placeOf(site)?.origin ?? null;

/** Atlassian publishes no form, and says that the length varies (the page above). So this only keeps back what is plainly another thing. */
export const isCredential = (value) => /^[\x21-\x7e]{20,1000}$/.test(value) && !/^(gh[pousr]_|github_pat_|glpat-|xox[a-z]-|AKIA|-----)/.test(value);
export const headers = (token, user) => ({ accept: 'application/json', authorization: user ? `Basic ${Buffer.from(`${user}:${token}`, 'utf8').toString('base64')}` : `Bearer ${token}` });

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v) => typeof v === 'string' && v !== '';
const unusable = (code, values) => ({ status: 'could-not-measure', reason: say(code, { platform, ...values }) });

/** `2024-08-18T03:05:52.966-0700` in UTC, to the second; null for anything else. */
export function timeOf(value) {
  const m = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.\d{1,9})?(?:Z|([+-]\d{2}):?(\d{2}))$/.exec(typeof value === 'string' ? value : '');
  const ms = m ? Date.parse(`${m[1]}${m[2] ? `${m[2]}:${m[3]}` : 'Z'}`) : NaN;
  return Number.isNaN(ms) ? null : new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

const ACCOUNT = /^[A-Za-z0-9][A-Za-z0-9:._-]{0,127}$/;
/** The account, null when nobody has the item, undefined when it cannot be read. `unknown` stands for a deleted user whose id is lost. */
const accountOf = (id) => (id === null || id === '' ? null : typeof id === 'string' && id !== 'unknown' && ACCOUNT.test(id) ? { provider: 'jira', accountId: id } : undefined);

/** The item as it is now, or null when the answer has not the documented form. */
function nowOf(data) {
  const f = isObject(data) ? data.fields : null;
  if (!isObject(f) || !isText(data.key) || !isObject(f.status) || !isText(f.status.id) || !isText(f.status.name) || !isText(f.project?.key) || !Object.hasOwn(f, 'assignee')) return null;
  const [createdAt, assignee] = [timeOf(f.created), f.assignee === null ? null : accountOf(f.assignee?.accountId)];
  return createdAt && assignee !== undefined ? { key: data.key, project: f.project.key, createdAt, status: { id: f.status.id, name: f.status.name }, assignee } : null;
}

/** Both sides of a move. The answer has a field called `toString`, which every object has: here only a written one is seen. */
function sidesOf(x) {
  const { from = null, to = null, fromString: before, toString: after } = Object.assign(Object.create(null), x);
  return { from, to, before, after };
}

/** What one entry of the changelog did to the two fields. A field that somebody else made can have the same name, so its id counts. */
function changeIn(entry) {
  const at = timeOf(entry?.created);
  if (!at || !Array.isArray(entry.items) || !entry.items.every(isObject)) return null;
  const of = (name) => entry.items.filter((x) => (x.fieldId ?? x.field) === name).map(sidesOf);
  return { at, status: of('status'), assignee: of('assignee') };
}

const chainOf = (changes, name) => changes.flatMap((c) => c[name]);

function historyOf(now, entries, stateMap) {
  const changes = entries.map(changeIn);
  if (changes.includes(null)) return 'answer-shape';
  const [moves, hands] = [chainOf(changes, 'status'), chainOf(changes, 'assignee')];
  const joined = (list) => list.every((x, i) => i === 0 || x.from === list[i - 1].to);
  const inOrder = changes.every((c, i) => i === 0 || changes[i - 1].at <= c.at);
  const ends = (moves.length ? moves.at(-1).to === now.status.id : true) && (hands.length ? accountOf(hands.at(-1).to)?.accountId === now.assignee?.accountId : true);
  if (!inOrder || !joined(moves) || !joined(hands) || !ends) return 'item-history-does-not-lead';

  // A state that was given another name keeps its id: the name it has now is the one that the delivery file maps.
  const named = (id, name) => (id === now.status.id ? now.status.name : name);
  let state = moves.length ? named(moves[0].from, moves[0].before) : now.status.name;
  let assignee = hands.length ? accountOf(hands[0].from) : now.assignee;
  const facts = [];
  const note = (at) => {
    if (!isText(state) || assignee === undefined) return false;
    const mapped = Object.hasOwn(stateMap, state) ? stateMap[state] : 'unmapped';
    const last = facts.at(-1);
    const fact = { state: mapped, assignee, at, ref: `item/${now.key}`, ...(mapped === 'unmapped' ? { native: state } : {}) };
    if (!last || last.state !== fact.state || last.native !== fact.native || last.assignee?.accountId !== assignee?.accountId) facts.push(fact);
    return true;
  };
  if (!note(now.createdAt)) return 'answer-shape';
  for (const c of changes) {
    const [move, hand] = [c.status.at(-1), c.assignee.at(-1)];
    if (move) state = named(move.to, move.after);
    if (hand) assignee = accountOf(hand.to);
    if ((move || hand) && !note(c.at)) return 'answer-shape';
  }
  return facts;
}

/** The words of a document of Atlassian, one line for each paragraph (https://developer.atlassian.com/cloud/jira/platform/apis/document/structure/). */
function linesOf(node, depth = 0) {
  if (typeof node === 'string') return node;
  if (!isObject(node) || depth > 50) return '';
  if (typeof node.text === 'string') return node.text;
  const inner = (Array.isArray(node.content) ? node.content : []).map((x) => linesOf(x, depth + 1)).join('');
  return node.type === 'hardBreak' ? '\n' : ['paragraph', 'heading', 'codeBlock'].includes(node.type) ? `${inner}\n` : inner;
}

export function create({ tenant, client }) {
  const at = placeOf(tenant.tracker.site)?.prefix ?? '';
  const stateMap = tenant.tracker.stateMap ?? {};
  const ask = (key, rest) => client.request('task.read', `${at}/rest/api/3/issue/${key}${rest}`);

  /** Every entry, or why not. More pages than PAGES: nothing, because a list that was cut says nothing of what is behind the cut. */
  async function changelog(key) {
    const entries = [];
    for (let page = 0; page < PAGES; page += 1) {
      const r = await ask(key, `/changelog?startAt=${entries.length}&maxResults=${PAGE}`);
      if (r.status !== 'ok') return { failed: r.status === 'not-found' ? unusable('item-history-does-not-lead', { item: key }) : r };
      if (!isObject(r.data) || !Array.isArray(r.data.values) || r.data.startAt !== entries.length || typeof r.data.isLast !== 'boolean') return { failed: unusable('answer-shape') };
      entries.push(...r.data.values);
      if (r.data.isLast) return r.data.total === entries.length ? { entries } : { failed: unusable('item-history-does-not-lead', { item: key }) };
      if (!r.data.values.length) return { failed: unusable('answer-shape') };
    }
    return { failed: unusable('item-history-cut', { item: key }) };
  }

  return {
    async readItems(key) {
      if (!KEY.test(key)) return { status: 'not-found' };
      const r = await ask(key, '?fields=status,assignee,created,project');
      if (r.status !== 'ok') return r;
      const now = nowOf(r.data);
      if (!now) return unusable('answer-shape');
      const log = await changelog(key);
      if (log.failed) return log.failed;
      const items = historyOf(now, log.entries, stateMap);
      // An item that was moved answers under its new key, and whoever asked is told that it is another one.
      return typeof items === 'string' ? unusable(items, { item: key }) : { status: 'ok', id: now.key, project: now.project, items };
    },
    async readItem(key) {
      if (!KEY.test(key)) return { status: 'not-found' };
      const r = await ask(key, '?fields=summary,description,components');
      if (r.status !== 'ok') return r;
      const f = r.data?.fields;
      if (!isObject(f) || r.data.key !== key) return unusable('answer-shape');
      const components = Array.isArray(f.components) ? f.components.map((c) => c?.name).filter(isText) : [];
      return { status: 'ok', item: { title: isText(f.summary) ? f.summary : null, text: f.description === null ? '' : linesOf(f.description).trimEnd(), requirement: null, criteria: [], components } };
    },
  };
}
