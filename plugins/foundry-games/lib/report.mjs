// The answer of both checks of this plugin. Node standard library only.
// 0: what was checked is clean. 1: defects. 2: something could not be measured.
// 2 wins over 1, as in the kernel's register engine; the defects found are still printed.

export const createReport = () => ({ findings: [], unmeasured: [], notes: [] });
export const defect = (report, where, message) => { report.findings.push({ where, message }); };
export const unmeasured = (report, where, message) => { report.unmeasured.push({ where, message }); };
export const note = (report, message) => { report.notes.push(message); };
export const exitCode = (report) => (report.unmeasured.length ? 2 : report.findings.length ? 1 : 0);

/** Names and values come from the project: none may add a line, or redraw one, in what a person reads. */
const oneLine = (s) => s.replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, ' ');

export function print(report, { title, notLookedAt, json = false, extra = {} }) {
  const code = exitCode(report);
  if (json) {
    process.stdout.write(`${JSON.stringify({ code, ...report, ...extra, notLookedAt }, null, 2)}\n`);
    return code;
  }
  const lines = [title];
  for (const f of report.findings) lines.push(`  DEFECT      ${f.where}: ${f.message}`);
  for (const u of report.unmeasured) lines.push(`  UNMEASURED  ${u.where}: ${u.message}`);
  for (const n of report.notes) lines.push(`  note        ${n}`);
  lines.push(code === 0 ? 'result 0: what was checked is clean.'
    : `result ${code}: ${report.findings.length} defect(s), ${report.unmeasured.length} item(s) not measured.`);
  lines.push(`Not looked at: ${notLookedAt}`);
  process.stdout.write(`${lines.map(oneLine).join('\n')}\n`);
  return code;
}
