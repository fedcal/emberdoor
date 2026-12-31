/**
 * The reserved acts of one project (ROADMAP M112, REQ-CONS-ORG-036): ours, and those it adds in
 * .emberdoor/boundaries.json, for a profession or a country that we do not list. Node standard library only.
 *
 *   projectActs(root)   { acts, added, problems }
 *
 * A project adds. It cannot take one of ours away, change its notice, or empty the list of what it never claims:
 * a row with the id of one of ours is a problem with the name of the act, and ours stays.
 */

import path from 'node:path';

import { paths } from './emberdoor.mjs';
import { entry, readText, why } from './read-whole.mjs';
import { isFilled, isObject, show } from './register-values.mjs';
import { loadActs } from './reserved-acts.mjs';

export const BOUNDARIES_FILE = 'boundaries.json';
const words = (v) => Array.isArray(v) && v.length > 0 && v.every(isFilled);

function rowProblem(a, ours) {
  if (!isObject(a) || !/^[a-z]+(-[a-z]+)*$/.test(a.id ?? '')) return `an act has no usable id: ${show(a?.id ?? null)}`;
  if (ours.has(a.id)) return `${a.id} is one of ours: a project adds acts, it does not change or empty them`;
  for (const k of ['act', 'profession', 'notice']) if (!isFilled(a[k])) return `${a.id}: ${k} is missing`;
  for (const k of ['mayPrepare', 'mustNeverClaim']) if (!words(a[k])) return `${a.id}: ${k} must be a list with at least one line`;
  return null;
}

export function projectActs(root) {
  const { acts } = loadActs();
  const file = path.join(paths(root).base, BOUNDARIES_FILE);
  const say = (m) => `.emberdoor/${BOUNDARIES_FILE}: ${m}`;
  let own = [];
  try {
    if (!entry(file)) return { acts, added: [], problems: [] };
    const doc = JSON.parse(readText(file).replace(/^\uFEFF/, ''));
    if (!isObject(doc) || !Array.isArray(doc.acts)) return { acts, added: [], problems: [say('must hold an object with the list "acts"')] };
    own = doc.acts;
  } catch (e) { return { acts, added: [], problems: [say(`cannot be read (${e instanceof SyntaxError ? 'not JSON' : why(e)})`)] }; }
  const ours = new Set(acts.map((a) => a.id));
  const wrong = own.map((a) => rowProblem(a, ours));
  const twice = own.filter((a, i) => own.findIndex((b) => b?.id === a?.id) !== i).map((a) => `${show(a?.id ?? null)} is there twice`);
  const added = own.filter((a, i) => !wrong[i]).map((a) => ({ jurisdiction: null, sources: [], ...a }));
  return { acts: [...acts, ...added], added: added.map((a) => a.id), problems: [...wrong.filter(Boolean), ...twice].map(say) };
}
