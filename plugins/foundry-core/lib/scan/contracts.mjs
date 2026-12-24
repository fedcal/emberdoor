/** `review.v1` and `check-result.v1` built from a report. */

export function toReview(report) {
  const listed = report.findings.filter((f) => ['violation', 'advisory', 'review'].includes(f.status));
  const verdict = report.exitCode ? 'block' : listed.length ? 'pass-with-comments' : 'pass';
  const answer = report.exitCode === 1 ? 'No: findings at or above the threshold.'
    : report.exitCode === 2 ? 'Not established: part of the surface could not be measured.'
      : 'No finding at or above the threshold in what was read.';
  return {
    schema: 'review.v1',
    producedBy: 'foundry-scan',
    target: report.mode === 'path' ? 'a directory not yet installed' : `agent configuration, scope ${report.scope}`,
    dimension: 'agent-surface',
    verdict,
    findings: listed.map((f) => f.finding),
    metrics: { ...report.counts, couldNotMeasure: report.couldNotMeasure.length },
    summary: `Safe to leave an autonomous agent running? ${answer}`,
  };
}

export function toCheckResult(report, { argv, startedAt, finishedAt }) {
  const code = report.exitCode;
  return {
    schema: 'check-result.v1',
    producedBy: 'foundry-scan',
    checkId: 'agent-surface-scan',
    plugin: 'foundry-core',
    kind: 'script',
    target: 'bin/foundry.mjs',
    args: argv,
    status: code === 0 ? 'pass' : code === 1 ? 'fail' : 'could-not-measure',
    exitCode: code,
    reason: code === 2 ? 'exit-2' : null,
    evidence: [{ kind: 'measurement', ref: 'counts', excerpt: JSON.stringify(report.counts).slice(0, 600) }],
    startedAt: startedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
    durationMs: finishedAt - startedAt,
    tool: report.tool,
  };
}
