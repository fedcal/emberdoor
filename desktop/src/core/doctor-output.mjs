/**
 * Reads the text `foundry doctor` prints. The command has no JSON output yet (REQ-DESK-013), so
 * this is the one place that knows its layout: a four-letter tag, a label, and detail lines indented
 * by nine spaces.
 *
 * The exit code decides; the text only explains. When the two disagree, or a line has a shape this
 * file does not know, the verdict is `unreadable`: a check nobody could read is never shown as passed.
 */
import { FIRST_GOOD } from './foundry-version.mjs';
import { visible } from './plain.mjs';

const TAGS = { '  ok  ': 'ok', ' FAIL ': 'fail', ' CNM  ': 'cnm', ' note ': 'note' };
const DETAIL = ' '.repeat(9);
const SUMMARY = /^(?:All checks passed\.|\d+ check\(s\) failed\.|Nothing failed, but \d+ check\(s\) could not measure .*)$/;
const EXPECTED_CODE = { fail: 1, cnm: 2, ok: 0 };
/** The check whose detail is the folder it was looked for in: how the command says which project it examined. */
const STATE_FOLDER = /^\S+ state directory exists$/;
const VERDICT = { 0: 'passed', 1: 'failed', 2: 'not-measured' };

export function parseDoctor({ stdout, code }) {
  const found = [];
  const unparsed = [];
  for (const line of String(stdout).split(/\r?\n/)) {
    const status = TAGS[line.slice(0, 6)];
    if (status && line[6] === ' ') found.push({ status, label: line.slice(7).trim(), lines: [] });
    else if (found.length > 0 && line.startsWith(DETAIL)) found.at(-1).lines.push(line.slice(DETAIL.length));
    else if (line.trim() && !SUMMARY.test(line)) unparsed.push(visible(line));
  }
  const checks = found.map(({ status, label, lines }) => ({ status, label: visible(label), detail: lines.filter(Boolean).map(visible).join('\n') }));
  const worst = ['fail', 'cnm', 'ok'].find((s) => checks.some((c) => c.status === s));
  const consistent = worst !== undefined && EXPECTED_CODE[worst] === code && unparsed.length === 0;
  return { verdict: consistent ? VERDICT[code] : 'unreadable', checks, unparsed, stateFolder: found.find(({ label }) => STATE_FOLDER.test(label))?.lines[0] ?? null };
}

/** The sentence that sums up a run, as `[key, values]`. */
export function doctorSummary({ verdict, reason, examined }) {
  const said = verdict === 'not-run' ? `doctor.not-run.${reason}` : `doctor.${verdict}`;
  const elsewhere = examined && !examined.here && Object.values(VERDICT).includes(verdict);
  return [elsewhere ? `${said}.elsewhere` : said, { version: FIRST_GOOD, folder: examined?.folder ?? '' }];
}
