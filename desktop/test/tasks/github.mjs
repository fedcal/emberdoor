/**
 * An invented GitHub in memory, behind a stand-in for `gh`: it keeps issues, comments, one Project and branches, and answers as
 * docs.github.com said on 25 December 2026. A test can lose the next change before or after it arrives, or refuse it.
 */
import { printed } from '../github.mjs';

export const PLACE = 'example/orders';
export const TASK = `github:${PLACE}#70`;
export const sha = (letter) => letter.repeat(40);
/** In every error, so that a test can see that no word of it goes any further. */
export const PLANTED = 'gho_planted';
export const USERS = { octocat: { id: 583231, login: 'octocat' }, anna: { id: 11, login: 'anna' }, bianca: { id: 12, login: 'bianca' }, guest: { id: 13, login: 'guest' } };
const OPTIONS = [{ id: 'o1', name: 'To do' }, { id: 'o2', name: 'Doing' }, { id: 'o3', name: 'Done' }];
const LONG_AGO = '2026-12-01T08:00:00Z';

const no = (code, message = PLANTED, headers = {}) => ({ code, body: { message }, headers });
const ok = (body, code = 200) => ({ code, body });

function tablesOf() {
  const issue = (number, more = {}) => ({
    number, node_id: `I_${number}`, title: `Task ${number}`, body: 'First\nsecond', state: 'open', state_reason: null, labels: [{ name: 'bug' }], assignees: [USERS.anna], user: USERS.anna,
    created_at: LONG_AGO, updated_at: LONG_AGO, repository_url: `https://api.github.com/repos/${PLACE}`, ...more,
  });
  return {
    repository: { node_id: 'R_1', full_name: PLACE, default_branch: 'main', archived: false, has_issues: true, permissions: { admin: false, maintain: false, push: true, triage: true, pull: true } },
    issues: new Map([[70, issue(70)], [71, issue(71, { pull_request: {} })]]),
    comments: [], labels: ['bug', 'ui', 'a, b'], branches: new Map([['main', sha('a')]]), commits: [sha('a'), sha('b')],
    people: [USERS.octocat, USERS.anna, USERS.bianca], boards: null,
    types: [{ name: 'Bug', isEnabled: true }, { name: 'Feature', isEnabled: true }, { name: 'Old one', isEnabled: false }], notToRead: null,
    project: { id: 'PVT_1', title: 'Orders', closed: false, viewerCanUpdate: true, options: OPTIONS },
    items: [{ id: 'PVTI_1', number: 70, status: 'To do', updatedAt: LONG_AGO }],
    issue,
  };
}

const listed = (nodes) => nodes && { totalCount: nodes.length, nodes };
/** What GraphQL is asked, by the name of the question. */
function answersOfProject(s, at) {
  const projectOf = ({ options, ...rest } = s.project) => ({ ...rest, field: options ? { id: 'F1', options } : null });
  const nodeOf = (id) => {
    const item = s.items.find((one) => one.id === id);
    if (item) return { id, updatedAt: item.updatedAt, project: projectOf(), content: { number: item.number, repository: { nameWithOwner: PLACE } }, fieldValueByName: item.status === null ? null : { name: item.status } };
    if (id === s.project.id) return projectOf();
    if (id === s.repository.node_id) return { issueTypes: listed(s.types), projectsV2: listed(s.boards ? s.boards.own : [projectOf()]), owner: { projectsV2: listed(s.boards?.all ?? [projectOf()]) } };
    const issue = [...s.issues.values()].find((one) => one.node_id === id);
    const nodes = s.items.filter(({ number }) => number === issue?.number).map((one) => ({ id: one.id, project: { id: s.project.id, title: s.project.title } }));
    return issue ? { projectItems: { totalCount: nodes.length, nodes } } : null;
  };
  return {
    read: ({ id }, query) => { const node = nodeOf(id);
      if (s.notToRead && query.includes(s.notToRead)) return ok({ data: { node: null }, errors: [{ type: 'INSUFFICIENT_SCOPES', message: PLANTED }] });
      return ok(node ? { data: { node } } : { data: { node: null }, errors: [{ type: 'NOT_FOUND', message: PLANTED }] }); },
    AddToProject({ content }) {
      const { number } = [...s.issues.values()].find((one) => one.node_id === content);
      s.items.push({ id: `PVTI_${number}`, number, status: s.firstStatus ?? null, updatedAt: at() });
      return ok({ data: { addProjectV2ItemById: { item: { id: `PVTI_${number}` } } } });
    },
    SetStatus({ item, option }) {
      Object.assign(s.items.find(({ id }) => id === item), { status: OPTIONS.find(({ id }) => id === option).name, updatedAt: at() });
      return ok({ data: { updateProjectV2ItemFieldValue: { projectV2Item: { id: item } } } });
    },
  };
}

