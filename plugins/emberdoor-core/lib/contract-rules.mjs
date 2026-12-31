/**
 * Rules a contract carries beyond its schema, by contract id. The validator implements a subset
 * of JSON Schema with no conditionals (lib/emberdoor.mjs), so a rule that ties two fields together
 * lives in code and every entry point that validates a document applies it: `emberdoor validate`,
 * the `contract_validate` MCP tool and the validate-contract hook. A list artifact has rules of its
 * own (LIST_RULES), applied wherever a list is validated.
 */
import { isCalendarDate, validate } from './emberdoor.mjs';
import { receiptProblems } from './receipt.mjs';
import { shown, shownJson } from './write-rules.mjs';
import { signalListProblems, signalProblems } from './signals.mjs';

/** change-impact.v1: a waiver ends on a day that exists, and a department lists a file once. */
function impactProblems(manifest) {
  const problems = [];
  for (const d of Array.isArray(manifest?.departments) ? manifest.departments : []) {
    const seen = new Set();
    for (const a of Array.isArray(d?.artefacts) ? d.artefacts : []) {
      if (seen.has(a?.path)) problems.push(`${shown(d.department)} lists ${shown(a.path)} twice`);
      seen.add(a?.path);
      if (a?.waiver && !isCalendarDate(a.waiver.until)) problems.push(`the waiver of ${shown(a.path)} ends on ${shownJson(a.waiver.until)}, which is not a day (YYYY-MM-DD)`);
    }
  }
  return problems;
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** What names the exact version that was approved, by kind of subject. The fields of the other kind do not belong. */
const EXACT = Object.freeze({ analysis: ['document', 'task'], trial: ['commit'] });

const NUMBER = Object.freeze({ ok: (id) => /^[1-9][0-9]*$/.test(id), says: 'is a number, never a login or a name' });
/** What a platform documents about the id of an account. A platform that is not here is not judged. */
const ACCOUNT_IDS = Object.freeze({
  github: NUMBER,
  gitlab: NUMBER,
  jira: Object.freeze({ ok: (id) => id !== 'unknown', says: 'is not "unknown", which Jira answers for a damaged record' }),
});

function accountProblems(account, pointer) {
  if (!isObject(account) || typeof account.accountId !== 'string' || !Object.hasOwn(ACCOUNT_IDS, account.provider)) return [];
  const { ok, says } = ACCOUNT_IDS[account.provider];
  return ok(account.accountId) ? [] : [`${pointer}/accountId: the id of an account of ${account.provider} ${says}`];
}
const listProblems = (accounts, pointer) => (Array.isArray(accounts) ? accounts.flatMap((a, i) => accountProblems(a, `${pointer}/${i}`)) : []);

/** Date.parse moves 30 February to March, so the time has to come back as it was written. Another form is the schema's to refuse. */
function timeProblems(at, pointer = '#/at') {
  if (typeof at !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(at)) return [];
  const read = new Date(at);
  const exists = !Number.isNaN(read.getTime()) && read.toISOString() === at.replace('Z', '.000Z');
  return exists ? [] : [`${pointer}: is not a time that exists`];
}

const taskRulesProblems = (rules) => (isObject(rules)
  ? [...listProblems(rules.members, '#/members'), ...listProblems(rules.approvers?.analysis, '#/approvers/analysis')] : []);

/** What names the version, by kind of subject. A kind the contract does not have is the schema's to refuse. */
function subjectProblems(approval) {
  const subject = isObject(approval.subject) ? approval.subject : {};
  if (!Object.hasOwn(EXACT, subject.kind)) return [];
  const { kind } = subject;
  const missing = EXACT[kind].filter((f) => !Object.hasOwn(subject, f))
    .map((f) => `#/subject/${f}: an approval of kind "${kind}" names the exact version that was approved`);
  const foreign = Object.entries(EXACT).filter(([other]) => other !== kind).flatMap(([, fields]) => fields).filter((f) => Object.hasOwn(subject, f))
    .map((f) => `#/subject/${f}: does not belong to an approval of kind "${kind}"`);
  const points = kind !== 'trial' && Object.hasOwn(approval, 'points') ? ['#/points: only the answer of a trial has points'] : [];
  return [...missing, ...foreign, ...points];
}

const approvalProblems = (approval) => (isObject(approval)
  ? [...subjectProblems(approval), ...accountProblems(approval.by, '#/by'), ...timeProblems(approval.at)] : []);

/** The form of the key of a task, as in approval.v1: it is a folder and a branch. A test holds the two together. */
const TASK_KEY = new RegExp('^(?!.*\\.\\.)(?!.*\\.(?:[Ll][Oo][Cc][Kk])?$)(?![Hh][Ee][Aa][Dd]$)(?!(?:[Cc][Oo][Nn]|[Pp][Rr][Nn]|[Aa][Uu][Xx]|[Nn][Uu][Ll]|(?:[Cc][Oo][Mm]|[Ll][Pp][Tt])[0-9])(?:\\.|$))[A-Za-z0-9][A-Za-z0-9._-]{0,62}$');

/** Who stands in says for which code, and that they are not its specialist. Any other change says neither. */
function changeProblems(change, pointer) {
  if (!isObject(change)) return [];
  const who = [...accountProblems(change.by, `${pointer}/by`), ...timeProblems(change.at, `${pointer}/at`)];
  if (change.change !== 'stands-in') {
    return [...['kind', 'specialist'].filter((f) => Object.hasOwn(change, f)).map((f) => `${pointer}/${f}: only an agent that stands in has it`), ...who];
  }
  const { kind } = change;
  if (kind === undefined || kind === '') return [`${pointer}/kind: names the code that has no writer, or is null when the analysis does not say what it is`, ...who];
  const expected = kind === null ? 'not-known' : 'no';
  return [...(change.specialist === expected ? [] : [`${pointer}/specialist: must be "${expected}" when the kind is ${kind === null ? 'null' : 'named'}`]), ...who];
}

const choiceProblems = (choice) => (isObject(choice) ? [
  ...(typeof choice.task === 'string' && !TASK_KEY.test(choice.task) ? ['#/task: is not the key of a task'] : []),
  ...(Array.isArray(choice.changes) ? choice.changes.flatMap((change, i) => changeProblems(change, `#/changes/${i}`)) : []),
] : []);

/** What each kind of proof has to say, and what it may say. `file` is optional for a proof by hand. */
const PROOF_KINDS = Object.freeze({
  test: Object.freeze({ needs: ['file', 'name', 'command'], may: [] }),
  'by-hand': Object.freeze({ needs: ['name'], may: ['file'] }),
  none: Object.freeze({ needs: ['reason'], may: [] }),
});
const PROOF_WORDS = Object.freeze(['file', 'name', 'command', 'reason']);
const NOT_SEEN = /[\p{Cc}\p{Cf}]/u;
const NO_REASON = /^(?:none|no|nothing|n\/a|nessuna|nessuno|niente|todo|tbd|to do|da fare)?[^\p{L}\p{N}]*$/iu;
const isInside = (file) => !/[\\:]/.test(file) && file.split('/').every((part) => !['', '.', '..', '.git'].includes(part.toLowerCase()));

function wordProblems(proof, field, pointer) {
  const text = proof[field];
  if (typeof text !== 'string') return [];
  if (NOT_SEEN.test(text)) return [`${pointer}/${field}: has a character that nobody sees`];
  if (field === 'file' && !isInside(text)) return [`${pointer}/file: is not a path inside the project, written with /`];
  return field === 'reason' && NO_REASON.test(text) ? [`${pointer}/reason: says why there is no proof, and not only that there is none`] : [];
}

function proofProblems(proof, pointer) {
  if (!isObject(proof) || !Object.hasOwn(PROOF_KINDS, proof.kind)) return [];
  const { needs, may } = PROOF_KINDS[proof.kind];
  const has = (field) => Object.hasOwn(proof, field);
  return [
    ...needs.filter((f) => !has(f)).map((f) => `${pointer}/${f}: a proof of kind "${proof.kind}" has it`),
    ...PROOF_WORDS.filter((f) => has(f) && !needs.includes(f) && !may.includes(f)).map((f) => `${pointer}/${f}: does not belong to a proof of kind "${proof.kind}"`),
    ...[...needs, ...may].flatMap((f) => wordProblems(proof, f, pointer)),
  ];
}

/** Both proofs of the analysis are spoken of, and "none" does not stand beside a proof of the same. */
function conditionProblems(condition, pointer) {
  const proofs = isObject(condition) && Array.isArray(condition.proofs) ? condition.proofs : [];
  const of = (which) => proofs.filter((proof) => isObject(proof) && proof.of === which);
  return [
    ...proofs.flatMap((proof, i) => proofProblems(proof, `${pointer}/proofs/${i}`)),
    ...['code', 'product'].filter((which) => of(which).length === 0).map((which) => `${pointer}/proofs: says nothing about the proof of "${which}"`),
    ...proofs.flatMap((proof, i) => (isObject(proof) && proof.kind === 'none' && of(proof.of).length > 1 ? [`${pointer}/proofs/${i}: "none" stands beside another proof of "${proof.of}"`] : [])),
  ];
}

/** Whether the conditions are those of the analysis is not known here: skills/develop-task/scripts/proofs.mjs compares them. */
function proofsProblems(file) {
  if (!isObject(file)) return [];
  const conditions = Array.isArray(file.conditions) ? file.conditions : [];
  const isAgain = ({ id }, i) => conditions.findIndex((one) => isObject(one) && one.id === id) < i;
  return [
    ...(typeof file.task === 'string' && !TASK_KEY.test(file.task) ? ['#/task: is not the key of a task'] : []),
    ...conditions.flatMap((condition, i) => [
      ...(isObject(condition) && isAgain(condition, i) ? [`#/conditions/${i}/id: is there twice`] : []),
      ...conditionProblems(condition, `#/conditions/${i}`),
    ]),
  ];
}

const RULES = {
  'receipt.v1': receiptProblems, 'approval.v1': approvalProblems, 'task-rules.v1': taskRulesProblems, 'task-team.v1': choiceProblems, 'task-proofs.v1': proofsProblems,
  'signal.v1': signalProblems, 'change-impact.v1': impactProblems,
};
const LIST_RULES = { 'signal.v1': signalListProblems };

/** Problems the schema cannot express for `schemaId`; [] for a contract with no such rules. */
export function contractProblems(schemaId, data) {
  const rule = RULES[schemaId];
  return rule ? rule(data) : [];
}

/** Every problem of an artifact, or of a list of them with the index of each item in the pointer. */
export function artifactProblems(schemaId, loaded, payload) {
  const check = (doc) => [...validate(loaded.schema, doc, { schemaDir: loaded.dir }), ...contractProblems(schemaId, doc)];
  if (!Array.isArray(payload)) return check(payload);
  return [
    ...(LIST_RULES[schemaId]?.(payload) ?? []),
    ...payload.flatMap((item, i) => check(item).map((e) => e.replace(/^#/, `#/${i}`))),
  ];
}
