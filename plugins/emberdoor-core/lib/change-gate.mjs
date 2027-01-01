/**
 * Does a command change a system in production, and does a written change cover it now? (ROADMAP M117, REQ-CONS-TECH-043)
 *
 *   readSetting(setting)                       { commands, problems }: what `service.changeGate` of config.json says
 *   changesIn(command, commands, opts, kernel) [{ entry, unsure, shown }]: each run of a command the project listed; `unsure`
 *                                              is the reason when it could not be told whether it is one
 *   coverOf(target, register, now, kernel)     { row } when a change covers it now, or { reasons }
 *
 * Nothing is known here about which program publishes what: the project lists its own commands. Shell text is read by the reader
 * of the gate of active tests (lib/test-authorization/command-runs.mjs), and quotes by lib/spelled-words.mjs. Pure, except for
 * what `kernel` reads. Node standard library only.
 */
import { step } from './judge-budget.mjs';
import { spelledOut } from './spelled-words.mjs';
import { findRuns, mayStart } from './test-authorization/command-runs.mjs';
import { plainName } from './test-authorization/programs.mjs';

const isText = (v) => typeof v === 'string' && v.trim() !== '';
const KEYS = { command: isText, target: isText, when: (v) => Array.isArray(v) && v.length > 0 && v.every(isText), unless: (v) => Array.isArray(v) && v.length > 0 && v.every(isText) };
const SETTING = ['enabled', 'commands'];

/** Wrong entries are named, never skipped in silence: a command left out would pass with nobody noticing. */
export function readSetting(setting) {
  if (setting === null || typeof setting !== 'object' || Array.isArray(setting)) return { commands: [], problems: ['it must be an object with "enabled" and "commands"'] };
  // "true" between quotes is a text: taken for off, the gate would be off with nobody noticing.
  const wrong = [...(typeof setting.enabled === 'boolean' ? [] : ['"enabled" must be true or false, without quotes']), ...Object.keys(setting).filter((k) => !SETTING.includes(k)).map((k) => `it has a key nobody reads, ${JSON.stringify(k).slice(0, 60)}`)];
  const list = setting.commands;
  if (!Array.isArray(list) || !list.length) return { commands: [], problems: [...wrong, '"commands" must be a list with at least one { "command", "target" }'] };
  const commands = [];
  list.forEach((entry, i) => {
    const bad = entry === null || typeof entry !== 'object' ? ['is no object']
      : [...Object.keys(entry).filter((k) => !Object.hasOwn(KEYS, k)).map((k) => `has a key nobody reads, ${JSON.stringify(k).slice(0, 60)}`),
        ...['command', 'target'].filter((k) => !isText(entry[k])).map((k) => `needs a text in "${k}"`),
        ...['when', 'unless'].filter((k) => entry[k] !== undefined && !KEYS[k](entry[k])).map((k) => `"${k}" must be a list of words`)];
    if (bad.length) wrong.push(...bad.map((b) => `entry ${i + 1} of "commands" ${b}`));
    else commands.push({ command: entry.command.trim(), target: entry.target.trim(), when: entry.when ?? [], unless: entry.unless ?? [], words: entry.command.trim().split(/\s+/) });
  });
  return { commands, problems: wrong };
}

/** The list the reader looks for: the first word of each command, read with all its arguments and not as a testing program. */
const programsOf = (commands) => new Map(commands.map(({ words }) => plainName(words[0])).map((name) => [name, { name, reads: 'args', category: 'production-change', secret: [], glued: [], takes: [], alone: [], to: [], from: [], skip: [], dashes: 'exact', scripts: null, another: null, ordinary: false }]));

