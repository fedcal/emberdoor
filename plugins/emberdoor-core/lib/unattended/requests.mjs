/**
 * What a run asks to be allowed, and what a run left waiting, as items of the queue of a person
 * (lib/decisions.mjs). ROADMAP M136, decision D81: a permission names one run and one action.
 *
 *   sheetItem(name, read)             the sheet itself, with the files it names: accepted by its content, for its runs
 *   requestItem(run, sheet, action)   the item a person answers; its fingerprint covers the run, the whole
 *                                     action and nothing else, so any change of either asks again
 *   queueItems(root, unmeasured)      the requests of the NEXT run of every sheet, and every held action
 *   sameCall(action, tool, input)     is this call the one the action describes, value by value?
 */
import fs from 'node:fs';
import path from 'node:path';
import { noticesFor } from '../reserved-acts.mjs';
import { stateBase } from '../state-folders.mjs';
import { classifyCall, loadActions } from './classify.mjs';
import { SHEETS, readSheet } from './sheet.mjs';
import { FOLDER, heldRows, nextNumber } from './store.mjs';
import { canonical, sha256 } from './values.mjs';

export const ALLOW = 'pre-authorisation';
export const HELD = 'held-action';
export const SHEET = 'run-sheet';
const MOST_SHOWN = 30;
/** Values of a shell call that change nothing of what the command does to others. */
const SHELL_FREE = ['description', 'timeout', 'run_in_background'];

export function sameCall(action, tool, input) {
  if (tool !== action.tool) return false;
  const free = loadActions().shellTools.includes(tool) ? SHELL_FREE : action.free ?? [];
  const held = Object.keys(action.input);
  return held.every((k) => Object.hasOwn(input, k) && canonical(input[k]) === canonical(action.input[k]))
    && Object.keys(input).every((k) => held.includes(k) || free.includes(k));
}

export const fingerprint = (run, action) => sha256(canonical({ run, action }));

export function requestItem(run, sheet, action, root) {
  const { class: cls } = classifyCall({ tool: action.tool, input: action.input, root });
  const exact = Object.entries(action.input).map(([k, v]) => `${k} = ${JSON.stringify(v)}`).join('; ');
  return {
    kind: ALLOW,
    subject: `${SHEETS}/${sheet.name}.json, run ${run}, action ${fingerprint(run, action).slice(0, 8)}`,
    question: `Allow this once, in run ${run} with nobody present, on this computer and in this folder, and in no other run? `
      + `Action: ${action.tool} (${cls}${action.regulated ? `, reserved act ${action.regulated}` : ''}). How much: ${action.howMuch}. To whom: ${action.toWhom}. `
      + `Held to exactly: ${exact}. ${action.free?.length ? `Not checked, whatever the run writes there is sent: ${action.free.join(', ')}.` : 'Nothing else may be added.'}`
      + `${action.regulated ? ` ${noticesFor([action.regulated]).join(' ')}` : ''}`,
    from: sheet.preparedBy ?? 'a run sheet',
    since: null,
    sha256: fingerprint(run, action),
    choices: ['allow', 'refuse'],
  };
}

const listed = (list) => (list?.length ? `${list.slice(0, MOST_SHOWN).join(', ')}${list.length > MOST_SHOWN ? ` and ${list.length - MOST_SHOWN} more` : ''}` : 'none');

export const sheetItem = (name, { sheet, pinned, digest }) => ({
  kind: SHEET,
  subject: `${SHEETS}/${name}.json`,
  question: `Accept this sheet, as it is now, for its runs with nobody present? Goal: ${sheet.goal}. Tools: ${listed(sheet.tools)}. `
    + `Writes documents in: ${listed(sheet.writes)}. Runs these commands without asking: ${listed(sheet.commands)}. `
    + `Fixed by their content (${pinned.length}): ${listed(pinned.map((f) => f.path))}. A command can do whatever those files say, and what they load from elsewhere is not fixed. `
    + 'After any change to the sheet or to these files no run starts, and you are asked again',
  from: sheet.preparedBy ?? 'a run sheet', since: null, sha256: digest, choices: ['accept', 'reject'],
});

function sheetNames(root, unmeasured) {
  try {
    return fs.readdirSync(path.join(stateBase(root), SHEETS)).filter((f) => f.endsWith('.json')).sort().map((f) => f.slice(0, -5));
  } catch (e) {
    if (e.code !== 'ENOENT') unmeasured.push(`the run sheets cannot be read (${e.code ?? 'unreadable'})`);
    return [];
  }
}

export function queueItems(root, unmeasured) {
  const requests = sheetNames(root, unmeasured).flatMap((name) => {
    const read = readSheet(root, name);
    if (read.problems) { unmeasured.push(`run sheet ${name}: ${read.problems[0]}`); return []; }
    const { sheet } = read;
    const run = `${name}.${nextNumber(root, name)}`;
    return [sheetItem(name, read), ...(sheet.actions ?? []).map((a) => requestItem(run, sheet, a, root))];
  });
  const { rows, damaged } = heldRows(root);
  if (damaged) unmeasured.push(`${damaged} line${damaged === 1 ? '' : 's'} of ${FOLDER}/held.jsonl cannot be read, so an action that waits may be missing here`);
  const held = rows.map((r) => ({
    kind: HELD,
    subject: `${FOLDER}/held.jsonl, ${r.id}`,
    question: `With nobody present this was not done. ${r.shown}. Reason: ${r.why}. If you want it, do it yourself, or ask for it in the sheet of a later run. Answer noted to take it off this list`,
    from: r.run ? `run ${r.run}` : 'a session with nobody present', since: null, sha256: sha256(canonical(r)), choices: ['noted'],
  }));
  return [...requests, ...held];
}
