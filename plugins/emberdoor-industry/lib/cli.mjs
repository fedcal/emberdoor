/**
 * `emberdoor industry`: the commands of emberdoor-industry. Node standard library only. The kernel starts `run`
 * (emberdoor-core/lib/plugin-commands.mjs) and passes its own functions in.
 *
 * Exit codes: 0 nothing to settle, 1 something is missing or open, 2 could not measure.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { runCheck } from './checks.mjs';
import { claimsCommand, scanClaims } from './claims.mjs';
import { listDecisions, newDecision } from './decisions.mjs';
import { buildIndex, exitOf, findingsOf, printIndex, writeIndex } from './evidence.mjs';
import { hazardsCommand } from './hazards.mjs';
import { runValidator } from './health.mjs';
import { lifecycleCommand, traceLifecycle } from './lifecycle.mjs';
import { profileSector } from './profile.mjs';
import { blocked, EXIT, openProject, the } from './project.mjs';
import { whereUsed } from './registers.mjs';

const USAGE = `usage: emberdoor industry <command>

  packs                                   the industry packs that are installed
  profile [--pack <id>] [--apply]         what the files suggest, and the questions a person answers
  index [--pack <id>] [--range a..b]      the records these industries expect, and which exist
  check <pack> <record> <file>            one record file on its own, in any folder of the project
  decisions                               the questions only a person answers, with their state
  decisions new <pack> <decision> [--about <id>]   the empty form of one of them
  hazards [<file>]                        hazard, control, verification
  lifecycle [--range a..b]                requirement, test, design decision, release
  claims [<path or glob>...]              public text that says what only a person may say
  glossary                                the terms of the packs, as candidates for the project memory
  lot <file> <lot>                        every lot that one went into
  validate                                runs your own validator and stores what it prints
  release <version> [--range a..b]        the index, the traces and the claims of one release, in one file

  --json where a command prints a list. Exit codes: 0 nothing to settle, 1 something to settle, 2 not measured.`;

function parse(args) {
  const opt = { json: false, apply: false, packs: [], range: null, about: null };
  const rest = [];
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--json') opt.json = true;
    else if (a === '--apply') opt.apply = true;
    else if (['--pack', '--range', '--about'].includes(a)) {
      const v = args[i += 1];
      if (!v || v.startsWith('--')) return { problem: `${a} needs a value` };
      if (a === '--pack') opt.packs.push(v); else opt[a.slice(2)] = v;
    } else if (a.startsWith('--')) return { problem: `unknown option ${a}` };
    else rest.push(a);
  }
  if (opt.range !== null && !/^[\w./~^@-]+(?:\.\.[\w./~^@-]*)?$/.test(opt.range)) return { problem: '--range is two commits, a..b' };
  if (opt.range !== null && opt.range.startsWith('-')) return { problem: '--range is two commits, a..b' };
  return { opt, rest };
}

export async function run(args, { root, kernel, out = console.log, errOut = console.error }) {
  const [command, ...others] = args;
  const { opt, rest, problem } = parse(others);
  if (!command || ['help', '--help', '-h'].includes(command)) { out(USAGE); return command ? EXIT.clean : EXIT.notMeasured; }
  if (problem) { errOut(`${problem}\n\n${USAGE}`); return EXIT.notMeasured; }
  const kit = kernel.industry;
  if (!kit) { errOut('could-not-measure: emberdoor-core is older than this plugin. Update both.'); return EXIT.notMeasured; }
  const stop = (text) => { errOut(`could-not-measure: ${text}`); return EXIT.notMeasured; };
  if (command === 'packs') { for (const p of kit.industryPacks()) out(`${p.id.padEnd(26)} ${p.industry.records.length} records  ${p.industry.pack.name}`); return EXIT.clean; }
  if (command === 'profile') return profileSector({ kit, root, packIds: opt.packs, apply: opt.apply, json: opt.json }, out, errOut);

  const project = openProject(kit, root, opt.packs);
  if (command === 'check') return checkOne(project, kernel, rest, opt, out, stop);
  if (command === 'lot') return lotCommand(kit, kernel, root, rest, out, stop);
  if (command === 'claims') return project.missing.length ? stop(blocked(project)) : claimsCommand(project, kernel, rest, opt, out, errOut);
  if (command === 'validate') return validateCommand(project, kernel, out, stop);
  const why = blocked(project);
  if (why && ['index', 'decisions', 'hazards', 'lifecycle', 'release', 'glossary'].includes(command)) return stop(why);
  if (command === 'index') return indexCommand(project, kernel, opt, out, stop);
  if (command === 'decisions') return rest[0] === 'new' ? newDecision(project, rest.slice(1), opt.about, out, errOut) : listDecisions(project, opt, out);
  if (command === 'glossary') return glossaryCommand(project, opt, out);
  if (command === 'hazards') { if (!opt.json) project.lines.forEach((l) => out(l)); return hazardsCommand(project, kernel, rest[0] ?? null, opt, out, errOut); }
  if (command === 'lifecycle') { if (!opt.json) project.lines.forEach((l) => out(l)); return lifecycleCommand(project, kernel, opt, out, errOut); }
  if (command === 'release') return releaseCommand(project, kernel, rest[0], opt, out, stop);
  errOut(`unknown command: ${command}\n\n${USAGE}`);
  return EXIT.notMeasured;
}

function indexCommand(project, kernel, { range, json }, out, stop) {
  const index = buildIndex(project, kernel, { range });
  if (index.unmeasured) return stop(index.unmeasured);
  const written = writeIndex(project, kernel, index);
  if (json) out(JSON.stringify(index, null, 2)); else { printIndex(index, out); out(`written: ${written.join(', ')}`); }
  return exitOf(index);
}

/** Candidates only: the memory curator judges them, and nothing here writes to the memory. */
function glossaryCommand(project, { json }, out) {
  const terms = project.packs.flatMap(({ id, doc }) => (doc.glossary ?? []).map((g) => ({
    type: 'glossary', scope: `industry:${id}`, title: g.term, body: `${g.definition} Not this: ${g.notThis}`, tags: [id], confidence: 'medium',
    source: g.source === 'own-words' ? `pack ${id}, in Emberdoor's own words, ${g.checkedOn}` : `pack ${id}, reference ${g.source}, read ${g.checkedOn}`,
  })));
  const file = path.join(project.kit.stateBase(project.root), 'blackboard', `industry-${project.today}`, 'glossary-candidates.json');
  if (terms.length) project.kit.writeFile(project.root, file, `${JSON.stringify({ statement: project.lines, terms }, null, 2)}\n`);
  if (json) out(JSON.stringify(terms, null, 2));
  else {
    for (const t of terms) out(`${t.title} (${t.tags[0]}): ${t.body}`);
    out(terms.length ? `${terms.length} candidates, none stored. Give ${path.relative(project.root, file)} to the memory-curator agent.` : 'The chosen packs bring no terms.');
  }
  return EXIT.clean;
}

