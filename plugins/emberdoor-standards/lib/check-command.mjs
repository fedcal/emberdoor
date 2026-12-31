/**
 * What the checks of this plugin share as commands: arguments, output, and the exit code.
 * 0 clean, 1 violated, 2 could not measure. 2 wins over 1, and an error nobody expected is 2: a crash of
 * node ends with 1, which would read as "violated". Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { clean } from './printable.mjs';

const SHOWN = 40;

/**
 * { root, allow, json, paths, problems }. `allow` holds what the person accepts as not read. `values` names more
 * options with a value: --only x becomes `only: 'x'`. `flags` names options without one: --check becomes `check: true`.
 */
export function readArgs(argv, { allow: canAllow = [], values = [], flags = [] } = {}) {
  const out = { root: process.cwd(), allow: [], json: false, paths: [], problems: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--json') out.json = true;
    else if (a === '--root' && argv[i + 1] !== undefined) out.root = argv[(i += 1)];
    else if (flags.includes(a)) out[a.slice(2)] = true;
    else if (values.includes(a) && argv[i + 1] !== undefined) out[a.slice(2)] = argv[(i += 1)];
    else if (a === '--allow' && canAllow.length && argv[i + 1] !== undefined) out.allow.push(...argv[(i += 1)].split(','));
    else if (a.startsWith('-')) out.problems.push(`unknown argument ${a}, or it needs a value`);
    else out.paths.push(a);
  }
  for (const c of out.allow) if (!canAllow.includes(c)) out.problems.push(`--allow takes ${canAllow.join(', ')}, not "${c}"`);
  try { out.root = fs.realpathSync.native(out.root); } catch { out.root = path.resolve(out.root); }
  return out;
}

export const codeOf = ({ findings, unmeasured }) => (unmeasured.length ? 2 : findings.length ? 1 : 0);

/** Control and direction characters as JSON escapes: a name stays true and cannot redraw the terminal. */
const UNSAFE = /(?!\n)[\p{Cc}\p{Cf}\p{Cs}\u2028\u2029]/gu;
const inJson = (v) => JSON.stringify(v, null, 2).replace(UNSAFE, (c) => c.split('').map((u) => `\\u${u.charCodeAt(0).toString(16).padStart(4, '0')}`).join(''));

/** Prints a result and returns its exit code. `say` turns one finding into a line; `last` is the summary. */
export function report(result, { json, say, last }) {
  const code = codeOf(result);
  if (json) { console.log(inJson({ code, ...result })); return code; }
  const { findings, unmeasured, boundary } = result;
  console.log([
    ...findings.map(say),
    ...unmeasured.slice(0, SHOWN).map((u) => `could not measure: ${u}`),
    ...(unmeasured.length > SHOWN ? [`could not measure: ${unmeasured.length - SHOWN} more, --json names them all`] : []),
    `Boundary: ${boundary}`,
    last,
  ].map(clean).join('\n'));
  return code;
}

/** Runs a check as a program. `main` returns the exit code, or a promise of it. */
export function runCommand(main) {
  const failed = (e) => {
    try { fs.writeSync(2, `could not measure: ${clean(e?.message ?? e)}\n`); } catch { /* nobody listens */ }
    process.exit(2);
  };
  process.on('uncaughtException', failed);
  process.on('unhandledRejection', failed);
  try { Promise.resolve(main(process.argv.slice(2))).then((code) => { process.exitCode = code; }, failed); } catch (e) { failed(e); }
}