const LETTER = /[A-Za-z0-9_-]/;
/** `word` in `text`, and not as a part of a longer word or the name of a variable: "prod" is in "compose.prod.yml", not in "non-prod" or "$PROD". */
export function standsIn(text, word) {
  const [t, w] = [text.toLowerCase(), word.toLowerCase()];
  for (let at = t.indexOf(w); at >= 0; at = t.indexOf(w, at + 1)) if (!LETTER.test(t[at - 1] ?? ' ') && !/\$\{?$/.test(t.slice(Math.max(0, at - 2), at)) && !LETTER.test(t[at + w.length] ?? ' ')) return true;
  return false;
}

/** What an earlier part of the command sets for the run: a variable, a context, a branch, a machine, a folder. */
const SETS = /(?:^|\s)(?:[A-Za-z_]\w*=|(?:use|use-context|select|set|switch|checkout|login|link|ssh|exec|cd|pushd|source|\.)\s)/;
/**
 * A program that only keeps a message sets nothing for a later run, whatever the message says. The command is walked from its start,
 * so that a quote, a comment or the heredoc of another program is passed whole; what a message starts itself, with `$( )`, stays. The bound keeps a long command short work.
 */
const BELOW = String.raw`<<-?[ \t]*(['"]?)(\w+)(?!\w)\1([^\n]*)\n((?:[^\n]*\n){0,400}?)[ \t]*\2(?![^\n)])`;
const QUOTED = String.raw`"(?:[^"\\]|\\[^])*"|'[^']*'`;
/** `git -C app -c user.name=a commit`: options of git itself, and the value of those two. */
const OF_GIT = String.raw`(?:[ \t]+(?:-[Cc][ \t]+[^\s;&|"'<#]+|(?!-[Cc][ \t])-[\w-]+(?:=[^\s;&|"'<#]+)?))*`;
const WALK = new RegExp(String.raw`\b(?:git${OF_GIT}[ \t]+(?:commit|tag|notes)|gh[ \t]+(?:pr|issue|release)|glab[ \t]+(?:mr|issue|release))\b(?:"\$\(cat[ \t]*${BELOW}\s*\)"|${BELOW.replaceAll('\\1', '\\5').replaceAll('\\2', '\\6')}|${QUOTED}|\\[^]|[^\n;&|"'\\#])*|${BELOW.replaceAll('\\1', '\\9').replaceAll('\\2', '\\10')}|${QUOTED}|\\[^]|(?<!\S)#[^\n]*`, 'g');
const MESSAGE = /((?:^|[ \t])(?:-[a-zA-Z]*[mbtn]|--(?:message|body|title|notes))(?:[ \t]+|=))(?:"(?:[^"\\$`]|\\[^]|\$(?!\())*"|'[^']*')/g;
/** The body of a heredoc for another program is walked by itself: a quote left open in it ends there. */
const ownBody = (part) => part.replace(new RegExp(`^${BELOW}`), (whole, _quote, _end, _after, body) => { const at = whole.indexOf('\n') + 1; return whole.slice(0, at) + withoutMessages(body) + whole.slice(at + body.length); });
function withoutMessages(command) {
  step(command.length);
  return command.replace(WALK, (part) => {
    if (part.startsWith('<<')) return ownBody(part);
    return /^g/.test(part) ? part.replace(new RegExp(BELOW, 'g'), (whole, quote, _end, after, body) => (!quote && /\$\(|`/.test(body) ? whole : after)).replace(MESSAGE, '$1x') : part;
  });
}