/** One file, checked against one record of a pack. The pack need not be chosen: the check stands on its own. */
function checkOne(project, kernel, [packId, recordId, file], { json }, out, stop) {
  const { kit, root } = project;
  const { packs } = kit.packsById(packId ? [packId] : []);
  const pack = packs.find((p) => p.id === packId)?.doc;
  if (!pack) return stop(`no installed plugin holds the pack "${packId ?? ''}". \`emberdoor industry packs\` lists them`);
  const checkable = pack.records.filter((r) => r.check);
  const record = checkable.find((r) => r.id === recordId);
  if (!record) return stop(`${packId} has no check for "${recordId ?? ''}". It has: ${checkable.map((r) => r.id).join(', ') || 'none'}`);
  if (!file) return stop('name the file to read');
  const rel = path.relative(root, path.resolve(root, file)).split(path.sep).join('/');
  if (rel.startsWith('..') || !fs.existsSync(path.join(root, rel))) return stop(`${file} is not a file of this project`);
  const r = runCheck({ ...project, packs: packs.length ? packs : project.packs }, kernel, pack, record, [rel]);
  if (json) out(JSON.stringify({ pack: packId, record: recordId, file: rel, ...r }, null, 2));
  else {
    for (const f of r.findings) out(`${f.file ?? rel}${f.line ? `:${f.line}` : ''}  ${f.text}`);
    for (const n of [r.stale, ...r.notes].filter(Boolean)) out(n);
    out(`${record.title}: ${r.findings.length + (r.stale ? 1 : 0)} to settle. For ${the(record.ownerRole)}.`);
  }
  if (r.unmeasured.length) return stop(r.unmeasured.join('; '));
  return r.findings.length || r.stale ? EXIT.found : EXIT.clean;
}

