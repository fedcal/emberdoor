#!/usr/bin/env node
/**
 * crossborder-facts-check: which facts about other countries does the adviser still miss?
 *
 *   node crossborder-facts-check.mjs [--root <dir>] [--on YYYY-MM-DD] [--json] [--signals | --wave <wave>]
 *     --signals        prints the signal.v1 list for the legal side: the countries it was not told about yet
 *     --wave <wave>    a finding for each country that no signal on the blackboard names
 *
 * Reads the register cross-border-facts. For each country it asks about staff, servers, stock, customers,
 * contracts, entities and residence. A question nobody answered is `undetermined`, with what to ask: the
 * status is then `review`, and the exit code stays 0, because not knowing is no mistake.
 *
 * EXIT CODES: 0 the facts written down are complete, or some are undetermined (status review) · 1 findings,
 * such as an answer with no document, or with --wave a country the legal side does not know of · 2 no register, or an empty one. 2 wins over 1. It never says where a
 * tax is due. Node >= 22, standard library and the kernel.
 */
import path from 'node:path';

import { kernel, kernelProblem } from '../lib/kernel.mjs';
import { countryGaps, countrySignals } from '../lib/new-country.mjs';

const ID = 'cross-border-facts';
const ASK = {
  staff: 'where are staff located, also those who work from home?', servers: 'which equipment there do you own or rent?', stock: 'do you keep goods there, also at a logistics partner?',
  customers: 'who buys there, companies or consumers?', contracts: 'who signs contracts there in your name?', entities: 'is there a company or a branch?', residence: 'do the people who run the business live there?',
};
const BOUNDARY = 'These are facts for an adviser. This does not say that a tax is due or not due in any country, or that a country is missing in the list.';
const USAGE = 'usage: crossborder-facts-check.mjs [--root <dir>] [--on YYYY-MM-DD] [--json] [--signals | --wave <wave>]';

function parse(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (['--json', '--help', '--signals'].includes(argv[i])) out[argv[i].slice(2)] = true;
    else if (['--root', '--on', '--wave'].includes(argv[i]) && argv[i + 1]) { out[argv[i].slice(2)] = argv[i + 1]; i += 1; }
    else return { ...out, error: `not understood: ${argv[i]}. ${USAGE}` };
  }
  return out.signals && out.wave ? { ...out, error: `--signals or --wave, not both. ${USAGE}` } : out;
}

/** Per country, every topic with no answered row: also those nobody wrote down. */
function undetermined(rows) {
  return [...new Set(rows.map((r) => r.country))].flatMap((country) => Object.keys(ASK)
    .filter((topic) => !rows.some((r) => r.country === country && r.topic === topic && r.answered === true))
    .map((topic) => ({ country, topic, state: 'undetermined', ask: `ask: ${kernel.brief(country)}: ${ASK[topic]}` })));
}

/** Is there a country to tell the legal side about? Only once the facts themselves are in order. */
function withNews(r, { root, wave, signals, countries, file }) {
  if (r.unmeasured.length || r.findings.length || !(wave || signals)) return r;
  return { ...r, ...(wave ? countryGaps(root, wave, countries, file) : countrySignals(root, countries, file)) };
}

function check(root, on, { wave, signals }) {
  const loaded = kernel.loadDescriptions({ root, pluginsDir: kernel.defaultPluginsDir(), enabled: null });
  const r = kernel.checkRegister(ID, { root, on, loaded });
  const place = kernel.rowsFile(root, ID);
  const got = place.file && r.d ? kernel.readRows(place.file, r.d) : {};
  const unmeasured = [...r.unmeasured, ...(got.rows || r.unmeasured.length ? [] : ['the register could not be read'])];
  return withNews({
    unmeasured, findings: r.findings.map((f) => ({ at: `${f.id ?? '(whole register)'}  ${f.field ?? ''}`.trimEnd(), rule: f.rule, message: f.message, why: f.why })),
    undetermined: unmeasured.length ? [] : undetermined(got.rows), notices: r.d ? kernel.noticesFor(r.d.regulated) : [],
  }, { root, wave, signals, countries: (got.rows ?? []).map((x) => x.country), file: place.file ? path.relative(root, place.file).split(path.sep).join('/') : ID });
}

function answer(args) {
  const wrong = kernelProblem ?? args.error ?? (args.on && !kernel.isDate(args.on) ? '--on must be a real day as YYYY-MM-DD' : null);
  if (wrong) return { unmeasured: [wrong], findings: [], undetermined: [], notices: [] };
  // A script that breaks has measured nothing: 2, never the 1 that Node gives.
  try { return check(path.resolve(args.root ?? '.'), args.on ?? kernel.today(), args); } catch (e) { return { unmeasured: [`the check stopped: ${e.message}`], findings: [], undetermined: [], notices: [] }; }
}

const args = parse(process.argv.slice(2));
if (args.help) console.log(USAGE);
else {
  const r = answer(args);
  const code = r.unmeasured.length ? 2 : r.findings.length ? 1 : 0;
  const status = code === 2 ? 'not-measured' : code === 1 ? 'fail' : r.undetermined.length ? 'review' : 'complete';
  const line = (s) => (kernel ? kernel.cut(kernel.clean(String(s)), 1_000) : String(s));
  if (args.json || process.argv.includes('--json')) console.log(kernel ? kernel.printJson({ code, status, ...r, boundary: BOUNDARY }) : JSON.stringify({ code, status, ...r, boundary: BOUNDARY }, null, 2));
  else if (args.signals && code === 0) console.log(JSON.stringify(r.signals, null, 2));
  else {
    for (const f of r.findings) console.log(line(`${f.at}  ${f.rule}: ${f.message}${f.why ? `. ${f.why}` : ''}`));
    for (const u of r.unmeasured) console.log(line(`could not measure: ${u}`));
    for (const u of r.undetermined) console.log(line(`undetermined  ${u.ask}`));
    for (const s of [`status: ${status}`, BOUNDARY, ...r.notices.map((n) => `Notice: ${n}`)]) console.log(line(s));
  }
  process.exitCode = code;
}