/** `git switch -c work main`: from here on the branch is "work". Where it began says nothing about the run. */
const MAKES = /^(?:-[bBcC]|--create|--force-create|--orphan)$/;
function withoutStart(part) {
  const words = part.trim().split(/\s+/);
  const verb = words.findIndex((w) => w === 'checkout' || w === 'switch');
  const end = words.indexOf('--');
  const at = verb < 0 ? -1 : words.findIndex((w, i) => i > verb && MAKES.test(w));
  if (!words.slice(0, verb).includes('git') || at < 0 || at + 1 >= words.length || (end >= 0 && end < at)) return part;
  const left = [...words.slice(verb + 1, at), ...words.slice(at + 2)];
  return left.some((w) => /[$`]/.test(w)) ? part : [...words.slice(0, verb + 1), words[at + 1]].join(' ');
}

/** The parts of a command that set where a later run goes. */
function settingParts(command) {
  step(command.length * 2);
  const text = withoutMessages(command);
  return [text, ...spelledOut(text)].flatMap((t) => t.split(/[;&|\n]+/)).map(withoutStart).filter((part) => SETS.test(part));
}

/** Is the run about production? Its own words say so, or a part of the command that sets where it goes. */
function isAbout(when, args, parts) {
  if (!when.length) return true;
  return when.some((w) => args.some((a) => standsIn(a.text, w)) || parts.some((part) => standsIn(part, w)));
}

/** Programs that take several tasks in one command, in any order: `mvn clean deploy`. */
const TASKS = new Set(['make', 'gmake', 'just', 'rake', 'task', 'ant', 'gradle', 'gradlew', 'mvn', 'mvnw']);
const same = (given, word) => given === word || given.endsWith(`/${word}`);

/**
 * 'yes', 'no', or 'unsure' when a word that decides is not written out. The words of the entry stand one after the other; between
 * them only options may stand, each with at most one value. A word that is not written out and follows an option is that option's value.
 */
function matches({ words: [first, ...rest] }, args) {
  const behindOption = (i) => i > 0 && /^-/.test(args[i - 1].text) && !args[i - 1].text.includes('=');
  let answer = 'yes';
  for (const option of rest.filter((w) => w.startsWith('-'))) {
    if (args.some((a) => a.text === option || a.text.startsWith(`${option}=`))) continue;
    if (!args.some((a, i) => a.open && !a.text.startsWith('-') && !behindOption(i))) return 'no';
    answer = 'unsure';
  }
  const wanted = rest.filter((w) => !w.startsWith('-'));
  if (TASKS.has(plainName(first))) {
    if (wanted.every((w) => args.some((a) => same(a.text, w)))) return answer;
    return args.some((a, i) => a.open && !behindOption(i)) ? 'unsure' : 'no';
  }
  let next = 0;
  for (let i = 0; i < args.length && next < wanted.length; i += 1) {
    if (same(args[i].text, wanted[next])) next += 1;
    else if (args[i].text.startsWith('-') || behindOption(i)) continue;
    else return args[i].open ? 'unsure' : 'no';
  }
  return next === wanted.length ? answer : 'no';
}

/** For a command that is not read further: every entry whose words all stand in it. */
export function namedIn(command, commands) {
  const texts = [command, ...spelledOut(command)];
  return commands.filter(({ words }) => texts.some((text) => { step(text.length); return words.every((w, i) => standsIn(text, i ? w : plainName(w))); }));
}

export function changesIn(command, commands, { pwsh = false } = {}, kernel) {
  const programs = programsOf(commands);
  if (!commands.length || !mayStart(command, programs)) return [];
  const texts = [command, ...spelledOut(command)];
  const parts = settingParts(command);
  const found = [];
  let guessed = false;
  for (const run of findRuns(command, { pwsh }, programs, kernel)) {
    // What is given to another program and could not be read: it counts only when all the words of an entry stand in the command.
    if (!run.args) { guessed = run.problem; continue; }
    for (const entry of commands.filter((e) => plainName(e.words[0]) === run.program)) {
      const answer = matches(entry, run.args);
      if (answer === 'no' || entry.unless.some((u) => run.args.some((a) => a.text === u))) continue;
      const named = isAbout(entry.when, run.args, parts);
      const open = run.args.find((a) => a.open);
      if (!named && !open) continue;
      const hidden = `${JSON.stringify((open?.text ?? '').slice(0, 60))} is not written out`;
      const unsure = answer === 'unsure' ? `${hidden}, so it may be ${JSON.stringify(entry.command)}` : !named ? `${hidden}, so it may name ${entry.when.join(' or ')}`
        : run.problem ? 'it starts later or again, and nobody knows whether that is inside the time of the change' : null;
      found.push({ entry, unsure, shown: run.shown });
    }
  }
  if (guessed) {
    const seen = new Set(found.map((f) => f.entry));
    for (const entry of namedIn(command, commands)) if (!seen.has(entry) && (!entry.when.length || entry.when.some((w) => texts.some((t) => standsIn(t, w))))) found.push({ entry, unsure: 'a part of the command cannot be read here, and its words stand in it', shown: entry.command });
  }
  return found;
}

const MAY_BE_MADE = { planned: 'agreed', emergency: 'open' };

/** One change must be right in everything: two halves do not add up. */
export function coverOf(target, register, now, kernel) {
  const lower = (v) => kernel.normal(String(v ?? '')).trim().toLowerCase();
  if (!register.file) return { reasons: ['no change is recorded: the register production-changes does not exist'] };
  const whole = register.findings.filter((f) => f.id === null).map((f) => f.message);
  if (whole.length || (!register.rows.length && register.unmeasured.length)) return { reasons: [`the register production-changes cannot be used: ${[...whole, ...register.unmeasured][0]}`] };
  const about = register.rows.filter((r) => lower(r.target) === lower(target));
  if (!about.length) return { reasons: [`no change names ${target}${register.rows.length ? `: those recorded are for ${[...new Set(register.rows.map((r) => String(r.target)))].slice(0, 5).join(', ')}` : ''}`] };
  const at = now.getTime();
  const reasons = [];
  for (const row of about) {
    const [from, to] = [kernel.instant(row.opensAt), kernel.instant(row.closesAt)];
    const twice = register.rows.filter((r) => lower(r.id) === lower(row.id)).length > 1;
    const wrong = register.findings.find((f) => lower(f.id) === lower(row.id) && f.rule !== 'time-over');
    const id = `change ${row.id}`;
    if (twice) reasons.push(`${id} is recorded twice`);
    else if (wrong) reasons.push(`${id} is not whole: ${wrong.field ? `${wrong.field} ` : ''}${wrong.message}`);
    else if (row.state !== MAY_BE_MADE[row.kind]) reasons.push(`${id} is recorded as ${row.state}${row.state === 'asked' ? ': nobody has agreed to it yet' : ''}`);
    else if (!(at >= from)) reasons.push(`the time of ${id} begins at ${row.opensAt}`);
    else if (!(at <= to)) reasons.push(`the time of ${id} ended at ${row.closesAt}`);
    else return { row };
  }
  return { reasons };
}
