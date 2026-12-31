/**
 * `emberdoor plan lint <plan.json>` (ROADMAP M93, REQ-SP-012): what can be computed about a `plan.v2` before the first task.
 *
 * Rules, each reported with the task and its name:
 *   no-test-step        a task that touches something other than documents has no step of kind `test`
 *   no-check            a task of documents only has no `run` or `verify` step
 *   step-not-runnable   a `run` or `verify` step lacks its command or what is expected
 *   check-masked        another command answers for the exit code of a check that closes the task or the plan
 *   unknown-task        `dependsOn` names a task that is not in the plan; duplicate-task: two tasks with one id; cycle
 *   against-decision    a task does what a recorded decision rejects by name; rejected-term: it uses a word the glossary rejects
 *
 * The last two read the TITLES of the active facts of types decision, constraint, convention and glossary, and only
 * those that reject something in so many words ("does not depend on X", "no X", "Y, not X"). A finding needs the condition of
 * the decision: a verb such as add or use just before the thing it rejects, and the subject too when that thing has no name
 * of its own ("the kernel has no runtime dependency"). A verb that takes in a text ABOUT the thing does not count. A task that only shares the words gets a note, which fails nothing.
 * It cannot see a contradiction of meaning, so it prints how many it compared and how many need a reader. A plan that names the fact id in that task has
 * dealt with it. Exit 0 no finding, 1 findings, 2 not measured. It reads and never writes. Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { activeFacts, emberdoorInitialised, loadSchema, oneLine, validate } from './emberdoor.mjs';
import { markDone, markRan, maskedBy, nextTask, proofOf, unprovable } from './plan-ledger.mjs';
import { isNonCode, loadStacks } from './stacks.mjs';

const USAGE = 'usage: emberdoor plan lint|next <plan.json> [--json]\n       emberdoor plan ran <plan.json> <task id> <check number> <exit code>\n       emberdoor plan done <plan.json> <task id>';
const TYPES = new Set(['decision', 'constraint', 'convention', 'glossary']);
const NOT = String.raw`(?:does not|do not|doesn't|don't|must not|may not|cannot|can't|will not|is not|are not|never|no longer(?!\s+than)|non|mai)`;
/** Verbs that only say "have it": the thing alone is then what is rejected. */
const HAVE = /^(?:depend(?:s)? on|dipende da|rely on|relies on|us(?:e|es|ing)|usa(?:re)?|usiamo|add(?:s)?|adopt(?:s)?|introduc(?:e|es)|install(?:s)?|requir(?:e|es)|need(?:s)?|includ(?:e|es)|ship(?:s)?|have|has|aggiunge(?:re)?|adotta(?:re)?)\s+/i;
const STOP = new Set('a an the any its their our your of to for in on at by with from and or as is are be it that this un una uno il lo la i gli le di da in con su per e o del della dei delle al alla'.split(' '));
const REMOVES = /\b(?:remov\w*|delet\w*|drop\w*|replac\w*|without|instead of|avoid\w*|not|never|no|stop\w*|migrat\w* (?:off|away|from)|rimuov\w*|elimin\w*|toglie\w*|sostitu\w*|senza|non|evit\w*)\b/i;

