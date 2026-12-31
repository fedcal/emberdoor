/**
 * What a project's delivery can do today, part by part (REQ-DELIV-002, -005, -006, -065, -067).
 * A pure function of the delivery file, the vendor data and what was read beside them.
 *
 *   buildCapabilities(tenant, { platforms, facts, known, files, remotes, online }) -> [capability]
 *     files     { isFile(path), isFolder(path) }: whether what the file names is in the project
 *     remotes   ['owner/name']: the repositories this folder comes from
 *     online    lib/online.mjs, or null
 *     pipelines lib/pipeline-files.mjs, or null
 *     releasesFrom 'tag', 'branch', or anything else when the project does not say: `delivery.releasesFrom` in config.json
 *
 * capability = {
 *   id, role, label,   `role` and `label` only for what belongs to an environment
 *   state,             configured, partial, absent, skipped, enforced, manual, available,
 *                      not-built, could-not-measure; for an automation also missing, not-checkable
 *   finding,           true when `check` must exit 1 because of it
 *   doneBy,            { kind: platform | emberdoor | person | nobody, id, name }
 *   missing,           keys of the delivery file, as dotted paths
 *   notFound,          files named in the delivery file that are not in the project
 *   needs, reason      messages: the permission an automation needs, and why something was not read
 *   accounts,          [{ provider, what, page }] the account the user has to create
 *   notes,             messages (lib/messages.mjs)
 *   plan }             { id, offeredBy, statement, source, readOn } or null
 *
 * Emberdoor does five things and no more (docs/adr/0009, REQ-DELIV-067). A sixth entry in EMBERDOOR_PARTS
 * needs a decision record first; test/architecture.test.mjs fails until there is one.
 */
import { approval, needsApproval, releaseRef } from './approvals.mjs';
import { EMBERDOOR, NOBODY, PERSON, cap, has, platform } from './capability.mjs';
import { say } from './messages.mjs';
import { programOf } from './named-files.mjs';
import { sameRepository } from './remotes.mjs';

/** The roles a delivery needs, in promotion order, unless the project says that it does without one. */
export const REQUIRED_ROLES = Object.freeze(['development', 'acceptance', 'production']);

/** Everything Emberdoor itself does. */
export const EMBERDOOR_PARTS = Object.freeze([
  { id: 'record', state: 'available' },
  { id: 'promotion-rule', state: 'available' },
  { id: 'plan-and-cost-check', state: 'available' },
  { id: 'machine-gates', state: 'available' },
  { id: 'throwaway-data', state: 'available' },
]);

/** What a step of the record holds, beside the name of its format. */
const RECORD_FIELDS = Object.freeze('tenant subject seq previous from to assignment at cause actor evidence'.split(' '));

const accountsOf = (group) => Object.entries(group).map(([provider, p]) => ({ provider, what: p.account, page: p.accountPage }));

/** `part` as it is, or partial and to fix when a file it names is not there. */
function withFiles(part, paths, exists) {
  const notFound = [...new Set(paths.filter((p) => p && !exists(p)))];
  if (!notFound.length) return part;
  return { ...part, state: 'partial', finding: true, notFound, notes: [...part.notes, say('file-not-found', { files: notFound })] };
}
const withPrograms = (part, commands, files) => withFiles(part, commands.filter(Boolean).map(programOf), files.isFile);

/** A connection to a vendor. `at` is its place in the file, such as `tracker` or `chat.0`. */
function connection(id, at, value, group, { notes = [], finding = false } = {}) {
  const p = group[value.provider];
  const missing = p.needs.filter((k) => !has(value, k)).map((k) => `${at}.${k}`);
  return cap(id, missing.length ? 'partial' : 'configured', platform(value.provider, p.name), { finding: finding || missing.length > 0, missing, notes });
}
const notConnected = (id, group, { required = false } = {}) => cap(id, 'absent', NOBODY, {
  finding: required, missing: [`${id}.provider`], accounts: accountsOf(group), notes: [say(required ? 'code-platform-required' : 'optional')],
});

/** Whether the file and this folder speak of the same repository. A clone of a fork has two remotes. */
function repositoryNotes(t, remotes) {
  if (!t.forge.repository) return { notes: [], finding: false };
  if (!remotes.length) return { notes: [say('repository-not-compared')], finding: false };
  if (sameRepository(t.forge.repository, remotes)) return { notes: [], finding: false };
  return { notes: [say('repository-differs', { file: t.forge.repository, remotes })], finding: true };
}

function codePlatform(t, { platforms, remotes }) {
  if (!t.forge) return notConnected('forge', platforms.forge, { required: true });
  return connection('forge', 'forge', t.forge, platforms.forge, repositoryNotes(t, remotes));
}

/** Each chat with the name it has in the report: its vendor, and a number when the vendor comes back. */
function chatsOf(t) {
  const vendors = (t.chat ?? []).map((c) => c.provider);
  return (t.chat ?? []).map((chat, i) => {
    const n = vendors.slice(0, i + 1).filter((v) => v === chat.provider).length;
    return { chat, at: `chat.${i}`, id: n === 1 ? chat.provider : `${chat.provider}:${n}` };
  });
}

