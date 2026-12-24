/**
 * The project configuration a person edits: tenant, tools, environments, approvers.
 *
 * `validateConfig` is the only way in. It builds a new object from the fields it knows, so unknown
 * keys are dropped. Every field has a form of its own that a credential does not fit; what looks like
 * one anyway is refused as well. It returns errors as `{ field, code }`: the codes are worded in the window's
 * language, and a value is never repeated in an error (it may be a credential pasted by mistake).
 */
import { nameIn } from './credential-stores.mjs';
import { KINDS, PLATFORMS } from './platforms.mjs';
import { isSecretAddress, looksLikeSecret } from './secrets.mjs';

const MAX_TEXT = 80;
const MAX_URL = 2000;
const MAX_ITEMS = 50;
const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const PLAIN_NAME = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} .,'’&()_-]{0,79}$/u;
const EMAIL_OR_ACCOUNT = /^(?:[\w.+-]{1,64}@[A-Za-z0-9.-]{1,100}\.[A-Za-z]{2,24}|@?[A-Za-z0-9](?:[-_.]?[A-Za-z0-9]){0,38})$/;
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

const isRecord = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const record = (v) => (isRecord(v) ? v : {});
const noCredential = () => ({ store: '', name: '' });

export const emptyEnvironment = (name = '', needsApproval = false) => ({ name, url: '', needsApproval, credential: noCredential() });
export const emptyApprover = () => ({ name: '', contact: '' });

/** What a new project starts from. The environments are a first proposal: a person names, adds, orders and removes them. */
export function emptyConfig(platforms = PLATFORMS) {
  const fields = (platform) => Object.fromEntries(platform.fields.map(({ id }) => [id, '']));
  return {
    tenant: { name: '', id: '' },
    tools: Object.fromEntries(platforms.map((platform) => [platform.id, { ...fields(platform), credential: noCredential() }])),
    environments: [emptyEnvironment('development'), emptyEnvironment('acceptance'), emptyEnvironment('production', true)],
    approvers: [],
  };
}

/** Where the project's code is, or an empty text. */
export const repositoryAddress = (config) => config?.tools?.repository?.url ?? '';

