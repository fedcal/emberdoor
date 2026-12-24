/**
 * The fields of the form on the delivery file of a project, as data. A new field is one line here and its texts, named by
 * `wordsOf`. The screen, the checks and what is written follow from it.
 *
 * The forms and the limits are those of the contracts tenant.v1 and environment.v1; a test compares them. A credential is
 * only ever the name of a variable: the value stays on the person's platform.
 *
 *   group   { id, fields }                                  a field's `id` is its place in the file
 *   list    { id, list: true, fields, least, most, ordered }   a field of an item is `<list>.<number>.<field>`
 *   field   { id, kind, required, choices }                 `known`: the choices are the platforms this version knows
 *
 * How to draw a kind: `choice` one of a few, `yes-no` yes, no or not said, and every other one a line of text.
 */
import { hidesSomething } from './plain.mjs';
import { isSecretAddress, looksLikeSecret, looksLikeToken, namesAUser, saysSecret, shownAddress } from './secrets.mjs';

const SLUG = /^[a-z0-9][a-z0-9-]{0,62}$/;
const INSIDE = /^(?![\\/])(?![A-Za-z]:)(?!.*(^|[\\/])\.\.([\\/]|$))[^\u0000-\u001f\u007f]{1,300}$/;
/** Stricter than the contract, for what is typed here: words joined by an underscore, which a password is not. */
const TYPED_VARIABLE = /^[A-Z]{1,32}[0-9]{0,4}(?:_(?:[A-Z]{1,32}[0-9]{0,4}|[0-9]{1,4}))+$/;

/** `form` is the pattern of the contract, `code` what is said when a value has another form, `most` its longest length. */
export const KINDS = Object.freeze({
  slug: { form: SLUG, code: 'slug' },
  /** What has no form of a name is taken for the value itself: a password typed in the wrong place. */
  variable: { form: /^[A-Z][A-Z0-9_]{1,63}$/, typed: TYPED_VARIABLE, code: 'variable', onlyInForm: true },
  site: { form: /^https:\/\/[A-Za-z0-9.-]+(:[0-9]{1,5})?\/?$/, code: 'site', most: 300, address: true },
  url: { form: /^https?:\/\/[A-Za-z0-9.-]+(:[0-9]{1,5})?(\/[A-Za-z0-9._~/-]*)?$/, code: 'address', most: 300, address: true },
  repository: { form: /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,99}(\/[A-Za-z0-9_.-]{1,100}){1,5}$/, code: 'repository' },
  branch: { form: /^[A-Za-z0-9_][A-Za-z0-9_./-]{0,199}$/, code: 'branch' },
  project: { form: /^[A-Za-z0-9][A-Za-z0-9_./-]{0,99}$/, code: 'project' },
  /** Free texts, where a person can write `password: …`: what says that a credential follows is taken for one. */
  text: { most: 60, isSecret: saysSecret },
  channel: { most: 100, isSecret: saysSecret },
  environment: { most: 255, isSecret: saysSecret },
  path: { form: INSIDE, code: 'path' },
  artifact: { form: /^[a-z0-9][a-z0-9.-]*(:[0-9]{1,5})?(\/[a-z0-9][a-z0-9._-]*)+$/, code: 'artifact', most: 300 },
  /** The id that a platform gives to an account is long and mixed, as a token is: only the known shapes are refused. */
  account: { form: /^[A-Za-z0-9][A-Za-z0-9:._-]{0,127}$/, code: 'account', isSecret: looksLikeToken },
  amount: { typed: /^\d{1,5}(?:\.\d{1,2})?$/, code: 'amount', from: 0.01, to: 10_000 },
  choice: {}, 'yes-no': {},
});

const field = (id, kind, more = {}) => Object.freeze({ id, kind, required: false, ...more });
const FORGES = ['github', 'gitlab', 'azure-devops'];
const platform = (group, choices) => field(`${group}.provider`, 'choice', { choices, known: true });
const ACCOUNT = [field('provider', 'choice', { required: true, choices: [...FORGES, 'jira', 'slack', 'teams'], known: true }), field('accountId', 'account', { required: true })];