/** The vendor's own automation for this tracker, or its notices for this pair of chat and code platform. */
function automationData(t, kind, vendor) {
  if (kind === 'tracker') return vendor.automation ?? null;
  const sub = vendor.subscribe?.[t.forge?.provider];
  return sub && t.forge.repository ? { ...sub, what: `in the channel, ${sub.command.replace('{repository}', t.forge.repository)}` } : null;
}

/**
 * Whether the platform's automation is active: missing or not-checkable. Nothing here says that it is
 * configured, because no adapter reads it yet.
 */
function automation(t, kind, id, value, platforms) {
  const noWrite = say(kind === 'tracker' ? 'items-moved-by-platform' : 'notices-sent-by-platform');
  if (!value) return cap(id, 'missing', NOBODY, { missing: [`${kind}.provider`], notes: [noWrite] });
  const vendor = platforms[kind][value.provider];
  const known = automationData(t, kind, vendor);
  return cap(id, 'not-checkable', platform(value.provider, vendor.name), {
    notes: [noWrite, ...(known ? [say('automation-setup', { what: known.what, guide: known.guide })] : [])],
    reason: known ? say('automation-not-read', { what: known.reason }) : say('automation-no-guide'),
    needs: known ? say('automation-needs', { what: known.needs }) : null,
  });
}

/** The automations of the vendors that a person switches on: the tracker's, and one for each channel. */
export function automations(t, platforms) {
  const chats = chatsOf(t);
  return [
    automation(t, 'tracker', 'automation:tracker', t.tracker, platforms),
    ...(chats.length ? chats.map((c) => automation(t, 'chat', `automation:chat:${c.id}`, c.chat, platforms)) : [automation(t, 'chat', 'automation:chat', null, platforms)]),
  ];
}

/** What the user has to know before a record is written in the repository (REQ-DELIV-025). */
function recordNotes(t, platforms, online) {
  const permission = t.forge ? platforms.forge[t.forge.provider].recordPermission ?? null : null;
  return [
    ...(online?.private === true ? [] : [say(online?.private === false ? 'record-is-public' : 'record-if-public')]),
    say('record-fields', { fields: RECORD_FIELDS }), say('record-permission', { permission }),
  ];
}

export const pipelineOf = (t, platforms) => t.ci?.provider ?? (t.forge ? platforms.forge[t.forge.provider].ci : null);

function pipeline(t, platforms) {
  const id = pipelineOf(t, platforms);
  if (!id) return cap('ci', 'absent', NOBODY, { missing: ['forge.provider'] });
  return cap('ci', 'configured', platform(id, platforms.ci[id].name), { notes: [say('runs-on-your-account')] });
}
/** What the pipeline files say about queues and production. Nothing is claimed of a file that could not be read. */
function pipelineParts(pipelines, name) {
  if (!pipelines) return [];
  const { read, problems, byHand, notRead } = pipelines;
  if (!read.length && !notRead.length) return [cap('pipeline-files', 'absent', name, { notes: [say('no-pipeline-deploys')] })];
  const notes = [...problems.map((p) => say(p.code, { file: p.file, job: p.job, what: p.what })), ...byHand.map((b) => say('production-started-by-hand', b)), say('pipeline-files-read', { files: read })];
  const unread = notRead.length ? say('pipeline-not-read', { files: notRead.map((n) => `${n.file} (${n.detail})`) }) : null;
  return [cap('pipeline-files', problems.length ? 'partial' : unread ? 'could-not-measure' : 'configured', name, { finding: problems.length > 0, reason: unread, notes })];
}
/** Whoever takes the job that writes the record can write to every branch without protection (REQ-DELIV-013). */
function mainBranch(t, online, name) {
  if (!online || !t.forge) return [];
  const branch = t.forge.defaultBranch ?? 'main';
  if (online.main.status !== 'ok') return [cap('main-branch', 'could-not-measure', name, { reason: online.main.reason ?? say('branch-not-found', { branch }) })];
  const isProtected = online.main.protected;
  return [cap('main-branch', isProtected ? 'configured' : 'absent', name, { finding: !isProtected, notes: [say(isProtected ? 'main-protected' : 'main-not-protected', { branch })] })];
}
const YOUR_PIPELINE = platform('pipeline', 'your pipeline');

function component(c, i, { known, files }) {
  const missing = ['artifact', 'results'].filter((k) => !has(c, k)).map((k) => `components.${i}.${k}`);
  const notes = known.stacks.includes(c.stack) ? [] : [say('stack-not-known', { stack: c.stack, known: known.stacks })];
  const part = cap(`component:${c.id}`, missing.length ? 'partial' : 'configured', YOUR_PIPELINE, { finding: missing.length > 0, missing, notes });
  const folder = withFiles(part, [c.path], files.isFolder);
  return folder.notFound.length ? folder : withPrograms(part, [c.verify], files);
}