/** One reader per validation, so every field reports into the same list. What is wrong is read as empty. */
function reader() {
  const errors = [];
  const fail = (field, code) => { errors.push({ field, code }); return ''; };

  const text = (raw, field, { required = false, pattern, code, max = MAX_TEXT } = {}) => {
    if (raw !== undefined && typeof raw !== 'string') return fail(field, 'type');
    const value = (raw ?? '').trim();
    if (!value) return required ? fail(field, 'required') : '';
    // Before anything that reads all of it: a very long text would hold the app.
    if (value.length > MAX_URL) return fail(field, 'long');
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
    if (isSecretAddress(parsed)) return fail(field, 'secret');
    if (parsed.search || parsed.hash || /[?#]/.test(value)) return fail(field, 'address-only');
    const local = localHttp && parsed.protocol === 'http:' && LOCAL_HOSTS.has(parsed.hostname);
    return parsed.protocol === 'https:' || local ? value : fail(field, 'https');
  };

  /** A field of a platform, by its kind. */
  const ofKind = (raw, field, kind) => {
    if (kind === 'address') return url(raw, field);
    const { pattern, code, noAddress } = KINDS[kind];
    if (noAddress && typeof raw === 'string' && /:\/\/|^\w+(?:\.\w+)+\//.test(raw)) return fail(field, 'channel-address');
    return text(raw, field, { pattern, code });
  };

  /** Both parts or neither: a place without a name says nothing, and a name without a place is not checked. */
  const credential = (raw, field) => {
    const { store = '', name = '' } = record(raw);
    const place = nameIn(store);
    if (!place && (store !== '' || name !== '')) fail(`${field}.store`, 'store');
    if (!place) { text(name, `${field}.name`, { pattern: /^$/, code: 'entry' }); return noCredential(); }
    return { store, name: text(name, `${field}.name`, { required: true, pattern: place.form, code: place.code }) };
  };

  /** Each item of a list, or none when it is not a list or has too many. */
  const list = (raw, field, one) => {
    if (raw === undefined) return [];
    if (!Array.isArray(raw)) { fail(field, 'type'); return []; }
    if (raw.length > MAX_ITEMS) { fail(field, 'long'); return []; }
    return raw.map((item, i) => one(record(item), `${field}.${i}`));
  };

  /** Says when a value was already there. Empty ones do not count. */
  const once = () => {
    const seen = new Set();
    return (key, field) => {
      if (key && seen.has(key)) fail(field, 'duplicate');
      seen.add(key);
    };
  };
  return { errors, fail, text, url, ofKind, credential, list, once };
}

function readTools(raw, read, platforms) {
  return Object.fromEntries(platforms.map(({ id, fields }) => {
    const tool = record(record(raw)[id]);
    const values = fields.map((field) => [field.id, read.ofKind(tool[field.id], `tools.${id}.${field.id}`, field.kind)]);
    return [id, { ...Object.fromEntries(values), credential: read.credential(tool.credential, `tools.${id}.credential`) }];
  }));
}

/** In the order in which a version goes through them. */
function readEnvironments(raw, read) {
  const [name, address] = [read.once(), read.once()];
  return read.list(raw, 'environments', (item, field) => {
    const needsApproval = item.needsApproval === true;
    const environment = {
      name: read.text(item.name, `${field}.name`, { required: true, pattern: PLAIN_NAME, code: 'name' }),
      url: read.url(item.url, `${field}.url`, { localHttp: !needsApproval }),
      needsApproval,
      credential: read.credential(item.credential, `${field}.credential`),
    };
    name(environment.name.toLowerCase(), `${field}.name`);
    address(environment.url && new URL(environment.url).href, `${field}.url`);
    return environment;
  });
}

function readApprovers(raw, read) {
  const contact = read.once();
  return read.list(raw, 'approvers', (item, field) => {
    const person = {
      name: read.text(item.name, `${field}.name`, { required: true, pattern: PLAIN_NAME, code: 'name' }),
      contact: read.text(item.contact, `${field}.contact`, { required: true, max: 200, pattern: EMAIL_OR_ACCOUNT, code: 'contact' }),
    };
    contact(person.contact.toLowerCase(), `${field}.contact`);
    return person;
  });
}

function readConfig(input, platforms) {
  const read = reader();
  if (!isRecord(input)) read.fail('', 'type');
  const raw = record(input);
  const tenant = record(raw.tenant);
  const value = {
    tenant: {
      name: read.text(tenant.name, 'tenant.name', { required: true, pattern: PLAIN_NAME, code: 'name' }),
      id: read.text(tenant.id, 'tenant.id', { required: true, pattern: SLUG, code: 'slug' }),
    },
    tools: readTools(raw.tools, read, platforms),
    environments: readEnvironments(raw.environments, read),
    approvers: readApprovers(raw.approvers, read),
  };
  const waits = value.environments.some(({ url, needsApproval }) => url && needsApproval);
  if (waits && value.approvers.length === 0 && !read.errors.some(({ field }) => field === 'approvers')) read.fail('approvers', 'approver-needed');
  return { value, errors: read.errors };
}

/** `{ value, errors }`: `value` is a clean copy, or null when anything is wrong. */
export function validateConfig(input, platforms = PLATFORMS) {
  const { value, errors } = readConfig(input, platforms);
  return { value: errors.length ? null : value, errors };
}

/** What can be kept of a configuration that is not valid: each wrong field is empty, the rest is as it was. */
export const withoutWrong = (input) => readConfig(input, PLATFORMS).value;

/**
 * The environments that a project names (core/delivery-file.mjs), in the form of this configuration. One that is there
 * already, by name, keeps what was written about it. What does not fit a field is left empty.
 */
export function environmentsOf(delivery, existing = []) {
  const known = new Map(existing.map((environment) => [environment.name.toLowerCase(), environment]));
  const named = delivery.environments.map(({ name, role, approval, url }) => ({ ...emptyEnvironment(name, approval !== null || role === 'production'), url }));
  const { environments } = withoutWrong({ ...emptyConfig(), environments: named });
  return environments.map((environment) => known.get(environment.name.toLowerCase()) ?? environment);
}

/** What a new configuration starts from when the project has a delivery file. */
export const configFrom = (delivery) => withoutWrong({ ...emptyConfig(), tenant: { name: '', id: delivery.tenant }, environments: environmentsOf(delivery) });

/** Whether the project names other environments than the configuration, or in another order. */
export function namesOthers(delivery, config) {
  const names = (list) => list.map(({ name }) => name.toLowerCase()).join('\n');
  return delivery?.state === 'found' && delivery.environments.length > 0 && names(delivery.environments) !== names(config.environments);
}

/** A credential was one text, `keychain:jira-token` or `op://Team/Jira/token`. */
function credentialFromText(raw) {
  if (typeof raw !== 'string') return raw;
  const [, store, name] = /^([a-z-]+):(?:\/\/)?(.*)$/.exec(raw) ?? [];
  return store ? { store, name } : noCredential();
}

/** From the first format, with three fixed environments, to the one above. It does not check: the caller does. */
export function migrateConfig(old) {
  const renewed = (part) => ({ ...record(part), credential: credentialFromText(record(part).credential) });
  const environments = ['development', 'acceptance', 'production'].map((name) => ({ ...renewed(record(old.environments)[name]), name, needsApproval: name === 'production' }));
  return { tenant: old.tenant, tools: Object.fromEntries(Object.entries(record(old.tools)).map(([id, tool]) => [id, renewed(tool)])), environments, approvers: old.approvers };
}
