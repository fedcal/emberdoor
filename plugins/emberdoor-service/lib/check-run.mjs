/**
 * The frame of a check over registers: read the words of the command, find the kernel and the project, print, answer 0, 1 or 2.
 *
 *   checkScript({ usage, boundary, values, flags, modules }, body)   the run() of a script
 *   body({ args, root, kernel, now, read })                          { findings, unmeasured, lines, extra }
 *   startCheck(run, argv)                                            the exit code of the process
 */
import { codeOf, findingLine, options, plain, rootOf } from './cli.mjs';
import { loadKernel, readRegister } from './kernel.mjs';
import { printJson } from './printable.mjs';

export function checkScript({ usage, boundary, values = [], flags = [] }, body) {
  return async (argv, { now = new Date(), out = console.log, env = process.env, ...rest } = {}) => {
    const args = options(argv, { values: ['root', ...values], flags: ['json', ...flags], usage });
    const root = args.error ? args : rootOf(args);
    const kernel = root.error ? root : await loadKernel({ env });
    const result = kernel.error ? { unmeasured: [kernel.error] }
      : await body({ args, root: root.dir, kernel, now, ...rest, read: (id) => readRegister(kernel, id, { root: root.dir, now }) });
    const { findings = [], unmeasured = [], lines = [], extra = {} } = result;
    const code = codeOf({ findings, unmeasured });
    out(args.json ? printJson({ code, findings, unmeasured, ...extra, boundary })
      : [...lines, ...findings.map(findingLine), ...unmeasured.map((u) => `could not measure: ${u}`), ...(code ? [] : ['Nothing to correct was found.']), boundary].map(plain).join('\n'));
    return code;
  };
}
/** What is wrong in a register, with the name of the register in front of what could not be measured. What a rule misses in a
 * register nobody filled in is said there too: it is no finding of its own. */
const filled = (r) => r.rows.length > 0 || r.emptyBecause !== undefined;
export const wrongIn = (named) => ({
  findings: Object.values(named).filter(filled).flatMap((r) => r.findings),
  unmeasured: Object.entries(named).flatMap(([id, r]) => [...r.unmeasured, ...(filled(r) ? [] : r.findings.map(findingLine))].map((u) => `${id}: ${u}`)),
});
export const startCheck = (run, argv = process.argv.slice(2)) => run(argv).catch((e) => { console.log(`could not measure: ${plain(e.message)}`); return 2; });
