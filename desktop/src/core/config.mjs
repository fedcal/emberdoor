/**
 * The project configuration a person edits: tenant, tools, environments, approvers.
 *
 * `validateConfig` is the only way in. It builds a new object from the fields it knows, so unknown
 * keys are dropped. Every field has a form of its own that a credential does not fit; what looks like
 * one anyway is refused as well. It returns errors as `{ field, code }`: the codes are worded in the window's
 * language, and a value is never repeated in an error (it may be a credential pasted by mistake).
 */

export const ENVIRONMENTS = Object.freeze(['development', 'acceptance', 'production']);

const MAX_TEXT = 80;
const MAX_URL = 2000;
const MAX_APPROVERS = 50;
const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const JIRA_PROJECT = /^[A-Z][A-Z0-9_]{1,19}$/;
/** A name or an id of a channel. No address: the address a message is posted to is itself a secret. */
const SLACK_CHANNEL = /^(?:#?[\p{Ll}\p{N}][\p{Ll}\p{M}\p{N}_-]{0,79}|[CG][A-Z0-9]{8,11})$/u;
const PLAIN_NAME = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} .,'’&()_-]{0,79}$/u;
const EMAIL_OR_ACCOUNT = /^(?:[\w.+-]{1,64}@[A-Za-z0-9.-]{1,100}\.[A-Za-z]{2,24}|@?[A-Za-z0-9](?:[-_.]?[A-Za-z0-9]){0,38})$/;
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * Where a credential is kept, chosen from a list, and the strict form of its name there. A word is
 * letters with at most four digits after them, and a name has two words or more: a generated token or
 * a single password does not fit. What still fits is a secret made of plain words with separators.
 */
const WORD = '(?:[A-Za-z]{1,32}[0-9]{0,4}|[0-9]{1,4})';
const ENTRY = new RegExp(`^${WORD}(?:[-_./]${WORD})+$`);
const VARIABLE = /^[A-Z]{1,32}[0-9]{0,4}(?:_(?:[A-Z]{1,32}[0-9]{0,4}|[0-9]{1,4}))+$/;
const ONE_PASSWORD_ITEM = new RegExp(`^${WORD}(?:[ ._-]${WORD})*(?:/${WORD}(?:[ ._-]${WORD})*){2,3}$`);
const NAME_IN = Object.freeze({ keychain: ENTRY, env: VARIABLE, op: ONE_PASSWORD_ITEM, vault: ENTRY, 'aws-sm': ENTRY, 'azure-kv': ENTRY, 'gcp-sm': ENTRY });
export const STORES = Object.freeze(Object.keys(NAME_IN));

/** Addresses that let whoever knows them post a message or read a file. */
const SECRET_HOSTS = /(?:^|\.)(?:hooks\.slack\.com|webhook\.office\.com|logic\.azure\.com|hooks\.zapier\.com)$/i;
const SECRET_PATH = /\/webhooks?\//i;

const SECRET_SHAPES = [
  /\bgh[pousr]_[A-Za-z0-9]{20,}/, /\bgithub_pat_[A-Za-z0-9_]{20,}/, /\bgl(?:pat|dt|ptt|rt|soat)-[\w-]{16,}/, /\bx(?:ox[a-z]|app)-[\w-]{10,}/,
  /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/, /\bsk-[\w-]{20,}/, /\b[rs]k_(?:live|test)_\w{10,}/, /\bAIza[\w-]{30,}/, /\bnpm_\w{20,}/, /\bhv[sbr]\.[\w-]{20,}/,
  /\bATATT[\w=-]{20,}/, /-----BEGIN [A-Z ]*PRIVATE KEY/, /\beyJ[\w-]{6,}\.eyJ[\w-]{6,}\.[\w-]{6,}/, /\b(?:Bearer|Basic) +\S{8,}/i,
  /\b(?:access_token|token|sig|signature|password|secret|api_?key)=\S/i, /\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/i,
];
const LONG_RUN = /[A-Za-z0-9+/=]{16,}/g;
const MIXED = 3;

/** Long, with no separator, and going back and forth between letters and digits: generated, not written. */
const looksGenerated = (text) => (text.match(LONG_RUN) ?? []).some((run) => run.split('/').some((part) => part.length >= 16 && (part.match(/[A-Za-z](?=\d)|\d(?=[A-Za-z])/g) ?? []).length >= MIXED));

/** A second barrier, after the form of each field: a help, not a guarantee. */
export const looksLikeSecret = (text) => SECRET_SHAPES.some((shape) => shape.test(String(text))) || looksGenerated(String(text));

const isRecord = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const record = (v) => (isRecord(v) ? v : {});

export function emptyConfig() {
  const credential = () => ({ store: '', name: '' });
  const environment = () => ({ url: '', credential: credential() });
  return {
    schema: 1,
    tenant: { name: '', id: '' },
    tools: {
      jira: { site: '', project: '', credential: credential() },
      slack: { channel: '', credential: credential() },
      teams: { channel: '', credential: credential() },
      repository: { url: '', credential: credential() },
    },
    environments: { development: environment(), acceptance: environment(), production: environment() },
    approvers: [],
  };
}

