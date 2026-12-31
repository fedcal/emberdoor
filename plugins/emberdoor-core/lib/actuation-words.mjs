/**
 * Which commands of a line can reach a machine (ROADMAP M132, REQ-CONS-IND-012). Node standard library only.
 *
 *   actuationsIn(text, { declared, own })   every match of every command of the line: [{ id, what, program }]
 *   actuationIn(text, options)              the first one, or null
 *   settingsStartedBy(text)                 the settings whose command an `emberdoor` command of this line starts
 *
 * The patterns are data of the kernel (data/actuation-patterns.json). A program in front of another (`sudo`, `env`,
 * `uv run`, `docker exec`, `ssh`) is read through, because every word of the command is looked at. A variable given a
 * value on the same line is replaced by it. A program whose name is known only when the line runs is matched by the
 * words that follow it, and in a project that declared a machine (`declared`) it is matched in every use.
 */
import fs from 'node:fs';

import { baseName, commandsOf, programAt } from './command-words.mjs';
import { step } from './judge-budget.mjs';

const FILE = new URL('../data/actuation-patterns.json', import.meta.url);
let loaded;
export const actuationPatterns = () => (loaded ??= JSON.parse(fs.readFileSync(FILE, 'utf8')));

/** Programs whose words are text about a command, not a command, and the words with which they do start one. */
const NONE = [];
const ONLY_NAMES = new Map([
  ...['grep', 'egrep', 'fgrep', 'rg', 'ag', 'ack', 'gh', 'glab', 'man', 'tldr', 'which', 'whereis', 'type', 'whatis', 'apropos', 'cat', 'less', 'more', 'head', 'tail', 'ls', 'sed', 'awk', 'wc', 'pip', 'pip3', 'brew', 'apt', 'apt-get', 'dnf', 'pacman', 'npm-search', 'emberdoor', 'code', 'vim', 'nano', 'echo', 'printf'].map((n) => [n, NONE]),
  ['git', ['bisect', 'foreach', '--exec', '-x']], ['find', ['-exec', '-execdir', '-ok', '-okdir']], ['fd', ['-x', '-X', '--exec', '--exec-batch']],
  ['uv', ['run', 'x']], ['pipx', ['run']], ['snap', ['run']],
]);
const onlyNames = (name, rest) => ONLY_NAMES.has(name) && !rest.some((w) => ONLY_NAMES.get(name).includes(w));

const HELP = ['--help', '--version'];
/** Programs that print their help wherever the word stands. For the others it counts only as the one word there is. */
const HELP_ANYWHERE = new Set(['esptool', 'esptool.py', 'idf.py', 'espflash', 'cargo-espflash', 'probe-rs', 'cargo-flash', 'cargo-embed', 'cargo', 'arduino-cli', 'pio', 'platformio', 'west', 'pyocd', 'ros2', 'roslaunch', 'rostopic', 'rosservice', 'make', 'gmake', 'npm', 'picotool', 'tinygo', 'esphome']);
const HELP_COMMAND = new Set(['west', 'arduino-cli', 'espflash', 'probe-rs', 'cargo', 'picotool', 'npm', 'pnpm', 'yarn', 'tinygo']);
const DRY_RUN = new Set(['make', 'gmake', 'just', 'arduino-cli']);
/** Does the program only print with these words? What follows `--`, and what `ros2 run` is given, is for another program. */
function onlyPrints(program, all) {
  const rest = all.includes('--') ? all.slice(0, all.indexOf('--')) : all;
  if (all.length === 1 && [...HELP, '-h'].includes(all[0])) return true;
  if (HELP_COMMAND.has(program) && rest[0] === 'help') return true;
  if (DRY_RUN.has(program) && rest.includes('--dry-run')) return true;
  if (!HELP_ANYWHERE.has(program)) return false;
  const verb = program === 'ros2' ? rest.find((w) => !w.startsWith('-')) : null;
  if (verb === 'run') return false;
  return rest.some((w) => HELP.includes(w)) || rest.at(-1) === '-h' || (verb === 'launch' && rest.some((w) => ['--show-args', '-s'].includes(w)));
}
const matches = (need, word) => (need === '*' ? true : need.endsWith('*') ? word.startsWith(need.slice(0, -1)) : word === need);

const byProgram = (families) => { const out = new Map(); for (const f of families) for (const p of f.programs) out.set(p, [...(out.get(p) ?? []), f]); return out; };
/** The families that count here, by the name of their programs. Made once for each of the two answers. */
const ready = new Map();
function familiesFor(declared) {
  if (!ready.has(declared)) ready.set(declared, byProgram(actuationPatterns().families.filter((f) => declared || !f.declared)));
  return ready.get(declared);
}

