/**
 * What a tenant's delivery can do today, part by part (REQ-DELIV-002, -005, -006, -065, -067).
 * A pure function of the tenant file, the vendor data and, when there is one, the online reading.
 *
 *   buildCapabilities(tenant, { platforms, facts, online }) -> [capability]
 *
 * capability = {
 *   id, role,          `role` only for what belongs to an environment
 *   state,             configured, partial, absent, skipped, enforced, manual, available,
 *                      not-built, could-not-measure; for an automation also missing, not-checkable
 *   finding,           true when `check` must exit 1 because of it
 *   doneBy,            { kind: platform | emberdoor | person | nobody, name }
 *   missing,           keys of the tenant file, as dotted paths
 *   needs, reason      the plan or permission an automation needs, and why it could not be checked
 *   accounts,          [{ what, page }] the account the user has to create
 *   notes,             sentences
 *   plan }             { offeredBy, statement, source, readOn } or null
 *
 * Emberdoor does five things and no more (docs/adr/0009, REQ-DELIV-067). A sixth entry in EMBERDOOR_PARTS
 * needs a decision record first; test/architecture.test.mjs fails until there is one.
 */

/** The roles a delivery needs, in promotion order. */
export const REQUIRED_ROLES = Object.freeze(['development', 'acceptance', 'production']);

/** Everything Emberdoor itself does. */
export const EMBERDOOR_PARTS = Object.freeze([
  { id: 'record', state: 'available', note: 'One history of tasks and releases, on the branch emberdoor/delivery of your repository. No platform can be read into it yet: the readers come with later versions of this plugin.' },
  { id: 'promotion-rule', state: 'not-built', note: 'May these digests go to this environment? It comes with a later version of this plugin: today nothing refuses a build that was not tested.' },
  { id: 'plan-and-cost-check', state: 'available', note: 'This command.' },
  { id: 'machine-gates', state: 'available', note: 'The gates of emberdoor-core on the developer\'s machine.' },
  { id: 'throwaway-data', state: 'not-built', note: 'A database and files for each task. It comes with a later version of this plugin.' },
]);

const has = (o, dotted) => {
  const v = dotted.split('.').reduce((x, k) => (x && typeof x === 'object' ? x[k] : undefined), o);
  return v !== undefined && !(v && typeof v === 'object' && !Object.keys(v).length);
};
const cap = (id, state, doneBy, extra = {}) => ({
  id, state, finding: false, doneBy, missing: [], needs: null, reason: null, accounts: [], notes: [], plan: null, ...extra,
});
const platform = (name) => ({ kind: 'platform', name });
const EMBERDOOR = { kind: 'emberdoor', name: 'Emberdoor' };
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

/** The vendor's own automation for this tracker, or its notices for this pair of chat and forge. */
function automationData(t, kind, platforms) {
  const p = platforms[kind][t[kind].provider];
  if (kind === 'tracker') return p.automation ?? null;
  const sub = p.subscribe?.[t.forge?.provider];
  return sub && t.forge.repository ? { ...sub, what: `in the channel, ${sub.command.replace('{repository}', t.forge.repository)}` } : null;
}

const NO_WRITE = {
  tracker: 'Emberdoor moves no item: the platform\'s own automation does it, once a person has set it up.',
  chat: 'Emberdoor sends no message and holds no chat credential: the vendor\'s own app does it.',
};

/**
 * Whether the platform's automation is active: configured, missing or not-checkable. Only an adapter
 * that read it says configured or missing; without one the state is not-checkable, with the reason.
 */
function automation(t, kind, { platforms, online }) {
  const id = `automation:${kind}`;
  if (!t[kind]) return cap(id, 'missing', NOBODY, { missing: [`${kind}.provider`], notes: [NO_WRITE[kind]] });
  const known = automationData(t, kind, platforms);
  const vendor = platform(platforms[kind][t[kind].provider].name);
  const notes = [NO_WRITE[kind], ...(known ? [`To set up: ${known.what} (guide: ${known.guide})`] : [])];
  const read = online?.automations?.[kind];
  if (read?.status === 'configured') return cap(id, 'configured', vendor, { notes });
  if (read?.status === 'missing') return cap(id, 'missing', vendor, { finding: true, notes, needs: read.needs ?? known?.needs ?? null });
  const reason = read?.reason ?? known?.reason ?? 'this version has no guide for this pair of platforms: follow the vendor\'s';
  return cap(id, 'not-checkable', vendor, { notes, reason, needs: known?.needs ?? null });
}

const RECORD_FIELDS = 'tenant, subject, seq, previous, from, to, assignment, at, cause, actor, evidence';

/** What the user has to know before a record is written in the repository (REQ-DELIV-025). */
function recordNotes(forge, online) {
  const fields = `It holds ${RECORD_FIELDS}: keys, commits, digests, references and account ids, and no name, address or message.`;
  const open = online?.private === false ? 'This repository is public, so the record is public.' : 'If the repository is public, the record is public.';
  return [
    ...(online?.private === true ? [] : [open]), fields,
    `The job that writes it needs the permission to write to the repository${forge?.recordPermission ? ` (${forge.recordPermission})` : ''}, and nothing more. ` +
      'That permission is not limited to one branch: it covers every branch without protection, so protect the main one and keep that job apart from build and test.',
  ];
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
  const absentRoles = REQUIRED_ROLES.filter((role) => !t.environments.some((e) => e.role === role));
  return [
    connection(t, 'tracker', platforms),
    connection(t, 'chat', platforms),
    ...['tracker', 'chat'].map((kind) => automation(t, kind, { platforms, online })),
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
    ...EMBERDOOR_PARTS.map((p) => cap(p.id, p.state, EMBERDOOR, { notes: [p.note, ...(p.id === 'record' ? recordNotes(forge, online) : [])] })),
  ];
}
