/**
 * What a tenant's delivery can do today, part by part (REQ-DELIV-002, -005, -006, -065, -067).
 * A pure function of the tenant file, the vendor data and, when there is one, the online reading.
 *
 *   buildCapabilities(tenant, { platforms, facts, online }) -> [capability]
 *
 * capability = {
 *   id, role,          `role` only for what belongs to an environment
 *   state,             configured, partial, absent, skipped, enforced, manual, available,
 *                      not-built, could-not-measure
 *   finding,           true when `check` must exit 1 because of it
 *   doneBy,            { kind: platform | foundry | person | nobody, name }
 *   missing,           keys of the tenant file, as dotted paths
 *   accounts,          [{ what, page }] the account the user has to create
 *   notes,             sentences
 *   plan }             { offeredBy, statement, source, readOn } or null
 *
 * Foundry does five things and no more (docs/adr/0009, REQ-DELIV-067). A sixth entry in FOUNDRY_PARTS
 * needs a decision record first; test/architecture.test.mjs fails until there is one.
 */

/** The roles a delivery needs, in promotion order. */
export const REQUIRED_ROLES = Object.freeze(['development', 'acceptance', 'production']);

/** Everything Foundry itself does. */
export const FOUNDRY_PARTS = Object.freeze([
  { id: 'record', state: 'not-built', note: 'One history of tasks and releases, on a branch of your repository. It comes with a later version of this plugin.' },
  { id: 'promotion-rule', state: 'not-built', note: 'May these digests go to this environment? It comes with a later version of this plugin: today nothing refuses a build that was not tested.' },
  { id: 'plan-and-cost-check', state: 'available', note: 'This command.' },
  { id: 'machine-gates', state: 'available', note: 'The gates of foundry-core on the developer\'s machine.' },
  { id: 'throwaway-data', state: 'not-built', note: 'A database and files for each task. It comes with a later version of this plugin.' },
]);

const has = (o, dotted) => {
  const v = dotted.split('.').reduce((x, k) => (x && typeof x === 'object' ? x[k] : undefined), o);
  return v !== undefined && !(v && typeof v === 'object' && !Object.keys(v).length);
};
const cap = (id, state, doneBy, extra = {}) => ({
  id, state, finding: false, doneBy, missing: [], accounts: [], notes: [], plan: null, ...extra,
});
const platform = (name) => ({ kind: 'platform', name });
const FOUNDRY = { kind: 'foundry', name: 'Foundry' };
const PERSON = { kind: 'person', name: 'a person, by hand' };
const NOBODY = { kind: 'nobody', name: 'nobody' };

const accountsOf = (group) => Object.values(group).map((p) => ({ what: p.account, page: p.accountPage }));
const planOf = (facts, provider, capability) => {
  const f = facts.find((x) => x.provider === provider && x.capability === capability && x.offeredBy);
  return f ? { offeredBy: f.offeredBy, statement: f.statement, source: f.source, readOn: f.readOn } : null;
};

/** A connection to a vendor: tracker, chat or forge. */
function connection(t, group, platforms, { required = false } = {}) {
  const at = t[group];
  if (!at) {
    return cap(group, 'absent', NOBODY, {
      finding: required, missing: [`${group}.provider`], accounts: accountsOf(platforms[group]),
      notes: [required ? 'Without it nothing here can be checked, recorded or released.' : 'Optional: the rest works without it.'],
    });
  }
  const p = platforms[group][at.provider];
  const missing = p.needs.filter((k) => !has(at, k)).map((k) => `${group}.${k}`);
  return cap(group, missing.length ? 'partial' : 'configured', platform(p.name), { finding: missing.length > 0, missing });
}

function chatNotes(t, platforms) {
  if (!t.chat) return [];
  const notes = ['Foundry sends no message and holds no chat credential: the vendor\'s own app does it.'];
  const sub = platforms.chat[t.chat.provider].subscribe?.[t.forge?.provider];
  if (sub && t.forge?.repository) notes.push(`In the channel, subscribe with: ${sub.command.replace('{repository}', t.forge.repository)} (guide: ${sub.guide})`);
  else notes.push('No subscription command is known for this pair of chat and forge: follow the vendor\'s guide.');
  return notes;
}

function component(c, i) {
  const missing = [];
  if (!c.artifact) missing.push(`components.${i}.artifact`);
  if (!c.results?.some((r) => r.kind === 'unit')) missing.push(`components.${i}.results (kind unit)`);
  return cap(`component:${c.id}`, missing.length ? 'partial' : 'configured', platform('your pipeline'), { finding: missing.length > 0, missing });
}

function endToEnd(t) {
  if (!t.endToEnd) {
    return cap('end-to-end', 'absent', NOBODY, { finding: true, missing: ['endToEnd'], notes: ['Name the command, or say that the project has none: {"skip": true, "reason": "..."}.'] });
  }
  if (t.endToEnd.skip) return cap('end-to-end', 'skipped', NOBODY, { notes: [`Skipped by the tenant file: ${t.endToEnd.reason}`] });
  return cap('end-to-end', 'configured', platform('your pipeline'));
}

/** The keys an environment needs for its role; a list means that one of them is enough. */
export function environmentNeeds(role) {
  const all = ['forgeEnvironment', 'commands.deploy', 'commands.observe'];
  if (role === 'acceptance') return [...all, ['functional', 'commands.verify']];
  if (role === 'production') return [...all, ['functional', 'commands.verify'], 'approval', 'rollback'];
  return all;
}
const missingOf = (env, role) => environmentNeeds(role)
  .filter((k) => ![].concat(k).some((one) => has(env, one)))
  .map((k) => [].concat(k).join(' or '));

