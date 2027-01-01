#!/usr/bin/env node
/**
 * call-rules-check: does each rule of the call have its words, its page and a day to read it again?
 *
 *   node call-rules-check.mjs [--root <dir>] [--on YYYY-MM-DD] [--json]
 *
 * Reads the register grant-call-rules. No programme ships with this plugin: each rule is copied from the
 * call. It never says that a project or a cost is eligible.
 *
 * EXIT CODES: 0 every rule is complete · 1 findings (also a source past its day) · 2 no rules to read.
 * 1 wins over 2. Node >= 22, standard library and the kernel.
 */
import { openQuestions, ruleFindings } from '../lib/grants.mjs';
import { compare, run } from '../lib/ledger-command.mjs';
import { openRegisters } from '../lib/ledger.mjs';

run({
  usage: 'call-rules-check.mjs [--root <dir>] [--on YYYY-MM-DD] [--json]',
  boundary: 'This does not say that you read every rule of the call, or that a project is eligible.',
  work: ({ root, on }) => {
    const got = openRegisters(root, ['grant-call-rules'], on);
    return compare(got, () => ({ findings: ruleFindings(got.rows['grant-call-rules']), notes: openQuestions(got.rows['grant-call-rules']) }));
  },
});