const byLogin = (login) => USERS[decodeURIComponent(login)];
const since = (query) => Date.parse(new URLSearchParams(query).get('since'));
function changed(s, given) {
  const { labels, assignees, type, ...rest } = given;
  if (s.drops) return rest;
  return { ...rest, ...(type ? { type: { id: 1, name: type } } : {}), ...(labels ? { labels: labels.map((name) => ({ name })) } : {}), ...(assignees ? { assignees: assignees.map(byLogin) } : {}) };
}

/** `[method, path, (parts, body) => answer]`. The path is without the place. */
function routesOf(s, me, at) {
  const issueOf = (number) => s.issues.get(Number(number));
  return [
    ['GET', /^user$/, () => ok(me())],
    ['GET', /^user\/(\d+)$/, ([id]) => { const user = Object.values(USERS).find((one) => String(one.id) === id); return user ? ok(user) : no(404); }],
    ['GET', /^$/, () => ok(s.repository)],
    ['GET', /^assignees\?per_page=100$/, () => ok(s.people)],
    ['GET', /^assignees\/(.+)$/, ([login]) => (login === 'guest' ? no(404) : { code: 204, body: '' })],
    ['GET', /^labels\/(.+)$/, ([given]) => { const name = decodeURIComponent(given); return s.labelIs ? ok({ name: s.labelIs }) : s.labels.includes(name) ? ok({ name }) : no(404); }],
    ['GET', /^issues\/comments\/(\d+)$/, ([id]) => { const one = s.comments.find((comment) => String(comment.id) === id); return one ? ok(one) : no(404); }],
    ['GET', /^issues\/(\d+)\/comments\?(.*)$/, ([, query]) => ok(s.comments.filter((one) => Date.parse(one.created_at) >= since(query)))],
    ['GET', /^issues\?(.*)$/, ([query]) => ok(s.lags ? [] : [...s.issues.values()].filter((one) => one.user.login === new URLSearchParams(query).get('creator') && Date.parse(one.updated_at) >= since(query)))],
    ['GET', /^issues\/(\d+)$/, ([number]) => (issueOf(number) ? ok(issueOf(number)) : no(404))],
    ['PATCH', /^issues\/(\d+)$/, ([number], body) => ok(Object.assign(issueOf(number), changed(s, body), { updated_at: at() }))],
    ['POST', /^issues\/(\d+)\/comments$/, (_, body) => { s.comments.push({ id: 900 + s.comments.length, user: me(), body: body.body, created_at: at() }); return ok(s.comments.at(-1), 201); }],
    ['POST', /^issues$/, (_, body) => { const number = 72 + s.issues.size; s.issues.set(number, s.issue(number, { assignees: [], ...changed(s, body), user: me(), created_at: at(), updated_at: at() })); return ok(issueOf(number), 201); }],
    ['GET', /^git\/ref\/heads\/(.+)$/, ([name]) => (s.branches.has(name) ? ok({ ref: `refs/heads/${name}`, object: { sha: s.branches.get(name) } }) : no(404))],
    ['GET', /^git\/commits\/(.+)$/, ([id]) => (s.commits.includes(id) ? ok({ sha: id }) : no(404))],
    ['POST', /^git\/refs$/, (_, { ref, sha: id }) => { s.branches.set(ref.slice('refs/heads/'.length), id); return ok({ ref, object: { sha: id } }, 201); }],
  ];
}

