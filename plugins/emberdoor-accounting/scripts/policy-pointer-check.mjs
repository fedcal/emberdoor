#!/usr/bin/env node
/**
 * policy-pointer-check: does each accounting choice point to a paragraph, without copying the standard?
 *
 *   node policy-pointer-check.mjs [--root <dir>] [--on YYYY-MM-DD] [--json]
 *
 * Reads the register accounting-policies. A choice with no framework, paragraph or dated source is a
 * finding, and so is a quotation of more than 25 words.
 *
 * EXIT CODES: 0 every choice has its pointer · 1 findings · 2 no register, or an empty one. 1 wins over 2.
 * Node >= 22, standard library and the kernel.
 */
import { run } from '../lib/command.mjs';
import { checkPolicies } from '../lib/draft-checks.mjs';

run({
  usage: 'policy-pointer-check.mjs [--root <dir>] [--on YYYY-MM-DD] [--json]',
  names: ['on'],
  work: ({ root, args }) => checkPolicies(root, { on: args.on }),
});
