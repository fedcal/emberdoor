/**
 * Whose data is a check about to read (ROADMAP M106, REQ-CMP-006)? A person can have two mailboxes or two
 * trackers connected, and a report written from the wrong company's data looks like any other.
 *
 * The organisation profile names the account of a source in the field `account-<source>`: one or more of its
 * site, its user name or id, and its e-mail address, separated by spaces. Every part the profile names must
 * be what the source says of itself.
 *
 *   matchAccount({ root, source, account: { site, ids, email }, on })
 *     -> { code, outcome, account, checkedOn, reason }
 *   code 0 `named` (the same) or `not-named` (the profile says nothing: read, and say that nobody compared),
 *   1 `other`, 2 `not-known`. With 1 or 2 the caller reads nothing.
 */
import { profileValues } from './org-profile.mjs';

const SOURCE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const WHAT = { site: 'site', email: 'e-mail address', id: 'user name or id', either: 'site or user name' };
const today = () => new Date().toISOString().slice(0, 10);

const isText = (value) => typeof value === 'string' || typeof value === 'number';
const plain = (value) => (isText(value) ? String(value).trim().toLowerCase() : '');
/** A site as people write it: with or without the scheme and a last slash. */
const bare = (value) => plain(value).replace(/^https?:\/\//, '').replace(/\/+$/, '');
/** `john.doe` can be a user name and `acme.example` a site, and they are written alike: only the source can tell. */
const kindOf = (part) => (part.includes('@') ? 'email' : part.includes('/') ? 'site' : part.includes('.') ? 'either' : 'id');
const listed = (value) => (Array.isArray(value) ? value : []).filter((v) => plain(v) !== '');

/** What the source says of itself, as lists that can be compared. */
const saidBy = (account) => ({
  site: [bare(account?.site)].filter(Boolean),
  email: [plain(account?.email)].filter(Boolean),
  id: listed(account?.ids).map(plain),
});

/** A part of the name beside what the source says: `same`, `other`, or `silent` when the source does not say that. */
function compared({ kind, text }, said) {
  const value = plain(text);
  const kinds = kind === 'either' ? ['site', 'id'] : [kind];
  const same = kinds.find((k) => said[k].includes(value));
  if (same) return { kind: same, verdict: 'same' };
  // `acme.atlassian.net`, with two dots, is a site for anyone who reads the answer.
  const meant = kind === 'either' && value.split('.').length > 2 ? ['site'] : kinds;
  return { kind: meant.length > 1 ? kind : meant[0], verdict: meant.every((k) => said[k].length > 0) ? 'other' : 'silent', said: meant.flatMap((k) => said[k]) };
}

/** One line for a person: the site and the first id, or the e-mail address when that is all there is. */
function shownAs(account) {
  const known = [bare(account?.site), ...listed(account?.ids).slice(0, 1).map((v) => String(v).trim())].filter(Boolean);
  return known.join(' ') || plain(account?.email) || null;
}

/** The parts of the name in the profile, or why there is none to compare. */
function nameIn(root, source, on) {
  const found = profileValues(root, `account-${source}`, on);
  if (found.length === 0) return { parts: null };
  if (found.length > 1) return { problem: `two facts of the profile name the account of ${source} (${found.map((f) => f.id).join(', ')}): one has to supersede the other` };
  const [{ id, expired, value }] = found;
  if (expired) return { problem: `the account of ${source} in the profile has expired (${id}): confirm it with a new fact` };
  if (!value) return { problem: `${id} names the account of ${source} but has no "Value:" line` };
  return { parts: value.split(/[\s,]+/).filter(Boolean).map((text) => ({ kind: kindOf(text), text: kindOf(text) === 'id' ? text : bare(text) })) };
}

export function matchAccount({ root, source, account, on = today() }) {
  const shown = shownAs(account);
  const answer = (code, outcome, reason) => ({ code, outcome, account: shown, checkedOn: on, reason });
  if (!SOURCE.test(source ?? '')) return answer(2, 'not-known', 'the source has no usable name: write it as "jira" or "google-mail"');
  if (shown === null) return answer(2, 'not-known', `${source} does not say which account it is, so nothing was read`);

  const { parts, problem } = nameIn(root, source, on);
  if (problem) return answer(2, 'not-known', problem);
  if (!parts) return answer(0, 'not-named', `the profile names no account for ${source}, so ${shown} was not compared; a fact tagged "profile" and "field:account-${source}" names it`);

  const said = saidBy(account);
  const name = parts.map((p) => p.text).join(' ');
  const found = parts.map((p) => compared(p, said));
  const different = found.filter((p) => p.verdict === 'other');
  if (different.length) {
    const seen = [...new Set(different.flatMap((p) => p.said))].filter((v) => !shown.toLowerCase().includes(v));
    return answer(1, 'other', `${source} is connected to ${[shown, ...seen].join(' ')}, and the profile names ${name}: nothing was read`);
  }
  const silent = found.find((p) => p.verdict === 'silent');
  if (silent) return answer(2, 'not-known', `the profile names ${name}, and ${source} does not say its ${WHAT[silent.kind]}: nothing was read`);
  if (said.site.length && !found.some((p) => p.kind === 'site')) return answer(0, 'named', `the profile names ${name}; the site ${said.site[0]} was not compared, because the profile names none`);
  return answer(0, 'named', `${shown} is the account the profile names`);
}

const USAGE = 'usage: emberdoor account check <source> [--site <address>] [--id <user name or id>]... [--email <address>] [--json]';
const FLAGS = { '--site': 'site', '--id': 'ids', '--email': 'email' };
const WORD = { 0: 'ok', 1: 'another account', 2: 'could-not-measure' };

function readOptions(args) {
  const account = { site: null, ids: [], email: null };
  let json = false;
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--json') { json = true; continue; }
    if (!Object.hasOwn(FLAGS, args[i])) return { wrong: `unknown option ${args[i]}` };
    const value = args[i + 1];
    if (value === undefined || value.startsWith('--')) return { wrong: `${args[i]} has no value` };
    const field = FLAGS[args[i]];
    if (field === 'ids') account.ids.push(value); else account[field] = value;
    i += 1;
  }
  return { account, json };
}

/** The command, for a source that no script of Emberdoor reads: a connector, or the provider's own tool. */
export function accountCommand([verb, source, ...rest], { root, on = today() }) {
  const { account, json, wrong } = verb === 'check' && source && !source.startsWith('--') ? readOptions(rest) : { wrong: 'which source?' };
  if (wrong) { console.error(`could-not-measure: ${wrong}\n${USAGE}`); return 2; }
  const result = matchAccount({ root, source, account, on });
  if (json) console.log(JSON.stringify(result));
  else console[result.code === 0 ? 'log' : 'error'](`${WORD[result.code]}: ${result.reason}`);
  return result.code;
}