/** How the next change goes, by name. The first word says whether it arrives. */
const FATES = {
  'lost-before': () => ({ code: 1, stdout: '', stderr: PLANTED, reason: null, program: 9 }),
  'lost-after': (apply) => { apply(); return { code: null, stdout: '', stderr: PLANTED, reason: 'timeout', program: 9 }; },
  'cut-after': (apply) => { apply(); return { code: 0, stdout: 'HTTP/2.0 201 Created\r\nDate: x\r\n\r\n{"id":', stderr: '', reason: null, program: 9 }; },
  'trouble-after': (apply) => { apply(); return { ...printed(502, { message: PLANTED }), program: 9 }; },
  'signed-out': () => ({ code: 4, stdout: '', stderr: PLANTED, reason: null, program: 9 }),
  'not-started': () => ({ code: null, stdout: '', stderr: '', reason: 'ENOENT', program: null }),
  refused: () => ({ ...printed(422, { message: PLANTED }), program: 9 }),
  forbidden: () => ({ ...printed(403, { message: PLANTED }), program: 9 }),
  limited: () => ({ ...printed(403, { message: PLANTED }, { 'Retry-After': '60' }), program: 9 }),
};

/** `clock` is `{ at }`, for this computer. `skew` is how far the platform's own is from it. */
export function createGithub({ clock = { at: Date.parse('2026-12-25T10:00:00Z') } } = {}) {
  const s = { ...tablesOf(), clock, skew: 0, me: USERS.octocat, fate: null, sent: [], asked: [], before: () => {}, graphErrors: null };
  const at = () => new Date(clock.at + s.skew).toISOString().replace(/\.\d{3}Z$/, 'Z');
  const routes = routesOf(s, () => s.me, at);
  const graph = answersOfProject(s, at);
  const root = `repos/${PLACE}`;

  function answer(method, path, body) {
    if (path === 'graphql') return graph[/^mutation (\w+)/.exec(body.query)?.[1] ?? 'read'](body.variables, body.query);
    const inside = path.startsWith(root) ? path.slice(root.length).replace(/^\//, '') : path;
    for (const [on, pattern, reply] of routes) { const found = on === method && pattern.exec(inside); if (found) return reply(found.slice(1), body); }
    return no(404);
  }
  async function startProgram(file, args, { input = '', started = () => {}, env }) {
    const [method, path] = [args[2], args.at(-1)];
    const body = input === '' ? null : JSON.parse(input);
    const isChange = method !== 'GET' && !(body?.query ?? 'mutation').startsWith('query');
    s.asked.push({ file, args, env, input, isChange });
    const reply = () => { const { code, body: said, headers } = answer(method, path, body); return { ...printed(code, said, { Date: new Date(clock.at + s.skew).toUTCString(), ...headers }), program: 9 }; };
    if (!isChange) { s.before(path, body); return structuredClone(reply()); }
    started(9);
    s.sent.push([method, path, body.variables ?? body]);
    const fate = s.fate;
    s.fate = null;
    if (s.graphErrors && path === 'graphql') return { ...printed(200, { data: null, errors: s.graphErrors }), program: 9 };
    return fate ? FATES[fate](reply) : reply();
  }
  return Object.assign(s, { startProgram, at, issue70: () => s.issues.get(70) });
}

/** What the adapters of this computer are given: a machine that has both programs and nothing else. */
export const givenOf = ({ folder = '/work/orders', bin = '/bin-of-the-person' } = {}) => ({
  env: {}, project: { folder: () => folder },
  workbench: { describe: async () => ({ env: {}, searchPath: bin, platform: 'linux', home: '/home/person', files: { isFile: async (file) => /\/(?:gh|git)$/.test(file), isWithin: async () => false } }) },
});
