/** `review.v1` and `check-result.v1` built from a report. */

/** What a clean run says, and no more. */
const clean = (report) => `No known pattern found at or above the threshold; ${report.ledger.judged} judged, ${report.ledger.notJudged} not judged. No rule covers ${report.notCovered.join('; ')}.`;

export function toReview(report) {
  const listed = report.findings.filter((f) => ['violation', 'advisory', 'review'].includes(f.status));
  // `pass` would say more than the scan establishes, so a clean run is passed with its comment.
  const verdict = report.exitCode ? 'block' : 'pass-with-comments';
  const answer = report.exitCode === 1 ? 'No: findings at or above the threshold.'
    : report.exitCode === 2 ? 'Not established: part of the surface could not be measured.'
      : clean(report);
  return {
    schema: 'review.v1',
    producedBy: 'emberdoor-scan',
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
    producedBy: 'emberdoor-scan',
    checkId: 'agent-surface-scan',
    plugin: 'emberdoor-core',
    kind: 'script',
    target: 'bin/emberdoor.mjs',
    args: argv,
    status: code === 0 ? 'pass' : code === 1 ? 'fail' : 'could-not-measure',
    exitCode: code,
    reason: code === 2 ? 'exit-2' : null,
    evidence: [
      { kind: 'measurement', ref: 'counts', excerpt: JSON.stringify(report.counts).slice(0, 600) },
      ...(code === 0 ? [{ kind: 'measurement', ref: 'meaning-of-pass', excerpt: clean(report).slice(0, 600) }] : []),
    ],
    startedAt: startedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
    durationMs: finishedAt - startedAt,
    tool: report.tool,
  };
}