/** One reader per validation, so every field reports into the same list. */
function reader() {
  const errors = [];
  const fail = (field, code) => { errors.push({ field, code }); return ''; };

  const text = (raw, field, { required = false, pattern, code, max = MAX_TEXT } = {}) => {
    if (raw !== undefined && typeof raw !== 'string') return fail(field, 'type');
    const value = (raw ?? '').trim();
    if (!value) return required ? fail(field, 'required') : '';
    if (looksLikeSecret(value)) return fail(field, 'secret');
    if (value.length > max) return fail(field, 'long');
    if (/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(value)) return fail(field, 'characters');
    if (pattern && !pattern.test(value)) return fail(field, code);
    return value;
  };

  const url = (raw, field, { localHttp = false } = {}) => {
    const value = text(raw, field, { max: MAX_URL });
    if (!value) return '';
    if (!URL.canParse(value)) return fail(field, 'url');
    const parsed = new URL(value);
    if (parsed.username || parsed.password || SECRET_HOSTS.test(parsed.hostname) || SECRET_PATH.test(parsed.pathname)) return fail(field, 'secret');
    if (parsed.search || parsed.hash || /[?#]/.test(value)) return fail(field, 'address-only');
    const local = localHttp && parsed.protocol === 'http:' && LOCAL_HOSTS.has(parsed.hostname);
    return parsed.protocol === 'https:' || local ? value : fail(field, 'https');
  };

  const channel = (raw, field, pattern) => {
    const address = typeof raw === 'string' && /:\/\/|^\w+(?:\.\w+)+\//.test(raw);
    return address ? fail(field, 'channel-address') : text(raw, field, { pattern, code: 'channel' });
  };

  /** Both parts or neither: a place without a name says nothing, and a name without a place is not checked. */
  const credential = (raw, field) => {
    const { store = '', name = '' } = record(raw);
    if (store !== '' && !STORES.includes(store)) fail(`${field}.store`, 'store');
    const known = STORES.includes(store);
    if (!known && name !== '') fail(`${field}.store`, 'store');
    return { store: known ? store : '', name: text(name, `${field}.name`, known ? { required: true, pattern: NAME_IN[store], code: store === 'env' ? 'variable' : store === 'op' ? 'item' : 'entry' } : { pattern: /^$/, code: 'entry' }) };
  };
  return { errors, fail, text, url, channel, credential };
}

function readTools(raw, read) {
  const tools = record(raw);
  const [jira, slack, teams, repository] = ['jira', 'slack', 'teams', 'repository'].map((k) => record(tools[k]));
  return {
    jira: {
      site: read.url(jira.site, 'tools.jira.site'),
      project: read.text(jira.project, 'tools.jira.project', { pattern: JIRA_PROJECT, code: 'jira-project' }),
      credential: read.credential(jira.credential, 'tools.jira.credential'),
    },
    slack: { channel: read.channel(slack.channel, 'tools.slack.channel', SLACK_CHANNEL), credential: read.credential(slack.credential, 'tools.slack.credential') },
    teams: { channel: read.channel(teams.channel, 'tools.teams.channel', PLAIN_NAME), credential: read.credential(teams.credential, 'tools.teams.credential') },
    repository: { url: read.url(repository.url, 'tools.repository.url'), credential: read.credential(repository.credential, 'tools.repository.credential') },
  };
}

function readEnvironments(raw, read) {
  const seen = new Set();
  return Object.fromEntries(ENVIRONMENTS.map((name) => {
    const env = record(record(raw)[name]);
    const field = `environments.${name}`;
    const url = read.url(env.url, `${field}.url`, { localHttp: name === 'development' });
    if (url) {
      const { href } = new URL(url);
      if (seen.has(href)) read.fail(`${field}.url`, 'duplicate');
      seen.add(href);
    }
    return [name, { url, credential: read.credential(env.credential, `${field}.credential`) }];
  }));
}

function readApprovers(raw, read) {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) { read.fail('approvers', 'type'); return []; }
  if (raw.length > MAX_APPROVERS) { read.fail('approvers', 'long'); return []; }
  const seen = new Set();
  return raw.map((entry, i) => {
    const person = {
      name: read.text(record(entry).name, `approvers.${i}.name`, { required: true, pattern: PLAIN_NAME, code: 'name' }),
      contact: read.text(record(entry).contact, `approvers.${i}.contact`, { required: true, max: 200, pattern: EMAIL_OR_ACCOUNT, code: 'contact' }),
    };
    const key = person.contact.toLowerCase();
    if (key && seen.has(key)) read.fail(`approvers.${i}.contact`, 'duplicate');
    seen.add(key);
    return person;
  });
}

/** `{ value, errors }`: `value` is a clean copy, or null when anything is wrong. */
export function validateConfig(input) {
  const read = reader();
  if (!isRecord(input)) return { value: null, errors: [{ field: '', code: 'type' }] };
  const tenant = record(input.tenant);
  const value = {
    schema: 1,
    tenant: {
      name: read.text(tenant.name, 'tenant.name', { required: true, pattern: PLAIN_NAME, code: 'name' }),
      id: read.text(tenant.id, 'tenant.id', { required: true, pattern: SLUG, code: 'slug' }),
    },
    tools: readTools(input.tools, read),
    environments: readEnvironments(input.environments, read),
    approvers: readApprovers(input.approvers, read),
  };
  if (value.environments.production.url && Array.isArray(input.approvers ?? []) && value.approvers.length === 0) {
    read.fail('approvers', 'approver-needed');
  }
  return { value: read.errors.length ? null : value, errors: read.errors };
}
