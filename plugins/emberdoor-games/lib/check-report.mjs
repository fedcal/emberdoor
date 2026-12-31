/**
 * The report of a check: what is wrong, what could not be measured, what is worth knowing, and how it is printed.
 * Exit 0: every check that ran passed. 1: defects, also when something else was not measured. 2: no defect, and
 * something could not be measured. With both, both lists are printed. No dependencies outside this plugin.
 */
import { printJson } from './printable.mjs';

export const createReport = () => ({ findings: [], unmeasured: [], notes: [] });
export const defect = (report, where, message) => { report.findings.push({ where, message }); };
export const unmeasured = (report, where, message) => { report.unmeasured.push({ where, message }); };
export const note = (report, message) => { report.notes.push(message); };
export const exitCode = (report) => (report.findings.length ? 1 : report.unmeasured.length ? 2 : 0);

/**
 * print(report, { title, json, extra, [limitKey] }) in the words of one plugin. `show` makes a text of the project
 * safe to print, `clean` is said with a 0, and `limitKey` and `limitLabel` name what the check does not cover.
 */
export const printer = ({ show, clean, limitKey, limitLabel }) => (report, options) => {
  const { title, json = false, extra = {}, [limitKey]: limit } = options;
  const code = exitCode(report);
  if (json) {
    process.stdout.write(`${printJson({ code, ...report, ...extra, [limitKey]: limit })}\n`);
    return code;
  }
  const lines = [show(title),
    ...report.findings.map((f) => `  DEFECT      ${show(`${f.where}: ${f.message}`)}`),
    ...report.unmeasured.map((u) => `  UNMEASURED  ${show(`${u.where}: ${u.message}`)}`),
    ...report.notes.map((n) => `  note        ${show(n)}`),
    code === 0 ? `result 0: ${clean}` : `result ${code}: ${report.findings.length} defect(s), ${report.unmeasured.length} item(s) not measured.`,
    `${limitLabel}: ${limit}`];
  process.stdout.write(`${lines.join('\n')}\n`);
  return code;
};