export const FORM = Object.freeze([
  { id: 'project', fields: [field('tenant', 'slug', { required: true })] },
  { id: 'forge', fields: [platform('forge', FORGES), field('forge.repository', 'repository'), field('forge.defaultBranch', 'branch'), field('forge.credentials.token', 'variable')] },
  { id: 'tracker', fields: [platform('tracker', ['jira', ...FORGES]), field('tracker.site', 'site'), field('tracker.project', 'project'), field('tracker.credentials.user', 'variable'), field('tracker.credentials.token', 'variable')] },
  { id: 'chat', fields: [platform('chat', ['slack', 'teams']), field('chat.channel', 'channel'), field('chat.connectedBy', 'slug')] },
  { id: 'components', list: true, least: 1, most: 50, fields: [field('id', 'slug', { required: true }), field('path', 'path', { required: true }), field('stack', 'slug', { required: true }), field('artifact', 'artifact')] },
  {
    id: 'environments', list: true, least: 1, most: 20, ordered: true,
    fields: [
      field('id', 'slug', { required: true }), field('label', 'text'), field('role', 'choice', { required: true, choices: ['development', 'acceptance', 'production', 'other'] }),
      field('url', 'url'), field('approval', 'choice', { choices: ['platform', 'manual'] }), field('forgeEnvironment', 'environment'),
    ],
  },
  { id: 'approvers.acceptance', list: true, least: 0, most: 20, fields: ACCOUNT },
  { id: 'approvers.production', list: true, least: 0, most: 20, fields: ACCOUNT },
  { id: 'limits', fields: [field('limits.modelUsdPerRun', 'amount'), field('limits.confirmPaidCi', 'yes-no')] },
].map(Object.freeze));

/** What the cycle needs of each platform besides its name. Without it the file is good, and that part is not complete. */
export const NEEDS = Object.freeze({
  tracker: { jira: ['site', 'project', 'credentials.user', 'credentials.token'], github: ['project', 'credentials.token'], gitlab: ['project', 'credentials.token'], 'azure-devops': ['site', 'project', 'credentials.token'] },
  chat: { slack: ['channel', 'connectedBy'], teams: ['channel', 'connectedBy'] },
  forge: { github: ['repository', 'defaultBranch'], gitlab: ['repository', 'defaultBranch'], 'azure-devops': ['repository', 'defaultBranch'] },
});

/**
 * The texts of a field, as keys. In a list the label has a place for `{number}`. `hint` is null for a choice; `choice`
 * gives the text of one of them, and `form.none` is that of an empty one.
 */
export function wordsOf(group, { id, kind, known }) {
  const name = group.list ? `${group.id.split('.')[0]}.${id}` : id;
  const isChoice = kind === 'choice' || kind === 'yes-no';
  return { label: `form.${name}`, hint: isChoice ? null : `form.hint.${kind}`, choice: (one) => `form.${known ? 'platform' : kind === 'yes-no' ? kind : id}.${one}` };
}

export const listOf =(id) => FORM.find((group) => group.id === id && group.list);
/** An item that is not in the file yet. `from` is the place in the file of one that is. */
export const emptyItem = (id) => ({ ...Object.fromEntries(listOf(id).fields.map((one) => [one.id, ''])), from: null });

const MOST = 500;

function addressCode(text) {
  if (!URL.canParse(text)) return null;
  const url = new URL(text);
  return isSecretAddress(url) || looksLikeSecret(url.search) ? 'secret' : null;
}

export const isSecretIn = (kind, text) => (KINDS[kind].isSecret ?? looksLikeSecret)(text) || addressCode(text) === 'secret';

/** Whether what the file has in a field stays in the file: a secret, or a value that may be one. The window is not sent it. */
export function isCoveredIn(kind, text) {
  const { onlyInForm, form, address } = KINDS[kind];
  return isSecretIn(kind, text) || namesAUser(text) || Boolean(address && shownAddress(text).covered) || Boolean(onlyInForm && text.trim() !== '' && !form.test(text));
}

/** What is wrong with a text in a field, or null. `typed` is false for what was in the file already. */
export function problemOf({ kind, required, choices }, text, typed = true) {
  if (typeof text !== 'string') return 'type';
  const value = text.trim();
  if (value === '') return required ? 'required' : null;
  if (isSecretIn(kind, value)) return 'secret';
  const { form, code, most = MOST, typed: stricter, from, to } = KINDS[kind];
  if (hidesSomething(value)) return 'characters';
  if (value.length > most) return 'long';
  if (kind === 'choice' || kind === 'yes-no') return (choices ?? ['yes', 'no']).includes(value) ? null : 'choice';
  if (form && !form.test(value)) return code;
  if (from !== undefined && !(Number(value) >= from && Number(value) <= to)) return code;
  return typed && stricter && !stricter.test(value) ? code : null;
}

/** Between the text of a field and the value in the file. */
export const toFile = (kind, text) => ({ amount: Number(text), 'yes-no': text === 'yes' })[kind] ?? text;
export const isOfKind = (kind, value) => typeof value === ({ amount: 'number', 'yes-no': 'boolean' }[kind] ?? 'string');
export const fromFile = (value) => (typeof value === 'boolean' ? (value ? 'yes' : 'no') : String(value));
