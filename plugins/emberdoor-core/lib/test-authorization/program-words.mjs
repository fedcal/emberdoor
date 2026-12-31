/**
 * The words after a listed program, read by its description in data/active-test-programs.json.
 *
 *   targetsOf(spec, args)            { targets }, { problem } or { harmless: true }
 *   shownRun(spec, args, mask)       the command as a record may keep it: no value that may be a secret. `args` null: only the name
 *   withoutQuery(target)             a web address without what may hold a key: user name, query and fragment
 *   maskAddress(word)                the same address with the names of its query, and *** for each value
 */
const MASK = '***';

/**
 * Which list of the program an option stands in, and the value it carries itself: "--url=x", or "-ux" for an option of one
 * letter. A value of null is the next word. An option in no list has `list: null`: nobody read what it may name.
 */
function optionOf(spec, arg) {
  const same = spec.dashes === 'either' ? (text) => text.replace(/^--?/, '-') : (text) => text;
  const word = same(arg);
  const inList = (list, test) => spec[list].map(same).find(test);
  for (const list of ['from', 'to', 'takes', 'alone']) if (inList(list, (o) => o === word)) return { list, value: null };
  for (const list of ['from', 'to', 'takes']) {
    const joined = inList(list, (o) => word.startsWith(`${o}=`));
    if (joined) return { list, value: word.slice(joined.length + 1) };
  }
  if (arg.startsWith('--')) return { list: null, value: null };
  const stuck = inList('glued', (o) => word.startsWith(o));
  // Where one dash is as good as two, "-proxies=…" begins like "-p80": there only ports, numbers and their signs are a glued value.
  if (stuck && (spec.dashes !== 'either' || /^(?:[\d,[\]-]|[TUSPY]:)*$/.test(word.slice(stuck.length)))) return { list: 'takes', value: '' };
  for (const list of ['from', 'to']) {
    const glued = inList(list, (o) => /^-[A-Za-z]{1,2}$/.test(o) && word.startsWith(o));
    if (glued) return { list, value: word.slice(glued.length) };
  }
  return { list: null, value: null };
}

/** The scripts a program would load, or why they are refused. Each one does what its own kind of test does. */
function scriptsOf({ name, scripts, dashes }, arg, next) {
  if (!scripts) return null;
  const [option, ...joined] = arg.split('=');
  if (option !== scripts.option && !(dashes === 'either' && `-${option}` === scripts.option)) return null;
  const asked = (joined.length ? joined.join('=') : next ?? '').split(',');
  const other = asked.find((s) => !scripts.harmless.includes(s.trim()));
  return { own: joined.length > 0, problem: other === undefined ? null : `the script ${JSON.stringify(other)} of ${name} is not one of those known to do no more than look: ${scripts.harmless.join(', ')}` };
}

