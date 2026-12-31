#!/usr/bin/env node
/**
 * tax-workpaper-check: does a tax workpaper rest on the closed books, with every rate, and ask for a review?
 *
 *   node tax-workpaper-check.mjs <workpaper.json> [--root <dir>] [--on YYYY-MM-DD] [--json]
 *
 * Whoever wrote it. It compares the trial balance the figures cite with the one in the newest close file, looks for empty
 * cells under a heading that speaks of a rate ("VAT rate %", "Aliquota"), and for sentences only a professional may write.
 *
 * EXIT CODES: 0 it does · 1 findings (another trial balance than the closed one, no review asked, a file that changed) · 2
 * could not measure (no close file, an empty rate and no table of rates, a workpaper that cannot be read). 2 wins over 1.
 * Writes nothing. Node >= 22, standard library and the kernel.
 */
import fs from 'node:fs';
import path from 'node:path';

import { readRegisters, run } from '../lib/command.mjs';
import { paperFindings } from '../lib/figures.mjs';
import { kernel } from '../lib/kernel-live.mjs';

run({
  usage: 'tax-workpaper-check.mjs <workpaper.json> [--root <dir>] [--on YYYY-MM-DD] [--json]',
  words: [1, 1],
  boundary: 'This does not say that a figure is right, how much tax there is, or that anything was filed.',
  work: ({ root, args, on }) => {
    const given = args.rest[0];
    let read;
    try { read = kernel.readWorkpaper(path.resolve(root, given)); } catch (e) { return { unmeasured: [`${kernel.brief(given)} ${e.code ? 'cannot be read' : e.message}`] }; }
    const at = (rule) => (message) => ({ at: kernel.brief(given), rule, message });
    if (read.problems.length) return { findings: read.problems.map(at('contract')) };
    const { doc } = read;
    const { report, rows } = readRegisters(root, [], ['tax-rates'], on);
    const body = kernel.fingerprint(root, doc.body);
    if (body.problem) return { ...report, unmeasured: [...report.unmeasured, `${doc.body} ${body.problem}`] };
    const now = kernel.verifyWorkpaper(doc, { root, on });
    const found = paperFindings(root, doc, { body: fs.readFileSync(body.file, 'utf8'), rates: rows['tax-rates'], on });
    return { ...report, findings: [...report.findings, ...now.findings.map(at('changed')), ...found.findings], unmeasured: [...report.unmeasured, ...now.unmeasured, ...found.unmeasured], notices: kernel.noticesFor(['tax-return-filing']) };
  },
});
