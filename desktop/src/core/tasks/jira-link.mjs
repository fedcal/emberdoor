/**
 * What the pages that connect Jira need to know: which names to propose, what to copy into a terminal, and what an answer of Jira
 * means for the person. Pure. The key itself is in none of it.
 */
import { MARKETPLACES, PRODUCT } from '../identity.mjs';
import { looksLikeKey, problemsOfSignIn } from './jira-task.mjs';

export const KEY_PLACES = Object.freeze(['store', 'env']);

/** Names that nobody has to think of, made of the name of the site, unless that looks like a key itself. */
export function proposedNames(site) {
  const [name] = site.split('.');
  const own = looksLikeKey(name) || name.length > 50 ? 'atlassian' : name;
  return { store: `jira-${own}`, env: `JIRA_${own.toUpperCase().replaceAll('-', '_')}_KEY` };
}

/** `{ place, name }` of a name as it is kept, `store:<name>` or `env:<NAME>`. */
export function splitKey(key) {
  const at = key.indexOf(':');
  return { place: key.slice(0, at), name: key.slice(at + 1) };
}

/** The form as it opens: what was kept before for this site, else the names that are proposed. */
export function formFor({ site, email, key }) {
  const names = proposedNames(site);
  if (!key) return { email: '', place: 'store', names };
  const { place, name } = splitKey(key);
  return { email, place, names: { ...names, [place]: name } };
}
export const signInOf = ({ email, place, names }) => ({ email: email.trim(), key: `${place}:${names[place].trim()}` });
export const problemsOfForm = (form) => problemsOfSignIn(signInOf(form));

/**
 * The form after something was typed or pasted: `{ form, isKey }`. What looks like the key itself never gets into it, so it is in no
 * state of the window, and no command can carry it.
 */
export function typedInto(form, field, value) {
  const isKey = looksLikeKey(value);
  const kept = isKey ? '' : value;
  if (field === 'place') return { form: KEY_PLACES.includes(value) ? { ...form, place: value } : form, isKey: false };
  return { form: field === 'email' ? { ...form, email: kept } : { ...form, names: { ...form.names, [form.place]: kept } }, isKey };
}

/* ---------------------------------------------------------------- what is typed in a terminal */

/** Only signs that no shell reads. Another email is right too, but it is never put in a command. */
export const isPlainEmail = (email) => /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+$/.test(email);

/** The program of the system that keeps keys, with the words of its command line. */
export const TOOLS = Object.freeze({
  linux: Object.freeze({
    words: Object.freeze({ tool: 'secret-tool', action: 'store', label: '--label', service: 'service', account: 'account' }),
    store: (name, email) => `secret-tool store --label=${name} service ${name} account ${email}`,
    clear: (name, email) => `secret-tool clear service ${name} account ${email}`,
  }),
  darwin: Object.freeze({
    words: Object.freeze({ tool: 'security', action: 'add-generic-password … -w', label: '-l', service: '-s', account: '-a' }),
    store: (name, email) => `security add-generic-password -s ${name} -a ${email} -w`,
    clear: (name, email) => `security delete-generic-password -s ${name} -a ${email}`,
  }),
});
export const toolOf = (platform) => (Object.hasOwn(TOOLS, platform) ? TOOLS[platform] : TOOLS.linux);

/** The command that puts the key in the store (`store`) or takes it out (`clear`); null when there is none that is safe to copy. */
export function commandFor(what, { platform, email, key }) {
  if (!['store', 'clear'].includes(what) || problemsOfSignIn({ email, key }).length > 0 || !isPlainEmail(email)) return null;
  const { place, name } = splitKey(key);
  return place === 'store' ? toolOf(platform)[what](name, email) : null;
}

const PLUGIN = `${PRODUCT.plugin.replace(/-core$/, '-pmo')}@${MARKETPLACES[0]}`;
/** What the person can type in Claude Code instead of using the page of the plugins. */
export const PLUGIN_COMMANDS = Object.freeze([`/plugin install ${PLUGIN}`, `/plugin enable ${PLUGIN}`]);
export const PLUGIN_NAME = PLUGIN.split('@')[0];

/* ---------------------------------------------------------------- what Jira said */

const WHY = Object.freeze({ 'key-not-found': 'missing', 'key-refused': 'refused', 'plugin-missing': 'program', 'no-network': 'silent' });
/**
 * Which of the drawn states a failed check is: `unfinished` for those that have only a sentence of their own. `blind`, the account
 * does not see the project, needs somebody who answered: a site that does not exist gives the same reason.
 */
export const whyOf = ({ reason, detail, name }) => WHY[detail] ?? WHY[reason] ?? (reason === 'not-found-or-no-right' && name ? 'blind' : 'unfinished');

/** The rights that the page names, in its order. Reading is known already: without it Jira does not answer about the project. */
export const RIGHTS = Object.freeze(['state', 'assignee', 'comment', 'create']);
/** `{ kind, rights }`: `kind` says which sentence is above them. */
export function rightsOf(can) {
  const rights = RIGHTS.map((name) => ({ name, may: { true: 'yes', false: 'no' }[String(can[name])] ?? 'not-known' }));
  const all = (may) => rights.every((one) => one.may === may);
  return { kind: all('no') ? 'read-only' : rights.some(({ may }) => may === 'not-known') ? 'not-known' : 'said', rights: [{ name: 'read', may: 'yes' }, ...rights] };
}

/**
 * How the card of the connections looks, from what `jira.read` answered: `connected`, `trouble`, `unchecked`, `normal` (not connected
 * yet) or `absent` (the project does not name Jira). `why` is the state of a check that failed.
 */
export function cardOf({ state, email, last }) {
  if (state === 'none') return { card: 'absent' };
  if (state !== 'found' || !email) return { card: 'normal' };
  if (last?.state === 'answered') return { card: 'connected' };
  if (last?.state !== 'not-read') return { card: 'unchecked' };
  const why = whyOf(last);
  if (why === 'blind') return { card: 'connected' };
  return { card: ['missing', 'refused'].includes(why) ? 'trouble' : 'unchecked', why };
}
/** Whether somebody answered for this account, so that there is a page about it: also when it does not see the project. */
export const isLinked = (said) => cardOf(said).card === 'connected';