/** Words that only ask a program about itself, when they are all it is given ("-h" with a value is the host of nikto). */
const ABOUT_ITSELF = /^(--?help|--?version|-hh?|-V|-Version|-Help)$/;
const NAMES_A_SYSTEM = /:\/\/|\d+\.\d+\.\d+\.\d+/;
/** The systems a value names: `target=192.0.2.5`, `http://…/t.yaml`. They count as targets, whatever the option is for. */
const systemsIn = (value) => value.match(/[a-z][a-z0-9+.-]*:\/\/[^\s"',]+|\d+\.\d+\.\d+\.\d+(?:\/\d+)?/gi) ?? [];
/** A header, a cookie or the name of the browser is a text for the system under test. */
const TEXT_FOR_THE_TARGET = /^--?(?:H|headers?|cookies?|b|A|a|ua|user-?agent|referer)$/i;

/** Another program with the same name: Ory Hydra is a login server, and its first word is a command of its own. */
const isAnother = ({ another }, args) => Boolean(another) && another.first.includes(args[0]) && !args.some((a) => another.unless.some((o) => a.startsWith(o)));

/** Templates or tags that do more than look ask for another kind of permission. */
function heavierKind({ heavier, dashes }, arg, next) {
  if (!heavier) return null;
  const [option, ...joined] = arg.split('=');
  const names = (list) => list.some((o) => o === option || (dashes === 'either' && `-${o}` === option));
  if (names(heavier.always)) return heavier.as;
  if (!names(heavier.tags)) return null;
  return (joined.length ? joined.join('=') : next ?? '').split(',').every((t) => heavier.harmless.includes(t.trim())) ? null : heavier.as;
}

/** The targets among the words after a program, by the description of that program. */
export function targetsOf(spec, args) {
  if (isAnother(spec, args)) return { harmless: true };
  if (args.length === 1 && (spec.reads === 'never' ? /^--(help|version)$/ : ABOUT_ITSELF).test(args[0])) return { harmless: true };
  if (spec.reads === 'none') return { targets: [] };
  if (spec.reads === 'never') return { problem: `the targets of ${spec.name} cannot be read from its command line` };
  const [words, targets] = [[], []];
  const named = [];
  let category;
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (!arg.startsWith('-')) { words.push(arg); continue; }
    const scripts = scriptsOf(spec, arg, args[i + 1]);
    if (scripts?.problem) return { problem: scripts.problem };
    if (scripts) { i += scripts.own ? 0 : 1; continue; }
    const { list, value } = optionOf(spec, arg);
    if (list === null) return { problem: `${spec.name} has an option this gate does not know, ${arg.replace(/=.*$/s, '').slice(0, 40)}: it may name another system` };
    if (list === 'from') return { problem: `${spec.name} takes its targets from ${arg}, which is not read here: write them in the command` };
    category ??= heavierKind(spec, arg, args[i + 1]) ?? undefined;
    if (list !== 'alone' && value === null) i += 1;
    if (list === 'takes' && !TEXT_FOR_THE_TARGET.test(arg.replace(/=.*$/s, ''))) named.push(...systemsIn(value === null ? args[i] ?? '' : value || arg));
    if (list === 'to') targets.push(value ?? args[i] ?? '');
  }
  const left = words[0] !== undefined && spec.skip.includes(words[0]) ? words.slice(1) : words;
  const beyond = spec.reads === 'first' ? left.slice(1).find((w) => NAMES_A_SYSTEM.test(w) || /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(w)) : undefined;
  if (beyond !== undefined) return { problem: `${JSON.stringify(beyond.slice(0, 80))} may be a second target of ${spec.name}` };
  if (spec.reads === 'words') targets.push(...left);
  else if (spec.reads === 'first') targets.push(...left.slice(0, 1));
  else if (left.length) return { problem: `${JSON.stringify(left[0])} may be a target of ${spec.name} or not: write each option with its value as one word` };
  // One word may hold several targets with commas between them.
  return targets.length ? { targets: [...targets.flatMap((t) => t.split(',')), ...named].map(systemOf), ...(category ? { category } : {}) } : { problem: `no target of ${spec.name} is written in the command` };
}
/** "ssh://192.0.2.3:22" is about the machine 192.0.2.3. A web address stays as it is, with its path. */
const systemOf = (text) => (/^[a-z][a-z0-9+.-]*:\/\//i.test(text) && !/^https?:/i.test(text) ? text.replace(/^[^:]+:\/\//, '').replace(/[:/].*$/, '') : text);

const WEB = /^https?:\/\//i;
export const withoutQuery = (target) => (WEB.test(target) ? target.replace(/^([a-z]+:\/\/)[^/?#]*@/i, '$1').replace(/[?#].*$/s, '') : target);
export const maskAddress = (word) => word.replace(/^(.*?:\/\/)[^/?#\s]*@/, `$1${MASK}@`)
  .replace(/^([^?#]*:\/\/[^?#]*)\?([^#]*)/, (all, start, query) => `${start}?${query.split('&').map((q) => (q.includes('=') ? `${q.slice(0, q.indexOf('='))}=${MASK}` : MASK)).join('&')}`).replace(/(:\/\/[^#]*)#.*$/s, `$1#${MASK}`);
/** A hash is what a password program is given to work on, and it is as good as the password. */
const HASH = /[0-9a-f]{16,}|\$\w{1,10}\$\S+/gi;

export function shownRun(spec, args, mask = (t) => t) {
  if (args === null || spec.reads === 'never') return `${spec.name} (${MASK}: which of its words hold a secret is not known here)`;
  const out = [spec.name];
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    const [name] = /^--?[A-Za-z][\w-]*/.exec(arg) ?? [null];
    if (name === null) { out.push(spec.reads === 'none' ? arg.replace(HASH, MASK) : maskAddress(arg)); continue; }
    const isScript = scriptsOf(spec, arg, args[i + 1]);
    const { list, value } = isScript ? { list: 'takes', value: isScript.own ? '' : null } : optionOf(spec, arg);
    const ofNext = list !== 'alone' && (list === null ? !arg.includes('=') : value === null);
    const option = [...spec.secret].sort((a, b) => b.length - a.length).find((o) => (list === 'takes' || spec.reads === 'none') && (arg === o || arg.startsWith(`${o}=`) || (spec.dashes === 'either' && (arg === `-${o}` || arg.startsWith(`-${o}=`))) || (spec.glued.includes(o) && arg.startsWith(o))));
    const hidden = option !== undefined || (list === null && spec.reads !== 'none');
    if (!hidden) { out.push(maskAddress(arg)); if (ofNext && list !== null && args[i + 1] !== undefined) { i += 1; out.push(maskAddress(args[i])); } continue; }
    // An option of one letter may have its value glued to it; of an unknown one nobody can say where the name ends.
    if (arg.includes('=')) out.push(`${arg.slice(0, arg.indexOf('='))}=${MASK}`);
    else if (list === null) out.push(arg.startsWith('--') || spec.dashes === 'either' ? arg : `${arg.slice(0, 2)}${arg.length > 2 ? MASK : ''}`);
    else out.push(value === null ? arg : `${option}${MASK}`);
    if (ofNext && args[i + 1] !== undefined && !/^-[A-Za-z-]/.test(args[i + 1])) { i += 1; out.push(MASK); }
  }
  return mask(out.join(' '), 1000);
}
