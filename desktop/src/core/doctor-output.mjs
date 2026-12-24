/**
 * Reads the text `foundry doctor` prints. The command has no JSON output yet (REQ-DESK-013), so
 * this is the one place that knows its layout: a four-letter tag, a label, and detail lines indented
 * by nine spaces.
 *
 * The exit code decides; the text only explains. When the two disagree, or a line has a shape this
 * file does not know, the verdict is `unreadable`: a check nobody could read is never shown as passed.
 */
import { FIRST_GOOD } from './foundry-version.mjs';

const TAGS = { '  ok  ': 'ok', ' FAIL ': 'fail', ' CNM  ': 'cnm', ' note ': 'note' };
const DETAIL = ' '.repeat(9);
const SUMMARY = /^(?:All checks passed\.|\d+ check\(s\) failed\.|Nothing failed, but \d+ check\(s\) could not measure .*)$/;
const EXPECTED_CODE = { fail: 1, cnm: 2, ok: 0 };
const VERDICT = { 0: 'passed', 1: 'failed', 2: 'not-measured' };

export function parseDoctor({ stdout, code }) {
  const checks = [];
  const unparsed = [];
  for (const line of String(stdout).split(/\r?\n/)) {
    const last = checks.at(-1);
    const status = TAGS[line.slice(0, 6)];
    if (status && line[6] === ' ') checks.push({ status, label: line.slice(7).trim(), detail: '' });
    else if (last && line.startsWith(DETAIL)) checks[checks.length - 1] = { ...last, detail: [last.detail, line.slice(DETAIL.length)].filter(Boolean).join('\n') };
    else if (line.trim() && !SUMMARY.test(line)) unparsed.push(line);
  }
  const worst = ['fail', 'cnm', 'ok'].find((s) => checks.some((c) => c.status === s));
  const consistent = worst !== undefined && EXPECTED_CODE[worst] === code && unparsed.length === 0;
  return { verdict: consistent ? VERDICT[code] : 'unreadable', checks, unparsed };
}

/** The sentence that sums up a run, as `[key, values]`. */
export const doctorSummary = ({ verdict, reason }) => [verdict === 'not-run' ? `doctor.not-run.${reason}` : `doctor.${verdict}`, { version: FIRST_GOOD }];