function lotCommand(kit, kernel, root, [file, lot], out, stop) {
  if (!file || !lot) return stop('name the file and the lot');
  const text = kernel.readInside(root, path.resolve(root, file));
  if (text === null) return stop(`${file} is not a readable file of this project`);
  const spec = kit.industryPacks().find((p) => p.industry.data?.lots)?.industry.data.lots;
  const used = whereUsed(spec, text, lot, file);
  if (used === null) return stop(`lot "${lot}" is on no line of ${file}`);
  out(used.length ? `${lot} went into: ${used.join(', ')}` : `${lot} went into no other lot of this file.`);
  return EXIT.clean;
}

function validateCommand(project, kernel, out, stop) {
  const r = runValidator(project, kernel, spawnSync);
  if (r.unmeasured.length) return stop(r.unmeasured[0]);
  out(`The validator ended with exit code ${r.record.exitCode}. Its output is stored as it came, and nothing is concluded from it.`);
  return r.record.exitCode === 0 ? EXIT.clean : EXIT.found;
}

function releaseCommand(project, kernel, version, { range, json }, out, stop) {
  if (!version || !/^[\w][\w.+-]{0,60}$/.test(version)) return stop('name the version of the release');
  const index = buildIndex(project, kernel, { range });
  if (index.unmeasured) return stop(index.unmeasured);
  // A shop has no requirements to trace: only a pack that asks for the trace gets one.
  const traced = project.packs.some((p) => p.doc.records.some((r) => r.check === 'lifecycle' && index.rows.find((x) => x.pack === p.id && x.id === r.id)?.state !== 'not-applicable'));
  const trace = traced ? traceLifecycle(project, kernel, { range }) : { notAsked: true };
  const claims = scanClaims(project, kernel);
  const record = { ...index, version, holds: project.decisions.filter((d) => d.blocks === 'release' && (d.state === 'open' || d.state === 'unreadable' || d.refused)).map((d) => `${d.pack} ${d.id}`), lifecycle: trace, claims: { files: claims.files.length, notFound: claims.missing, found: claims.hits.filter((h) => h.kind === 'claim') } };
  const file = path.join(project.kit.stateBase(project.root), 'industry', 'releases', `${version}.json`);
  project.kit.writeFile(project.root, file, `${JSON.stringify(record, null, 2)}\n`);
  if (json) out(JSON.stringify(record, null, 2));
  else {
    printIndex(index, out);
    out(`requirements: ${trace.requirements ?? (traced ? 'none found' : 'no chosen pack asks for a trace')}${trace.requirements ? `, ${trace.gaps.length} without a test` : ''}; public text: ${record.claims.files} files read, ${record.claims.found.length} claims to settle; findings in the records: ${findingsOf(index).length}.`);
    out(record.holds.length ? `This release waits for a person: ${record.holds.join(', ')}.` : 'No decision that holds a release is open. That is not an approval.');
    out(`written: ${path.relative(project.root, file)}`);
  }
  const unmeasured = [...(trace.unmeasured ?? []), ...claims.missing];
  if (exitOf(index) === EXIT.notMeasured || unmeasured.length) return stop(unmeasured.join('; ') || 'a record could not be read');
  return exitOf(index) === EXIT.clean && !record.holds.length && !record.claims.found.length && !trace.gaps?.length && !trace.orphans?.length && !trace.withoutDesign?.length && !trace.release?.missing.length ? EXIT.clean : EXIT.found;
}
