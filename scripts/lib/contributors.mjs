// Shape of scripts/data/contributors.json, shared by the proposal script and the page generator.
// Node standard library only.

import { isDay } from '../../plugins/emberdoor-core/lib/plain-values.mjs';

export const KINDS = ['code', 'documentation', 'tests', 'translation', 'design', 'ideas', 'reports', 'review'];
export const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})(?:\[bot\])?$/;
const EMAIL = /[^\s"'<>/@]+@[^\s"'<>/@]+\.[A-Za-z]{2,}/;

const personErrors = (p) => [
  !LOGIN.test(p?.github ?? '') && 'bad login',
  !/^https:\/\/github\.com\/[^\s()]+$/.test(p?.profile ?? '') && 'profile is not a github.com URL',
  !(Array.isArray(p?.contributions) && p.contributions.length > 0 && p.contributions.every((k) => KINDS.includes(k))) && 'unknown or missing contribution kind',
  !isDay(p?.since) && `since is not YYYY-MM-DD: ${JSON.stringify(p?.since)}`,
  p?.link !== undefined && !/^https:\/\/[^\s()<>]+$/.test(p.link) && 'link is not an https URL',
  p?.name !== undefined && !(typeof p.name === 'string' && p.name.trim()) && 'name is empty',
].filter(Boolean);

/** Every reason the data cannot be published; an empty list means it can. */
export function validate(data) {
  const lists = ['people', 'automations'];
  if (data?.schema !== 'contributors.v1' || !lists.every((k) => Array.isArray(data[k]))) {
    return ['not a contributors.v1 file with people and automations lists'];
  }
  const logins = [...data.people, ...data.automations].map((p) => String(p?.github).toLowerCase());
  return [
    EMAIL.test(JSON.stringify(data)) && 'it holds an e-mail address',
    !isDay(data.checkedOn) && `checkedOn is not YYYY-MM-DD: ${JSON.stringify(data.checkedOn)}`,
    !/^[\w.-]+\/[\w.-]+$/.test(data.repository ?? '') && 'repository is not owner/name',
    !(data.creator?.name && data.creator?.url) && 'creator needs a name and a url',
    !data.people.some((p) => p.github === data.creator?.github) && 'the creator is not among the people',
    !KINDS.every((k) => data.kinds?.[k]?.en && data.kinds[k].it) && 'every kind needs an en and an it label',
    new Set(logins).size !== logins.length && 'a login appears twice',
    // Who asked not to be listed is never committed: that list would name them.
    'leftOut' in data && 'leftOut does not belong here: see contributors.leave-out',
    ...data.people.flatMap((p) => personErrors(p).map((e) => `${p?.github}: ${e}`)),
    ...data.automations.filter((a) => !LOGIN.test(a?.github ?? '') || !/^https:\/\/github\.com\/[^\s()]+$/.test(a?.profile ?? '')).map((a) => `automation ${a?.github}: bad login or profile`),
  ].filter(Boolean);
}