function environmentParts(env, i, name) {
  const missing = missingOf(env, env.role).map((k) => `environments.${i}.${k}`);
  const out = [cap(`environment:${env.id}`, missing.length ? 'partial' : 'configured', platform(name), { role: env.role, finding: missing.length > 0, missing })];
  if (env.role === 'development' && !env.functional && !env.commands?.verify) {
    out[0].notes.push('No functional tests and no verify command: nothing will test what is deployed here.');
  }
  if (env.rollback) {
    const r = env.rollback;
    const need = r.strategy === 'manual' ? ['runbook'] : ['rehearsalMaxAgeDays'];
    const gone = need.filter((k) => !has(r, k)).map((k) => `environments.${i}.rollback.${k}`);
    out.push(cap(`rollback:${env.id}`, gone.length ? 'partial' : 'configured', r.strategy === 'manual' ? PERSON : platform('your pipeline'), {
      role: env.role, finding: gone.length > 0, missing: gone,
      notes: r.strategy === 'manual' ? ['A release that only a person can take back is forward-only.'] : ['Nothing has checked yet that a rollback was rehearsed.'],
    }));
  }
  return out;
}

const ANYONE = 'Not enforced: anyone who can run the workflow can deploy.';

/** The approval of one environment, as stated, then as the platform's own rule says. */
function approval(t, env, { facts, online, forgeName }) {
  const id = `approval:${env.id}`;
  const stated = env.approval ?? 'manual';
  const plan = planOf(facts, t.forge?.provider, 'approval');
  const manual = (extra = {}) => cap(id, 'manual', PERSON, { role: env.role, plan, notes: [ANYONE], ...extra });
  if (!online) {
    if (stated === 'manual') return manual();
    return cap(id, 'configured', platform(forgeName), {
      role: env.role, plan, notes: ['The file says that the platform holds the job. Only `check --online` reads whether it does.'],
    });
  }
  const read = online.environments[env.id];
  if (!read || read.status === 'could-not-measure' || read.status === 'unsupported') {
    return cap(id, 'could-not-measure', platform(forgeName), {
      role: env.role, plan, notes: [`Not read: ${read?.reason ?? 'the environment names no forgeEnvironment'}. It is not shown as enforced.`],
    });
  }
  const offered = online.private === true ? plan : null;
  if (read.status === 'not-found') {
    return manual({
      finding: stated === 'platform', plan: offered,
      notes: [`${forgeName} has no environment called "${env.forgeEnvironment}", or this token may not see it.`, ANYONE],
    });
  }
  if (!read.approval.enforced) {
    return manual({
      finding: stated === 'platform', plan: offered,
      notes: [
        ANYONE,
        ...(stated === 'platform' ? ['The tenant file says "platform", and the platform has no required reviewer there.'] : []),
        ...(online.private === false ? ['This repository is public, so a required reviewer can be added in the settings of the environment.'] : []),
      ],
    });
  }
  return cap(id, 'enforced', platform(forgeName), { role: env.role, notes: enforcedNotes(t, env, read.approval) });
}

/** What an enforced approval still lets through, and where the file and the platform disagree. */
function enforcedNotes(t, env, rule) {
  const notes = [];
  if (env.approval === 'manual') notes.push('The tenant file says "manual"; the platform does hold the job.');
  if (rule.selfReviewPrevented === false) notes.push('The person who starts a deployment may approve it too.');
  if (rule.adminsBypass === true) notes.push('Administrators can bypass this rule.');
  if (rule.adminsBypass === null) notes.push('The platform did not say whether administrators can bypass this rule.');
  const expected = (t.approvers?.[env.role] ?? []).filter((p) => p.provider === t.forge.provider).map((p) => p.accountId);
  const actual = rule.reviewers.filter((r) => r.kind === 'account').map((r) => r.id);
  if (rule.reviewers.some((r) => r.kind === 'team')) notes.push('A team is a reviewer; its members were not read.');
  const only = (a, b) => a.filter((x) => !b.includes(x));
  if (only(expected, actual).length) notes.push(`In the tenant file but not a reviewer on the platform: ${only(expected, actual).join(', ')}.`);
  if (only(actual, expected).length) notes.push(`A reviewer on the platform but not in the tenant file: ${only(actual, expected).join(', ')}.`);
  return notes;
}

export function buildCapabilities(t, { platforms, facts, online = null }) {
  const forge = t.forge ? platforms.forge[t.forge.provider] : null;
  const forgeName = forge?.name ?? 'your forge';
  const chat = connection(t, 'chat', platforms);
  const absentRoles = REQUIRED_ROLES.filter((role) => !t.environments.some((e) => e.role === role));
  return [
    connection(t, 'tracker', platforms),
    { ...chat, notes: [...chat.notes, ...chatNotes(t, platforms)] },
    connection(t, 'forge', platforms, { required: true }),
    forge
      ? cap('ci', 'configured', platform(forge.ci), { notes: ['It runs your builds, tests and deployments, on your account.'] })
      : cap('ci', 'absent', NOBODY, { missing: ['forge.provider'] }),
    ...t.components.map(component),
    endToEnd(t),
    ...t.environments.flatMap((e, i) => environmentParts(e, i, forgeName)),
    ...absentRoles.map((role) => cap(`environment:${role}`, 'absent', NOBODY, {
      role, finding: true, missing: [`environments (role ${role})`, ...missingOf({}, role)],
      notes: ['Nothing deploys to an environment that is not configured. The work before it goes on.'],
    })),
    ...t.environments.filter((e) => e.role === 'acceptance' || e.role === 'production')
      .map((e) => approval(t, e, { facts, online, forgeName })),
    ...FOUNDRY_PARTS.map((p) => cap(p.id, p.state, FOUNDRY, { notes: [p.note] })),
  ];
}
