/** The text rendering. Every string from scanned content was made inert when it was collected. */

const line = (f) => `  ${f.severity.padEnd(8)} ${f.ruleId}  [${f.layer}] ${f.path}${f.line ? `:${f.line}` : ''}${f.detail ? `  ${f.detail}` : ''}`;

const SECTIONS = [
  ['violation', 'At or above the threshold'], ['review', 'To read (heuristic, never fails the run)'],
  ['advisory', 'Below the threshold'], ['not-running', 'Not running (examples and templates)'],
  ['baselined', 'Baselined'], ['suppressed', 'Suppressed'],
];

/** What narrows the scan, said beside the verdict and not only above it. */
function weakened(report) {
  const rules = report.rules;
  if (!rules) return '';
  const parts = [
    rules.preset !== 'baseline' && rules.preset !== 'strict' ? `preset ${rules.preset}` : null,
    report.failOn !== 'high' ? `fail on ${report.failOn}` : null,
    rules.disabled.length ? `${rules.disabled.length} rule(s) disabled` : null,
    rules.regraded.length ? `${rules.regraded.length} rule(s) regraded` : null,
  ].filter(Boolean);
  if (!parts.length) return '';
  return ` [${parts.join('; ')}${report.decidedBy ? `; from ${report.decidedBy}` : ''}]`;
}

export function toText(report) {
  const out = [`emberdoor scan ${report.tool.version}: ${report.mode === 'path' ? 'a directory' : `scope ${report.scope}`}, fail on ${report.failOn}`];
  if (report.rules) {
    out.push(`rules: preset ${report.rules.preset}, ${report.rules.effective.length} run`);
    for (const d of report.rules.disabled) out.push(`  disabled ${d.rule} until ${d.expires}`);
    for (const r of report.rules.regraded) out.push(`  regraded ${r.rule}: ${r.from} to ${r.to}`);
  }
  for (const [status, title] of SECTIONS) {
    const rows = report.findings.filter((f) => f.status === status);
    if (!rows.length) continue;
    out.push('', `${title} (${rows.length})`);
    for (const f of rows) {
      out.push(line(f));
      if (status === 'violation' || status === 'review') out.push(`           ${f.enables}`);
      if (status === 'violation' && f.acceptance) out.push(`           test data? suppression entry: detector ${f.acceptance.detector}, digest ${f.acceptance.digest}`);
      if (f.suppression) out.push(`           accepted by ${f.suppression.owner} until ${f.suppression.expires}: ${f.suppression.reason}`);
    }
  }
  if (report.couldNotMeasure.length) {
    out.push('', `Could not measure (${report.couldNotMeasure.length})`);
    for (const c of report.couldNotMeasure) out.push(`  [${c.layer}] ${c.path}: ${c.reason}`);
  }
  const absent = report.layers.filter((l) => l.status === 'absent');
  if (absent.length) out.push('', `Layers not present: ${absent.map((l) => l.layer).join(', ')}`);
  if (report.defences.length) out.push('', 'Defences seen (they change no severity)', ...report.defences.map((d) => `  ${d}`));
  if (report.notes.length) out.push('', 'Notes', ...report.notes.map((n) => `  ${n}`));
  if (report.ledger) {
    const { judged, notJudged, notRead, notJudgedKinds } = report.ledger;
    const kinds = Object.entries(notJudgedKinds).map(([k, n]) => `${k} ${n}`).join(', ');
    out.push('', `Files and references: ${judged} judged, ${notJudged} not judged, ${notRead} not read${kinds ? ` (not judged: ${kinds})` : ''}`);
    out.push('No rule covers:', ...report.notCovered.map((k) => `  ${k}`));
  }
  const words = report.verdict === 'no-known-pattern' ? 'no known pattern found, which does not say the tree is safe' : report.verdict;
  out.push('', `verdict: ${words} (exit ${report.exitCode})${weakened(report)}`);
  return `${out.join('\n')}\n`;
}
