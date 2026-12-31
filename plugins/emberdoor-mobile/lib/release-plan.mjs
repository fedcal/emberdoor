// A release plan for a store build. Neither store's pages read here describe a way to move an
// installed app back, so a plan that counts on a rollback is wrong; it needs a kill switch and a hotfix lane instead. The plan is read by its words.
import fs from 'node:fs';
import { defect, note, unmeasured } from './report.mjs';
import { MAX_BYTES } from './files.mjs';
import { RULES } from './cli.mjs';

const STORE = /\bgoogle play\b|\bplay (store|console|track)\b|\bapp store\b|\btestflight\b|\b(aab|ipa|apk)\b|\b(ios|android|mobile) (app|build|release)\b|\bstore (build|submission|release)\b|\bphased release\b/i;
const ROLLBACK = /\broll(s|ed|ing)?[\s-]?back(s)?\b|\bdowngrad(e|es|ed|ing)\b|\brevert(s|ed|ing)?\b[^.]{0,30}\b(release|version|build|app)\b|\b(torn|ripristin)\w*\b[^.]{0,30}\b(version|build|release)e?\b[^.]{0,10}\bprecedente\b/i;
// The denial has to lead straight to the word: "does not drop, roll back" is an instruction.
// In Italian "non scende, rollback" is an instruction too: the words stop at punctuation.
const DENIED = /\b(no|not|never|without|cannot|can't|nor|nessun|senza|mai|non (esiste|c'è|si (può|puo) fare|è possibile|prevede))\s+([\w']+\s+){0,3}?(roll|downgrad|revert|ripristin|torn)/i;
// Only what is rolled back excuses the word: a server named elsewhere in the sentence does not.
const SERVER = '(server|backend|back-end|api|database|migration|feature flag|flag|web)';
const SERVER_SIDE = new RegExp(`\\b${SERVER}\\b[ \\w-]{0,20}\\brollback\\b|\\broll(s|ed|ing)?[\\s-]?back\\b[^.,;:]{0,30}\\b${SERVER}\\b`, 'i');
// The denial after the word: "Rollback: not possible on the store".
const DENIED_AFTER = /\b(roll(ing|ed)?[\s-]?back|downgrad\w*|revert\w*)\b\s*(:|-|—|is|are)?\s*(not (possible|available|supported|an option)|impossible|none\b|n\/a\b|non (è )?possibile|impossibile)/i;
// Going back to an older build, said without the word.
const OLDER = /\b(re-?publish\w*|reinstat\w*|restor\w*|redeploy\w*|re-?releas\w*|go(ing)? back|switch\w* back|promot\w*|ripubblic\w*|ripristin\w*|reinstall\w*|torn\w*)\b[^.;]{0,40}\b(previous|older|earlier|prior|last|precedente|version\s+\d|versione\s+\d)/i;
// What a rollback field may say instead of going back.
const FORWARD = /\bhalt|\bpause|\bstop(s|ping)? the\b|\bdisabl\w+|\bswitch(es)? off|turns? off|hot[\s-]?fix|fix(es)?[\s-]forward|new (build|release|version|bundle)|kill[\s-]?switch|feature[\s-]?flag|interruttore|si ferma|nuova (build|versione)|correzione urgente/i;
const NOTHING = /^\s*(none|n\/a|no|nessuno|nessuna)\b|\b(no|without|nessun|senza)\b[^.;]{0,20}\broll[\s-]?back|\b(not (possible|available|supported)|impossible|non (è )?possibile)\b/i;
const FIELD = /(^|\.)rollback(?=\.|$)/i;
const KILL_SWITCH = /kill[\s-]?switch|feature[\s-]?flag|remote config|interruttore di (spegnimento|emergenza)/i;
const HOTFIX = /hot[\s-]?fix|expedited review|new (build|release|version|bundle)|fix[\s-]forward|correzione urgente|nuova (build|versione)/i;
const NOT_STEPS = new Set(['outOfScope', 'reuseSearch', 'schema', 'producedBy', 'agent']);

/** Every text of the plan with where it stands. */
function* texts(value, at) {
  if (typeof value === 'string') yield { at, text: value };
  else if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) if (!NOT_STEPS.has(key)) yield* texts(item, `${at}${at ? '.' : ''}${key}`);
  }
}

function load(report, file) {
  try {
    if (fs.statSync(file).size > MAX_BYTES) throw new Error('too large');
    const plan = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    if (plan?.schema === 'plan.v1' || plan?.schema === 'plan.v2') return plan;
    unmeasured(report, 'plan', file, 'is not a plan.v1 or plan.v2 artifact');
  } catch {
    unmeasured(report, 'plan', file, 'could not be read as JSON');
  }
  return null;
}

/** Every `rollback` field of the plan, its texts joined. */
function fields(all) {
  const out = new Map();
  for (const { at, text } of all) {
    const found = FIELD.exec(at);
    if (!found) continue;
    const key = at.slice(0, found.index + found[0].length);
    out.set(key, [...(out.get(key) ?? []), text]);
  }
  return [...out].map(([at, list]) => [at, list.join('. ')]);
}

function countsOnOlder(text) {
  if (!text.trim()) return false;
  if (SERVER_SIDE.test(text) && !STORE.test(text) && !OLDER.test(text)) return false;
  const goingBack = text.split(/[.;]\s+/).some((s) => OLDER.test(s) && !/\b(no|not|never|cannot|non)\b/i.test(s));
  return goingBack || !(NOTHING.test(text) || DENIED.test(text) || DENIED_AFTER.test(text) || FORWARD.test(text));
}

export function checkReleasePlan(report, file, { store }) {
  const plan = load(report, file);
  if (!plan) return;
  const all = [...texts(plan, '')];
  if (!store && !all.some((t) => STORE.test(t.text))) return void unmeasured(report, 'plan', file, 'no store build is named in the plan: pass --store if it releases one');
  report.heuristic = true;
  const source = RULES.storeRelease.sources[0];
  for (const { at, text } of all) {
    for (const sentence of text.split(/(?<=[.;!?])\s+|\n+/)) {
      if (FIELD.test(at)) continue;
      if (!ROLLBACK.test(sentence) || DENIED.test(sentence) || DENIED_AFTER.test(sentence)) continue;
      if (SERVER_SIDE.test(sentence) && !STORE.test(sentence)) continue;
      defect(report, 'plan', at, `counts on a rollback ("${sentence.slice(0, 120)}"): no store page read describes moving installed apps back, the remedy is a new release (${source.url}, read ${source.checkedOn})`);
    }
  }
  for (const [at, text] of fields(all)) {
    if (!countsOnOlder(text)) continue;
    defect(report, 'plan', at, `its rollback ("${text.slice(0, 120)}") is not shown to be a way forward: no store page read describes moving installed apps back, the remedy is a new release (${source.url}, read ${source.checkedOn})`);
  }
  const whole = all.map((t) => t.text).join('\n');
  if (!KILL_SWITCH.test(whole)) defect(report, 'plan', file, 'names no kill switch for what the release turns on');
  if (!HOTFIX.test(whole)) defect(report, 'plan', file, 'names no hotfix lane: how a fixed build reaches the store');
  note(report, 'the plan was read by its words: whether the kill switch and the hotfix lane work was not seen');
}