const stem = (w) => w.replace(/(?:ies)$/, 'y').replace(/(?:ing|ed|es|s)$/, '');
const words = (text) => (String(text).toLowerCase().normalize('NFC').match(/[\p{L}\p{N}][\p{L}\p{N}._@/+#-]*/gu) ?? []).map((w) => w.replace(/[.\-/]+$/, ''));
const kept = (text) => words(text).filter((w) => !STOP.has(w) && stem(w));
const terms = (text) => kept(text).map(stem);

/** An English verb and its -s, -ing and -ed forms, as they are written. */
function english(verb) {
  const base = verb.endsWith('e') ? verb.slice(0, -1) : /[^aeiou][aeiou][bdgmnpt]$/.test(verb) ? verb + verb.at(-1) : verb;
  return [verb, verb + (/(?:ch|sh|s|x)$/.test(verb) ? 'es' : 's'), `${base}ing`, `${base}ed`];
}
/** An Italian verb in -are, by its root. */
const italian = (root) => ['a', 'i', 'are', 'iamo', 'ando', 'ato'].map((end) => root + end);
/**
 * What takes a thing in, in a sentence or a command. Whole words, compared before stem() cuts them: it leaves "use" and
 * "require" as they are and cuts "need" and "embed", so no list of cut words agrees with it for every form.
 */
export const ADOPTING = new Set([
  ...'add invoke call adopt depend import install introduce use require need ship embed pull switch bundle include integrate'.split(' ').flatMap(english),
  ...'us utilizz integr adott install import'.split(' ').flatMap(italian),
  ...'aggiungi aggiunge aggiungere aggiungiamo aggiungendo introduci introduce introdurre introduciamo introducendo includi include includere includiamo includendo richiedi richiede richiedere richiediamo richiedendo'.split(' '),
]);
/** Between that verb and the thing they say that it is only spoken about: "add a page about the Redis decision". */
const ABOUT = new Set('about regarding concerning describing explaining why documenting riguardo circa perché'.split(' '));
/** Words that may lie between that verb and the thing. */
const REACH = 5;
/** Each thing a title rejects: `{ phrase, named, subject }`; `named` when it is refused by name and not by an action. */
function rejections(title) {
  const out = [];
  for (const clause of String(title).split(/[;:]|\.\s|\s[–—]\s/)) {
    const verbal = new RegExp(String.raw`(?:^|\s)${NOT}\s+(.+?)(?:,|$)`, 'i').exec(clause);
    const nominal = /(?:^|\s)(?:no|zero|without|senza|nessun[oa]?)\s+(?!longer\b)(.+?)(?:,|\s(?:and|e)\s|$)/i.exec(clause);
    const contrast = /(?:,\s*(?:not|non|never|mai)|\b(?:instead of|rather than|anziché|invece di))\s+(.+?)(?:,|$)/i.exec(clause);
    const has = verbal && !contrast && HAVE.test(verbal[1]);
    for (const [found, named] of [[contrast ?? verbal, has], [nominal, true]]) {
      for (const one of (found?.[1] ?? '').split(/\s(?:or|nor|oppure)\s/i)) {
        const phrase = terms(one.replace(HAVE, ''));
        if (phrase.length && phrase.length <= 5) out.push({ phrase, named, subject: found.index > 0 ? terms(clause.slice(0, found.index)) : [] });
      }
    }
  }
  return out;
}

/** What a title rejects, as lists of words that must all be there. Empty when it rejects nothing in so many words. */
export const rejectedBy = (title) => rejections(title).map((r) => r.phrase);

/** 'finding' when the sentence takes in what is rejected, 'note' when it only has the words, else null. */
function meets(sentence, { phrase, named, subject }, glossary) {
  const written = kept(sentence.replace(/\b(p?npm|bun) i\s/g, '$1 install '));
  const said = written.map(stem);
  const parts = said.map((t) => [t, ...t.split(/[/.@_-]/).map(stem)]);
  const has = (w) => parts.some((p) => p.includes(w));
  if (REMOVES.test(sentence) || !phrase.every(has)) return null;
  if (glossary) return said.some((_, i) => phrase.every((w, k) => said[i + k] === w)) ? 'finding' : 'note';
  // A name inside a longer word, such as a file name, is not the thing.
  const at = said.findIndex((t) => t === phrase[0] || t.startsWith(`${phrase[0]}@`));
  const before = written.slice(Math.max(0, at - REACH), Math.max(0, at));
  const verb = before.findLastIndex((w) => ADOPTING.has(w));
  const taken = verb !== -1 && !before.slice(verb + 1).some((w) => ABOUT.has(w));
  return named && taken && (phrase.length === 1 || subject.some(has)) ? 'finding' : 'note';
}

/** Each thing a task says it will do, one text at a time: a rejected phrase must be in one of them, not spread over the task. */
const statements = (task) => [task.title, ...task.steps.flatMap((s) => [s.description, s.command])].filter((t) => typeof t === 'string')
  .flatMap((t) => t.split(/(?<=[.;])\s+|\n/));

function againstFacts(plan, facts) {
  const rules = facts.filter((f) => TYPES.has(f.type)).map((f) => ({ fact: f, rejects: rejections(f.title) }));
  const compared = rules.filter((r) => r.rejects.length);
  const findings = [];
  const notes = [];
  for (const task of plan.tasks) {
    const said = statements(task);
    for (const { fact, rejects } of compared) {
      if (said.some((s) => s.includes(fact.id))) continue;
      let met = null;
      for (const s of said) {
        for (const r of rejects) {
          const how = meets(s, r, fact.type === 'glossary');
          if (how === 'finding' || (how && !met)) met = { how, s };
          if (how === 'finding') break;
        }
        if (met?.how === 'finding') break;
      }
      if (!met) continue;
      const quoted = `"${oneLine(met.s).slice(0, 120)}"`;
      if (met.how === 'note') notes.push({ task: task.id, fact: fact.id, message: `${quoted} shares words with ${fact.id}, "${oneLine(fact.title)}": read it if the task touches that` });
      else findings.push({ task: task.id, rule: fact.type === 'glossary' ? 'rejected-term' : 'against-decision', message: `${quoted} looks like what ${fact.id} rejects: "${oneLine(fact.title)}". Change the task, or name ${fact.id} in it and say why it does not apply` });
    }
  }
  return { findings, notes, compared: compared.length, unread: rules.length - compared.length };
}

/** One task on a dependency cycle, or null. */
function cycleOf(tasks) {
  const next = new Map(tasks.map((t) => [t.id, t.dependsOn ?? []]));
  const done = new Set();
  const visit = (id, trail) => {
    if (trail.includes(id)) return id;
    if (done.has(id) || !next.has(id)) return null;
    for (const d of next.get(id)) { const hit = visit(d, [...trail, id]); if (hit) return hit; }
    done.add(id);
    return null;
  };
  for (const t of tasks) { const hit = visit(t.id, []); if (hit) return hit; }
  return null;
}

/** The findings of a plan that is valid against its schema. */
export function lintPlan(plan, facts = []) {
  const out = [];
  const add = (task, rule, message) => out.push({ task, rule, message });
  const data = loadStacks();
  const ids = plan.tasks.map((t) => t.id);
  for (const [i, task] of plan.tasks.entries()) {
    const files = [...task.files.create, ...task.files.modify, ...task.files.test];
    const papers = files.length > 0 && files.every((f) => isNonCode(f, data));
    const has = (...kinds) => task.steps.some((s) => kinds.includes(s.kind));
    if (!papers && !has('test')) add(task.id, 'no-test-step', 'no step writes a test; add a step of kind "test" before the one that implements');
    if (papers && !has('run', 'verify')) add(task.id, 'no-check', 'it changes documents only and no step checks them');
    for (const s of task.steps.filter((x) => ['run', 'verify'].includes(x.kind))) {
      for (const k of ['command', 'expected']) if (typeof s[k] !== 'string' || !s[k].trim()) add(task.id, 'step-not-runnable', `the ${s.kind} step "${oneLine(s.description).slice(0, 80)}" has no ${k}`);
    }
    for (const c of proofOf(task).filter(maskedBy)) add(task.id, 'check-masked', oneLine(unprovable([c])));
    for (const d of task.dependsOn ?? []) if (!ids.includes(d)) add(task.id, 'unknown-task', `it depends on "${oneLine(d)}", which is not in the plan`);
    if (ids.indexOf(task.id) !== i) add(task.id, 'duplicate-task', 'another task has the same id');
  }
  for (const { command } of (plan.closingChecks ?? []).filter((c) => maskedBy(c.command))) add('closing', 'check-masked', oneLine(unprovable([command])));
  const cycle = cycleOf(plan.tasks);
  if (cycle) add(cycle, 'cycle', 'it waits for itself through its dependencies');
  const { findings, ...rest } = againstFacts(plan, facts);
  return { findings: [...out, ...findings], ...rest };
}

/** `plan next`, `plan ran` and `plan done`: exit 0 done or something to do, 1 stuck or refused, 2 not measured. */
function ledgerCommand(sub, { file, rest: [id, n, code], plan, root, json, out, errOut, cannot }) {
  try {
    if (sub !== 'next') {
      const r = sub === 'done' ? markDone(root, file, plan, id) : markRan(root, file, plan, id, n, code);
      if (r.problem) return cannot(r.problem);
      if (r.refused) { errOut(`plan ${sub}: not recorded: ${oneLine(r.refused)}`); return 1; }
      if (sub === 'ran') { out(`${oneLine(id)} check ${n} ended with ${r.exitCode}`); return r.exitCode === 0 ? 0 : 1; }
      out(r.already ? `${oneLine(id)} was already recorded` : `${oneLine(id)} recorded`);
      return 0;
    }
    const next = nextTask(root, file, plan);
    if (json) out(JSON.stringify(next, null, 2));
    else {
      const count = `${next.done.length} of ${next.total} task(s) done`;
      out(next.state === 'complete' ? `${count}: the plan is complete, run its closing checks` : next.state === 'stuck' ? `${count}: stuck, ${oneLine(next.why)}` : `${count}\nnext: ${oneLine(next.task.id)}  ${oneLine(next.task.title)}\nwhen it is finished: ${oneLine(next.finish)}`);
    }
    return next.state === 'stuck' ? 1 : 0;
  } catch (e) { return cannot(`the ledger cannot be read or written: ${oneLine(e.message)}`); }
}

/** How many words each command takes after the plan. */
const TAKES = { lint: 0, next: 0, done: 1, ran: 3 };
export function planCommand(args, { root, out = console.log, errOut = console.error } = {}) {
  const json = args.includes('--json');
  const [sub, file, ...rest] = args.filter((a) => a !== '--json');
  if (!Object.hasOwn(TAKES, sub ?? '') || !file || rest.length !== TAKES[sub] || file.startsWith('-')) { errOut(USAGE); return 2; }
  const cannot = (why) => { errOut(`plan ${sub}: could not measure: ${why}`); return 2; };
  let plan;
  try { plan = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8')); } catch (e) { return cannot(`${oneLine(file)} ${e.code === 'ENOENT' ? 'is not there' : 'cannot be read as JSON'}`); }
  if (plan?.schema !== 'plan.v2') return cannot(`${oneLine(file)} is not a plan.v2`);
  const { schema, dir } = loadSchema('plan.v2');
  const wrong = validate(schema, plan, { schemaDir: dir });
  if (wrong.length) return cannot(`the plan does not follow its schema: ${oneLine(wrong[0]?.message ?? wrong[0])}`);
  if (sub !== 'lint') return ledgerCommand(sub, { file, rest, plan, root, json, out, errOut, cannot });
  const memory = emberdoorInitialised(root);
  let facts = [];
  try { if (memory) facts = activeFacts(root); } catch (e) { return cannot(`the project memory cannot be read: ${oneLine(e.message)}`); }
  const result = lintPlan(plan, facts);
  const { findings, notes, compared, unread } = result;
  const decisions = !memory ? 'decisions: not compared, this project has no Emberdoor memory'
    : `decisions: ${compared} that reject something by name were compared, ${unread} more need a reader`;
  if (json) out(JSON.stringify({ tasks: plan.tasks.length, memory, ...result }, null, 2));
  else out([...findings.map((f) => `${f.task}  ${f.rule}  ${f.message}`), ...notes.map((n) => `${n.task}  note  ${n.message}`), `${plan.tasks.length} task(s), ${findings.length} finding(s)`, decisions].join('\n'));
  return findings.length ? 1 : 0;
}
