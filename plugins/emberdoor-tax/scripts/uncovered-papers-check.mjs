#!/usr/bin/env node
/**
 * uncovered-papers-check: may this wave close, when the project names a country that no tax pack covers?
 *
 *   node uncovered-papers-check.mjs --wave <wave> [--root <dir>] [--on YYYY-MM-DD] [--json]
 *
 * Reads the countries of the registers cross-border-facts, tax-positions and tax-figures. When one has no tax pack in use, each
 * paper that an agent of this plugin hands over in the wave needs a source with address and day beside every value, a line that
 * says that no professional has read that source, and the yes of a person that a professional will read the paper. What a paper
 * says is not judged, and a paper that no agent hands over is not seen.
 *
 * EXIT CODES: 0 every country has a pack, or every paper has all three · 1 a paper lacks one · 2 could not measure (no such wave,
 * a register, a paper or a decision that cannot be read, a number written in no way the kernel knows). 2 wins over 1. Writes nothing.
 * Node >= 22, standard library and the kernel.
 */
import fs from 'node:fs';
import path from 'node:path';

import { run } from '../lib/command.mjs';
import { kernel } from '../lib/kernel.mjs';
import { papersGaps, uncoveredCountries } from '../lib/uncovered-papers.mjs';

run({
  usage: 'uncovered-papers-check.mjs --wave <wave> [--root <dir>] [--on YYYY-MM-DD] [--json]',
  names: ['wave'],
  boundary: 'This does not say that a paper is right, that a tax is due or not due, or that a professional has read anything.',
  work: ({ root, args, on }) => {
    const { wave } = args;
    if (!/^[\w-][\w.-]*$/.test(wave ?? '')) return { unmeasured: [wave === undefined ? 'which wave? (--wave)' : `${kernel.brief(wave)} is not the name of a wave`] };
    if (!fs.existsSync(path.join(kernel.paths(root).blackboard, wave))) return { unmeasured: [`the wave ${wave} is not on the blackboard`] };
    const { countries, unmeasured } = uncoveredCountries(root, on);
    if (!countries.length) return { unmeasured, notes: ['No register names a country without a tax pack.'] };
    const found = papersGaps(root, wave, countries, on);
    return {
      findings: found.findings, unmeasured: [...unmeasured, ...found.unmeasured], notices: kernel.noticesFor(['tax-return-filing', 'tax-representation']),
      notes: [`No tax pack covers ${countries.join(', ')}. ${found.papers.length ? `Papers handed over: ${found.papers.map((p) => kernel.brief(p)).join(', ')}.` : 'No agent of this plugin hands over a paper in this wave.'}`],
    };
  },
});