function inWords(words, families) {
  const found = new Map();
  /** The last word that belongs to a family's commands: it counts for each program in front of it. */
  const last = new Map();
  const lastOf = (f) => {
    if (!last.has(f)) { step(words.length * f.needs.length); last.set(f, words.findLastIndex((w) => f.needs.some((n) => matches(n, w.text)))); }
    return last.get(f);
  };
  words.forEach((w, i) => {
    if (w.quoted && /\s/.test(w.text)) return;
    const name = baseName(w.text);
    const hit = families.get(name)?.find((f) => !f.needs || lastOf(f) > i);
    if (!hit || found.has(hit.id)) return;
    step(words.length - i);
    if (!onlyPrints(name, words.slice(i + 1).map((x) => x.text))) found.set(hit.id, { id: hit.id, what: hit.what, program: name });
  });
  return [...found.values()];
}

function ownIn(words, own) {
  if (!own.length) return null;
  step(words.length * own.length);
  const text = ` ${words.map((w) => w.text).join(' ')} `;
  const hit = own.find((phrase) => text.includes(` ${phrase.trim()} `) || words.some((w) => baseName(w.text) === phrase.trim().toLowerCase()));
  return hit ? { id: 'own-command', what: 'is on the list of this project (industry.actuationCommands)', program: hit.trim() } : null;
}

const SHELLS = new Set(['bash', 'sh', 'zsh', 'dash', 'ksh']);
const VARIABLE = /^\$(?:\w+|\{[^}]*\})$/;
/** A program, or a whole command, that is known only when the line runs. */
function unknownIn(words, declared, { telling, what }) {
  const name = words[0]?.text ?? '';
  const rest = words.slice(1).map((w) => w.text);
  const open = name !== '' && (/[$`*?[{]/.test(name) || /\s$/.test(name) || !name.trim()) && !/^\[+$/.test(name);
  const known = [name, ...rest].flatMap((w) => w.split(/[{},]/)).some((w) => telling.includes(w));
  const program = baseName(name);
  const handed = declared && ((SHELLS.has(program) && rest.includes('-c') && VARIABLE.test(rest.at(-1))) || (program === 'eval' && rest.some((w) => VARIABLE.test(w))) || (program === 'ssh' && rest.filter((w) => !w.startsWith('-')).length > 1 && VARIABLE.test(rest.at(-1))));
  return (open && (declared || known)) || handed ? { id: 'unknown-program', what, program: (handed ? rest.at(-1) : name).trim() || 'a program named by another command' } : null;
}

const COPIES = new Set(['cp', 'mv', 'rsync', 'install', 'ditto', 'dd', 'tee', 'copy', 'xcopy']);
export function actuationsIn(text, { declared = false, own = [] } = {}) {
  const { devices, openers, copies, unknown } = actuationPatterns();
  const active = familiesFor(declared);
  const device = new RegExp(devices.pattern);
  const opened = new RegExp(openers.pattern);
  const mounted = new RegExp(copies.pattern);
  const toDevice = (file) => (device.test(file) ? { id: devices.id, what: devices.what, program: file } : null);
  const toDrive = (list) => (list.some((w) => /\.uf2$/i.test(w)) && list.some((w) => mounted.test(w)) ? { id: copies.id, what: copies.what, program: list.find((w) => /\.uf2$/i.test(w)) } : null);
  return commandsOf(text).flatMap(({ words: all, writes }) => {
    step(all.length + writes.length);
    const words = all.slice(programAt(all));
    const texts = words.map((w) => w.text);
    const program = baseName(texts[0] ?? '');
    const written = [...writes.map(toDevice), toDrive(writes.length || COPIES.has(program) ? [...writes, ...texts.slice(1)] : [])];
    if (!words.length || onlyNames(program, texts.slice(1))) return written.filter(Boolean);
    const named = ['tee', 'dd', 'cp', 'mv', 'install', 'truncate'].includes(program) ? texts.slice(1).map((w) => toDevice(w.replace(/^of=/, ''))) : [];
    const opens = words.findIndex((w) => openers.programs.includes(baseName(w.text)));
    const port = opens !== -1 && texts.slice(opens + 1).some((w) => opened.test(w)) ? { id: openers.id, what: openers.what, program: baseName(texts[opens]) } : null;
    return [...written, ...named, port, ownIn(words, own), ...inWords(words, active), unknownIn(words, declared, unknown)].filter(Boolean);
  });
}
export const actuationIn = (text, options) => actuationsIn(text, options)[0] ?? null;

/** [{ command, setting }]: `emberdoor robotics simulate` starts the command of robotics.simulation.command, and so on. */
export function settingsStartedBy(text) {
  return commandsOf(text).flatMap(({ words }) => {
    step(words.length);
    const first = baseName(words[programAt(words)]?.text ?? '');
    const at = words.findIndex((w) => /^emberdoor(?:\.mjs)?$/.test(baseName(w.text)));
    const rest = at === -1 || (first !== 'emberdoor' && ONLY_NAMES.has(first)) ? [] : words.slice(at + 1).map((w) => w.text).filter((w) => !w.startsWith('-'));
    return actuationPatterns().starts.filter((s) => s.command.split(' ').every((w, i) => rest[i] === w));
  });
}
