/**
 * The people who contributed: the only place that knows the format of their file, `contributors.v1`,
 * which the documentation site reads too (scripts/data/contributors.json). The app has a copy made when it
 * is built, without what is not for showing.
 */
import { hidesSomething } from './plain.mjs';

const SCHEMA = 'contributors.v1';
const LOGIN = /^[A-Za-z0-9](?:-?[A-Za-z0-9])*(?:\[bot\])?$/;
const isText = (value) => typeof value === 'string' && value.trim() !== '' && !hidesSomething(value);

/** What the app may have of the file. `leftOut` stands for people who asked not to be listed, and stays where it is. */
export const forTheApp = ({ leftOut, _README, ...shown }) => shown;

function pageOf(address, { login, host }) {
  const url = typeof address === 'string' && URL.canParse(address) ? new URL(address) : null;
  if (url?.protocol !== 'https:' || url.username || url.password || (host && url.host !== host)) throw new Error(`contributors.${login}: not an address the app may open`);
  return url.href;
}

function account({ github: login, profile }) {
  if (!LOGIN.test(login)) throw new Error('contributors: a name of an account is not one');
  return { id: login, name: login, pages: [{ id: `${login}/profile`, kind: 'profile', url: pageOf(profile, { login, host: 'github.com' }) }] };
}

function nameOf({ name }, login) {
  if (name === undefined || name === '') return login;
  if (!isText(name)) throw new Error(`contributors.${login}: not a name`);
  return name;
}

function person(raw, { kinds, creator }) {
  const known = account(raw);
  const did = (Array.isArray(raw.contributions) ? raw.contributions : []).map((id) => (Object.hasOwn(kinds, id) ? kinds[id] : null));
  if (did.length === 0 || !did.every((kind) => isText(kind?.en) && isText(kind?.it))) throw new Error(`contributors.${known.id}: what this person did is missing, or a language of it`);
  const link = raw.link === undefined ? [] : [{ id: `${known.id}/link`, kind: 'link', url: pageOf(raw.link, { login: known.id }) }];
  return { ...known, name: nameOf(raw, known.name), did, since: isText(raw.since) ? raw.since : '', isCreator: known.id === creator?.github, pages: [...known.pages, ...link] };
}

export function readContributors(raw) {
  if (raw?.schema !== SCHEMA && /^contributors\.v\d+$/.test(raw?.schema)) return { newer: true, fixture: false, people: [], automations: [] };
  if (raw?.schema !== SCHEMA || !Array.isArray(raw.people)) throw new Error(`contributors: ${raw?.schema} is not ${SCHEMA}`);
  const people = raw.people.map((one) => person(one, { kinds: raw.kinds ?? {}, creator: raw.creator }));
  const automations = (raw.automations ?? []).map(account);
  const ids = [...people, ...automations].map(({ id }) => id.toLowerCase());
  if (new Set(ids).size !== ids.length) throw new Error('contributors: the same account twice');
  return { newer: false, fixture: raw.fixture === true, people, automations };
}