function endToEnd(t, files) {
  if (!t.endToEnd) return cap('end-to-end', 'absent', NOBODY, { finding: true, missing: ['endToEnd'], notes: [say('end-to-end-say-so')] });
  if (t.endToEnd.skip) return cap('end-to-end', 'skipped', NOBODY, { notes: [say('skipped-by-file', { reason: t.endToEnd.reason })] });
  return withPrograms(cap('end-to-end', 'configured', YOUR_PIPELINE), [t.endToEnd.command], files);
}

/** The keys an environment needs for its role; a list means that one of them is enough. */
function environmentNeeds(role) {
  const all = ['forgeEnvironment', 'commands.deploy', 'commands.observe'];
  if (role === 'acceptance') return [...all, ['functional', 'commands.verify']];
  if (role === 'production') return [...all, ['functional', 'commands.verify'], 'approval', 'rollback'];
  return all;
}
const missingOf = (env, role) => environmentNeeds(role)
  .filter((k) => ![].concat(k).some((one) => has(env, one)))
  .map((k) => [].concat(k).join(' or '));

function rollback(env, i, files) {
  const r = env.rollback;
  const back = r.strategy === 'previous-digest';
  const missing = [back ? 'rehearsalMaxAgeDays' : 'runbook'].filter((k) => !has(r, k)).map((k) => `environments.${i}.rollback.${k}`);
  const part = cap(`rollback:${env.id}`, missing.length ? 'partial' : 'configured', back ? YOUR_PIPELINE : PERSON, {
    role: env.role, label: env.label ?? null, finding: missing.length > 0, missing, notes: [say(back ? 'rehearsal-not-checked' : 'forward-only')],
  });
  return withFiles(part, [r.runbook], files.isFile);
}

function environmentParts(env, i, { name, files }) {
  const missing = missingOf(env, env.role).map((k) => `environments.${i}.${k}`);
  const untested = env.role === 'development' && !env.functional && !env.commands?.verify;
  const part = cap(`environment:${env.id}`, missing.length ? 'partial' : 'configured', name, {
    role: env.role, label: env.label ?? null, finding: missing.length > 0, missing, notes: untested ? [say('nothing-tests-here')] : [],
  });
  const { deploy, observe, verify } = env.commands ?? {};
  return [withPrograms(part, [deploy, observe, verify, env.functional?.command], files), ...(env.rollback ? [rollback(env, i, files)] : [])];
}

/** A role with no environment: left out on purpose, or missing. */
function roleWithout(t, role) {
  const why = t.notUsed?.find((n) => n.role === role);
  if (why) return cap(`environment:${role}`, 'skipped', NOBODY, { role, notes: [say('skipped-by-file', { reason: why.reason })] });
  return cap(`environment:${role}`, 'absent', NOBODY, {
    role, finding: true, missing: [`environments (role ${role})`, ...missingOf({}, role)], notes: [say('nothing-deploys-here')],
  });
}

/** What people said of releases rests on a rule of the platform that no adapter of `check` reads yet. */
const wordsOf = (t, name) => (t.confirmations?.length
  ? [cap('confirmations', 'could-not-measure', name, { reason: say('review-not-read'), notes: [say('confirmations-need-review')] })] : []);

export function buildCapabilities(t, { platforms, facts, known, files, remotes = [], online = null, pipelines = null, releasesFrom = null }) {
  const name = t.forge ? platform(t.forge.provider, platforms.forge[t.forge.provider].name) : platform('code-platform', 'your code platform');
  const chats = chatsOf(t);
  const empty = REQUIRED_ROLES.filter((role) => !t.environments.some((e) => e.role === role));
  return [
    t.tracker ? connection('tracker', 'tracker', t.tracker, platforms.tracker) : notConnected('tracker', platforms.tracker),
    ...(chats.length ? chats.map((c) => connection(`chat:${c.id}`, c.at, c.chat, platforms.chat)) : [notConnected('chat', platforms.chat)]),
    ...automations(t, platforms),
    codePlatform(t, { platforms, remotes }),
    ...mainBranch(t, online, name),
    pipeline(t, platforms),
    ...pipelineParts(pipelines, YOUR_PIPELINE),
    ...t.components.map((c, i) => component(c, i, { known, files })),
    endToEnd(t, files),
    ...t.environments.flatMap((e, i) => environmentParts(e, i, { name, files })),
    ...empty.map((role) => roleWithout(t, role)),
    ...t.environments.filter(needsApproval).map((e) => approval(t, e, { facts, online, name })),
    ...t.environments.flatMap((e) => releaseRef(e, { online, name, releasesFrom })),
    ...wordsOf(t, name),
    ...EMBERDOOR_PARTS.map((p) => cap(p.id, p.state, EMBERDOOR, { notes: [say(`part-${p.id}`), ...(p.id === 'record' ? recordNotes(t, platforms, online) : [])] })),
  ];
}
