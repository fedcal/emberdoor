/**
 * The project configuration a person edits: tenant, tools, environments, approvers.
 *
 * `validateConfig` is the only way in. It builds a new object from the fields it knows, so unknown
 * keys are dropped, and it returns errors as `{ field, code }`: the codes are worded in the window's
 * language, and a value is never repeated in an error (it may be a credential pasted by mistake).
 */

export const ENVIRONMENTS = Object.freeze(['development', 'acceptance', 'production']);

const MAX_TEXT = 200;
const MAX_URL = 2000;
const MAX_APPROVERS = 50;
const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const JIRA_PROJECT = /^[A-Z][A-Z0-9_]{1,19}$/;
/** Where a credential is kept: the system's own store, an environment variable, a secret manager. */
const CREDENTIAL_REFERENCE = /^(?:(?:keychain|env|vault|aws-sm|azure-kv|gcp-sm):[\w./@:-]{1,180}|op:\/\/[\w ./@-]{1,180})$/;
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

const SECRET_SHAPES = [
  /\bgh[pousr]_[A-Za-z0-9]{20,}/, /\bgithub_pat_[A-Za-z0-9_]{20,}/, /\bglpat-[\w-]{16,}/, /\bxox[a-z]-[\w-]{10,}/,
  /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/, /\bsk-[\w-]{20,}/, /\bATATT[\w=-]{20,}/, /-----BEGIN [A-Z ]*PRIVATE KEY/,
  /\beyJ[\w-]{6,}\.eyJ[\w-]{6,}\.[\w-]{6,}/,
];

/** True for text shaped like a well-known token or private key. A help, not a guarantee. */
export const looksLikeSecret = (text) => SECRET_SHAPES.some((shape) => shape.test(String(text)));

const isRecord = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const record = (v) => (isRecord(v) ? v : {});

export function emptyConfig() {
  const environment = () => ({ url: '', credential: '' });
  return {
    schema: 1,
    tenant: { name: '', id: '' },
    tools: {
      jira: { site: '', project: '', credential: '' },
      slack: { channel: '', credential: '' },
      teams: { channel: '', credential: '' },
      repository: { url: '', credential: '' },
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
    if (parsed.username || parsed.password) return fail(field, 'secret');
    const local = localHttp && parsed.protocol === 'http:' && LOCAL_HOSTS.has(parsed.hostname);
    return parsed.protocol === 'https:' || local ? value : fail(field, 'https');
  };

  const credential = (raw, field) => text(raw, field, { pattern: CREDENTIAL_REFERENCE, code: 'reference' });
  return { errors, fail, text, url, credential };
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
    slack: { channel: read.text(slack.channel, 'tools.slack.channel'), credential: read.credential(slack.credential, 'tools.slack.credential') },
    teams: { channel: read.text(teams.channel, 'tools.teams.channel'), credential: read.credential(teams.credential, 'tools.teams.credential') },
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
      name: read.text(record(entry).name, `approvers.${i}.name`, { required: true }),
      contact: read.text(record(entry).contact, `approvers.${i}.contact`, { required: true }),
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
      name: read.text(tenant.name, 'tenant.name', { required: true }),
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
