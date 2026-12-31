/**
 * What the desktop application starts, read from its source (ROADMAP M89). A program is started by `child_process`, or
 * by one of the app's own functions that end there; it is named by a word given to one of the app's finders, or by the
 * value given as the file to start. What is not a listed name or a listed value is a program nobody wrote down.
 *
 *   startsIn(text)   { loads, names, values, held }: whether it loads child_process, the names, the values, and the
 *                    variables given to a finder in place of a name
 */
import { loads } from './connections.mjs';

const ARGUMENT = String.raw`\(\s*((?:[^,()]|\((?:[^()]|\([^()]*\))*\))+)`;
/** `run` is also the name of functions that take no program: it counts where it comes from the app's starters. */
const FROM_STARTERS = /import \{([^}]*)\} from '[^']*\/(?:run|program)\.mjs'/g;
const ALWAYS = ['machine\\.run', 'startProgram', 'startToEnd', 'runToEnd'];
const OF_NODE = ['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork'];
const FINDERS = /\b(?:ownProgram|ownWriter|find)\(\s*(['"`])([\w.-]+)\1/g;
const FOUND_IN = /\bfindProgram\(\s*\[([^\]]*)\]/g;
/** A finder that is called, not defined, with something else than a word. */
const HELD = /(?<!function )\b(?:ownProgram|ownWriter)\(\s*([A-Za-z_$][\w$.]*)|(?<!function )\bfindProgram\(\s*(\[[^\]]*\]|[A-Za-z_$][\w$.]*)/g;
const heldIn = (words) => (words.replace(/(['"])[^'"]*\1/g, '').replace(/\bmachine\.platform\b/g, '').match(/[A-Za-z_][\w]*/g) ?? []).filter((w) => w !== 'exe');
/** `import * as r from './run.mjs'` */
const AS_ONE = /import \* as (\w+) from '[^']*\/(?:run|program)\.mjs'/g;
const CHECKED = /\bprogram: (['"`])([\w.-]+)\1, args:/g;
const bare = (name) => name.replace(/\.(?:exe|cmd)$/i, '');
const code = (text) => text.split('\n').filter((l) => !/^\s*(?:\*|\/\/|\/\*)/.test(l)).join('\n');

export function startsIn(source) {
  const text = code(source);
  const imported = [...text.matchAll(FROM_STARTERS)].flatMap((m) => m[1].split(',').map((n) => n.trim().split(' as ').pop())).filter((n) => /^(?:run|runProgram|spawnAlone)$/.test(n));
  const own = loads(source, 'child_process');
  const functions = [...ALWAYS, ...imported, ...[...text.matchAll(AS_ONE)].map((m) => `${m[1]}\\.(?:run|runProgram|spawnAlone)`), ...(own ? [...OF_NODE, 'spawnAlone'] : []), ...(/\bstart = spawnAlone\b/.test(text) ? ['start'] : []), ...(/\brun = (?:runProgram|run)\b|\{[^}]*\brun\b[^}]*\}\) \{/.test(text) ? ['run'] : [])];
  const calls = new RegExp(String.raw`(?<![\w.]|function )(?:${[...new Set(functions)].join('|')})${ARGUMENT}`, 'g');
  const names = [
    ...[...text.matchAll(FINDERS)].map((m) => m[2]),
    ...[...text.matchAll(FOUND_IN)].flatMap((m) => [...m[1].matchAll(/(['"])([\w.-]+)\1/g)].map((x) => x[2]).filter((n) => n !== 'win32')),
    ...[...text.matchAll(CHECKED)].map((m) => m[2]),
  ].map(bare);
  const held = [...new Set([...text.matchAll(HELD)].flatMap((m) => heldIn(m[1] ?? m[2])))].sort();
  return { loads: own, held, names: [...new Set(names)].sort(), values: [...new Set([...text.matchAll(calls)].map((m) => m[1].trim()))].sort() };
}
