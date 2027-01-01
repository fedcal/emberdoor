/**
 * Reads the text `emberdoor doctor` prints. The command has no JSON output yet, so
 * this is the one place that knows its layout: a four-letter tag, a label, and detail lines indented
 * by nine spaces.
 *
 * The exit code decides; the text only explains. When the two disagree, or a line has a shape this
 * file does not know, the verdict is `unreadable`: a check nobody could read is never shown as passed.
 */
import { FIRST_GOOD } from './emberdoor-version.mjs';
import { visible } from './plain.mjs';

const TAGS = { '  ok  ': 'ok', ' FAIL ': 'fail', ' CNM  ': 'cnm', ' note ': 'note' };
const DETAIL = ' '.repeat(9);
const SUMMARY = /^(?:All checks passed\.|\d+ check\(s\) failed\.|Nothing failed, but \d+ check\(s\) could not measure .*)$/;
const EXPECTED_CODE = { fail: 1, cnm: 2, ok: 0 };
/** The check whose detail is the folder it was looked for in: how the command says which project it examined, also where a file is in its place. */
const STATE_FOLDER = /^\S+ state directory (?:exists$|cannot be used:)/;
/** The exit code is 1 or 2 by the version of the plugin; for a person it is neither a failure nor a doubt. */
const NEW = 'not-set-up';
const VERDICT = { 0: 'passed', 1: 'failed', 2: 'not-measured' };
/**
 * A project that nobody set up yet. Until 0.4.1 the command says it as three failures, of which the folder is the first; after that as
 * one line that could not be measured. The window says it in its own words, with a step that works, so these lines are left out.
 */
const NO_FOLDER = /^\S+ state directory exists$/;
const NOT_SET_UP = /^this project is not set up for \S+ yet$/;
const NO_CONFIG = /^config\.json missing\b/;
const NO_INDEX = /^index not built\b/;
/** Until 0.4.1: a command that no terminal has, and the way out of a failure under a check that passed. */
const NO_SUCH_COMMAND = /(?:;| —) run `\S+ init`(?: first)?$/;
const WAY_OUT = /; if `node` cannot start, .* to recover$/;

const isNew = ({ status, label }) => (status === 'cnm' && NOT_SET_UP.test(label)) || (status === 'fail' && NO_FOLDER.test(label));
const followsFromNew = (check) => isNew(check) || (check.status === 'fail' && (NO_CONFIG.test(check.label) || NO_INDEX.test(check.label)));
/** 'new' when the project was never set up, 'again' when its configuration is gone, or null. */
function setUpOf(checks) {
  if (checks.some(isNew)) return 'new';
  return checks.some(({ status, label }) => status === 'fail' && NO_CONFIG.test(label)) ? 'again' : null;
}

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
  const stateFolder = found.find((check) => STATE_FOLDER.test(check.label) || isNew(check))?.lines[0] ?? null;
  // Of a result that cannot be read every line stays as it came.
  if (!consistent) return { verdict: 'unreadable', setUp: null, checks, unparsed, stateFolder };
  const setUp = setUpOf(checks);
  const rest = (setUp === 'new' ? checks.filter((check) => !followsFromNew(check)) : checks).map(({ status, label, detail }) => ({
    status, label: label.replace(NO_SUCH_COMMAND, ''), detail: status === 'ok' ? detail.replace(WAY_OUT, '') : detail,
  }));
  const isOnlyNew = setUp === 'new' && !rest.some(({ status }) => status === 'fail');
  return { verdict: isOnlyNew ? NEW : VERDICT[code], setUp, checks: rest, unparsed, stateFolder };
}

/** The sentence that sums up a run, as `[key, values]`. */
export function doctorSummary({ verdict, reason, examined }) {
  const said = verdict === 'not-run' ? `doctor.not-run.${reason}` : `doctor.${verdict}`;
  const elsewhere = examined && !examined.here && [...Object.values(VERDICT), NEW].includes(verdict);
  return [elsewhere ? `${said}.elsewhere` : said, { version: FIRST_GOOD, folder: examined?.folder ?? '' }];
}
