#!/usr/bin/env node
// Are the monetisation options compared on the same assumptions, with no price resting on opinion?
//
//   node monetisation-lint.mjs <case folder> [--root <project>] [--json]
//
// The folder holds monetisation.json: { "models": [ { "name", "kind": "free" | "paid", "who", "unit",
// "when", "assumptions": "<file>", "unitEconomics": { }, "price": { "claim", "grade": "A".."E" },
// "whatWouldChangeThis" } ] }. When it also holds adr.json (adr.v1) with status "accepted", it must
// hold change-impact.json (change-impact.v1). It chooses no price.
import fs from 'node:fs';
import path from 'node:path';
import { program } from '../lib/inputs.mjs';
import { adrProblems, manifestProblems } from '../lib/contracts.mjs';
import { isFile, isObject, readJson } from '../lib/report.mjs';

const BOUNDARY = 'Boundary: this checks how the options are recorded. It does not say a grade is fair, and it neither chooses nor sets a price.';

export function lint(dir) {
  const out = { findings: [], unmeasured: [], lines: [], checked: 0, boundary: BOUNDARY };
  const record = readJson(path.join(dir, 'monetisation.json'));
  const models = record.value?.models;
  if (record.error || !Array.isArray(models) || models.length < 2) {
    out.unmeasured.push(`monetisation.json ${record.error ?? 'needs at least two models to compare'}`);
    return out;
  }
  for (const m of models) {
    const at = m?.name ?? '(no name)';
    const absent = ['name', 'who', 'unit', 'when', 'whatWouldChangeThis', 'assumptions'].filter((k) => !m?.[k]);
    if (absent.length) out.findings.push(`${at}: INCOMPLETE, lacks ${absent.join(', ')}`);
    if (!isObject(m?.unitEconomics) || !Object.keys(m.unitEconomics).length) out.findings.push(`${at}: INCOMPLETE, no unit economics`);
    if (m?.kind === 'free') continue;
    if (!m?.price?.claim || !/^[A-C]$/.test(m.price.grade ?? '')) out.findings.push(`${at}: PRICE_ON_OPINION, the price point is bound to no claim graded C or higher`);
  }
  if (!models.some((m) => m?.kind === 'free')) out.findings.push('NO_FREE_MODEL: one option must be of kind "free"');
  const files = new Set(models.map((m) => m?.assumptions).filter(Boolean));
  if (files.size > 1) out.findings.push(`ASSUMPTIONS_DIFFER: ${[...files].join(', ')}`);
  for (const f of files) if (!isFile(path.join(dir, f))) out.unmeasured.push(`the assumptions file ${f} is not in the case folder`);
  const adr = path.join(dir, 'adr.json');
  if (!fs.existsSync(adr)) out.lines.push('no decision record (adr.json) was found: the choice is not recorded');
  else {
    const decision = readJson(adr);
    if (decision.value?.schema !== 'adr.v1') out.unmeasured.push('adr.json is not a readable adr.v1');
    else {
      const wrong = adrProblems(decision.value);
      if (wrong.length) out.findings.push(`ADR_INVALID: adr.json ${wrong.join('; ')}`);
      const manifest = readJson(path.join(dir, 'change-impact.json'));
      if (decision.value.status === 'accepted' && (manifest.error || manifestProblems(manifest.value).length)) {
        out.findings.push(`NO_CHANGE_IMPACT: an accepted pricing decision has no change-impact.v1 manifest (change-impact.json ${manifest.error ?? manifestProblems(manifest.value).join('; ')})`);
      }
    }
  }
  out.checked = models.length;
  return out;
}

program(import.meta.url, ['_'], BOUNDARY, (args, out) => {
  if (!args._) { out.unmeasured.push('give one case folder'); return; }
  const got = lint(path.resolve(args.root, args._));
  out.findings.push(...got.findings);
  out.unmeasured.push(...got.unmeasured);
  out.lines.push(...got.lines ?? []);
  out.checked = got.checked;
});
