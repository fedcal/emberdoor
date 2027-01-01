/**
 * A check that reads named files, run as a program: its arguments, its answer and its exit code.
 * 1 with at least one finding, also when something else was not measured; 2 with none and something not measured.
 * An argument nobody knows, or a script that stops, is not measured: it is never read as "defects".
 */
import { startedDirectly } from './entry.mjs';
import { visibleLine, printJson } from './printable.mjs';

/** `names`: `x` takes a value (--x <value>), `--x` is a flag, `_` is one bare word. --json and --root are always known. */
export function parseArgs(argv, names = []) {
  const out = { root: process.cwd(), json: false, unknown: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const name = argv[i].startsWith('--') ? argv[i].slice(2) : null;
    if (name === 'json' || (name && names.includes(argv[i]))) out[name] = true;
    else if (['root', ...names].includes(name) && argv[i + 1] !== undefined) out[name] = argv[(i += 1)];
    else if (names.includes('_') && !name && !out._) out._ = argv[i];
    else out.unknown.push(argv[i]);
  }
  return out;
}

/** Prints the answer and gives its exit code. `checked` is a count, and is left out by a check that counts nothing. */
export function finish({ findings, unmeasured, boundary, checked, ...more }, json) {
  const code = findings.length ? 1 : unmeasured.length ? 2 : 0;
  if (json) {
    console.log(printJson({ code, checked, findings, unmeasured, ...more, boundary }));
    return code;
  }
  if (more.document) console.log(printJson(more.document));
  for (const l of more.lines ?? []) console.log(visibleLine(l));
  for (const f of findings) console.log(`finding: ${visibleLine(f)}`);
  for (const u of unmeasured) console.log(`could not measure: ${visibleLine(u)}`);
  console.log(`${checked === undefined ? '' : `${checked} checked, `}${findings.length} finding(s), ${unmeasured.length} not measured`);
  console.log(boundary);
  return code;
}

/** `work(args, out)` fills out.findings, out.unmeasured and out.lines. `start` is what `out` holds before it. */
export function program(moduleUrl, names, boundary, work, start = {}) {
  if (!startedDirectly(moduleUrl)) return;
  const { unknown, ...args } = parseArgs(process.argv.slice(2), names);
  const out = { findings: [], unmeasured: unknown.map((a) => `unknown argument ${a}`), lines: [], ...start };
  try {
    if (!unknown.length) work(args, out);
  } catch (e) {
    out.unmeasured.push(e.message);
  }
  process.exitCode = finish({ ...out, boundary }, args.json);
}
