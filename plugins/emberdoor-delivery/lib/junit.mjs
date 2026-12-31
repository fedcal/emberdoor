/**
 * JUnit XML as counts. A pure function of the text. Node standard library only.
 *
 *   readJunit(text) -> { suites: [{ name, passed, failed, skipped }] } | { problem }
 *
 * JUnit XML has no standard: the builds of three stacks were read for it (test/fixtures/results). What they share is a
 * `testcase` inside a `testsuite`, with `failure`, `error` or `skipped` in it. The test cases are counted, and the
 * numbers that a suite says of itself are only compared: one that announces more tests than it lists was cut short, and
 * one that announces a failure which no test case shows has failed (a class whose set-up broke, for example).
 */
import { walkXml } from './xml.mjs';

const SUITES = ['testsuites', 'testsuite'];
/** `flakyFailure` and `rerunFailure` are not among them: the first is a test that was tried again and passed. */
const RED = ['failure', 'error'];
const count = (v) => (/^\d{1,9}$/.test(v ?? '') ? Number(v) : 0);
const EMPTY = { passed: 0, failed: 0, skipped: 0 };
const total = (s) => s.passed + s.failed + s.skipped;

/** The counts of one suite, once its own numbers were heard as well. */
function settled({ name, said, ...counts }) {
  const announced = count(said.failures) + count(said.errors);
  return { name, ...counts, failed: Math.max(counts.failed, announced), short: count(said.tests) > total(counts) && announced === 0 };
}

export function readJunit(text) {
  const suites = [];
  const open = [];
  let test = null;
  const problem = walkXml(text, {
    open(name, attributes) {
      // Some runners put a test case outside of every suite, straight in the root.
      if (SUITES.includes(name)) open.push({ name: attributes.name ?? '', said: name === 'testsuite' ? attributes : {}, inner: 0, ...EMPTY });
      else if (name === 'testcase' && open.length) test = 'passed';
      else if (test && RED.includes(name)) test = 'failed';
      else if (test === 'passed' && name === 'skipped') test = 'skipped';
    },
    close(name) {
      if (name === 'testcase' && test) { open.at(-1)[test] += 1; test = null; }
      if (!SUITES.includes(name)) return;
      const { inner, ...suite } = open.pop();
      if (open.length) open.at(-1).inner += 1;
      // A suite of suites repeats their numbers, and holds no test of its own.
      if (total(suite) || (!inner && name === 'testsuite')) suites.push(settled(inner ? { ...suite, said: {} } : suite));
    },
  });
  if (problem) return { problem };
  if (!suites.length) return { problem: 'it holds no test' };
  const short = suites.find((s) => s.short);
  if (short) return { problem: 'a suite announces more tests than it lists, so the file is not whole' };
  return { suites: suites.map(({ name, passed, failed, skipped }) => ({ name, passed, failed, skipped })) };
}
