/**
 * `emberdoor packs` (ROADMAP M12): how agents read packs through the kernel loader.
 *
 *   emberdoor packs [list] [--json]                       every loaded pack and every load problem
 *   emberdoor packs show <ref> [--profile <file>]         one resolved pack as JSON: parent chain applied,
 *                                                       each control with allowedStatuses and, with a
 *                                                       profile, its applicability; `start` there says
 *                                                       that a duty starts on a later day
 *   emberdoor packs check <ref> [--control <id>]          run the controls' checks[]: check-result.v1 JSON
 *   emberdoor packs lint [<file>|<ref>]                   the rules of an industry pack and its links, followed:
 *                                                       without a name, every industry pack installed
 *
 * Exit codes: 0 clean, 1 problems (a pack not loaded, an [UNVERIFIED] crosswalk, a check that failed),
 * 2 could not measure (no pack found, with the reason on standard error, an unknown ref, an unreadable profile, a profile
 * with no known fact, a check that could not measure).
 * <ref> is "kind/id", or "id" when only one kind has it. --plugins-dir overrides discovery.
 */

import fs from 'node:fs';
import path from 'node:path';

import {
  loadEnabledPacks, findPack, resolvePack, controlsOf, applicability, allowedStatuses, runControlChecks,
} from './packs.mjs';
import { factKnown } from './pack-rules.mjs';
import { pluginNamed } from './names.mjs';
import { currentProduct, packSources } from './plugins.mjs';
import { COMMAND } from './stack-packs/detect.mjs';
import { startNote } from './pack-days.mjs';
import { packsLint } from './packs-lint.mjs';

function parse(args) {
  const opt = { sub: 'list', ref: null, json: false, profile: null, control: null, pluginsDir: null };
  const rest = [];
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--json') opt.json = true;
    else if (a === '--profile') opt.profile = args[++i];
    else if (a === '--control') opt.control = args[++i];
    else if (a === '--plugins-dir') opt.pluginsDir = args[++i];
    else rest.push(a);
  }
  [opt.sub = 'list', opt.ref = null] = rest;
  return opt;
}

/** Why there is no pack, and what to do about it. */
function noPacks(pluginsDir) {
  if (pluginsDir) return `No plugin in ${pluginsDir} has packs.`;
  const off = [...new Set(packSources().map((s) => s.plugin))];
  return `No enabled plugin has packs. ${off.length
    ? `${off.join(', ')} is installed but not enabled in this project: enable it`
    : `Install and enable ${pluginNamed(currentProduct(), 'legal')}`}, then run this command again.`;
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** The facts of a profile file. The documented file keeps them under `facts`; a flat one is read too. Throws on anything else. */
function readProfile(file) {
  const doc = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8').replace(/^\uFEFF/, ''));
  if (!isObject(doc)) throw new Error('it is not a JSON object');
  if (!('facts' in doc)) return doc;
  if (!isObject(doc.facts)) throw new Error('"facts" is not an object');
  return doc.facts;
}

/** A text when nothing in the profile can decide a predicate: otherwise the list of undetermined controls has no cause. */
function profileNote(profile, format) {
  if (Object.entries(profile).some(([fact, v]) => typeof v === 'boolean' && factKnown(fact, format))) return null;
  return 'The profile has no known fact set to true or false, so every control that depends on one is undetermined. Facts are written "markets.us": true, at the top of the file or under "facts"; the names are in PACK-FORMAT.md of the legal plugin.';
}

/** Run the subcommand; returns the exit code. `out` and `errOut` take one string each. */
export async function packsCommand(args, { root, out = console.log, errOut = console.error } = {}) {
  const opt = parse(args);
  if (opt.sub === 'lint') return packsLint(opt, { root, out, errOut });
  const loaded = loadEnabledPacks({ root, ...(opt.pluginsDir ? { pluginsDir: path.resolve(opt.pluginsDir), enabled: null } : {}) });
  const notLoaded = loaded.problems.filter((p) => p.level !== 'warning');
  if (opt.sub === 'list') {
    const rows = loaded.packs.map((p) => ({ key: p.key, format: p.format, plugin: p.plugin, controls: p.controls.length, parent: p.parent }));
    if (opt.json) out(JSON.stringify({ packs: rows, problems: loaded.problems }, null, 2));
    else {
      for (const [i, r] of rows.entries()) {
        const { stack, industry } = loaded.packs[i];
        const holds = industry ? `${String(industry.records.length).padStart(3)} records ` : stack ? `${String(stack.checks.length + stack.tools.length).padStart(3)} checks  ` : `${String(r.controls).padStart(3)} controls`;
        out(`${r.key.padEnd(32)} ${r.format}  ${holds}  ${r.plugin}${r.parent ? `  parent ${r.parent}` : ''}`);
      }
      for (const p of loaded.problems) out(`${p.level}: ${p.file}: ${p.message}`);
    }
    if (!loaded.packs.length) {
      if (!loaded.problems.length) errOut(noPacks(opt.pluginsDir));
      return 2;
    }
    return notLoaded.length ? 1 : 0;
  }
  if (!['show', 'check'].includes(opt.sub) || !opt.ref) {
    errOut('usage: emberdoor packs [list|show <ref>|check <ref>|lint [<file>|<ref>]] [--json] [--profile <file>] [--control <id>] [--plugins-dir <dir>]');
    return 2;
  }
  const found = findPack(loaded, opt.ref);
  if (found.error) { errOut(found.error); return 2; }
  const resolved = resolvePack(loaded, found.pack.key);
  let controls = controlsOf(resolved);
  if (opt.control) controls = controls.filter((c) => c.controlId === opt.control);
  if (opt.sub === 'show') {
    let profile = null;
    if (opt.profile) {
      try { profile = readProfile(opt.profile); } catch (e) { errOut(`cannot read profile: ${e.message}`); return 2; }
    }
    const note = profile && profileNote(profile, resolved.format);
    const today = new Date().toISOString().slice(0, 10);
    const applies = (c) => {
      const answer = applicability(resolved, c, profile);
      const start = answer.status === 'not-applicable' ? null : startNote(c.requirement, today);
      return start ? { ...answer, start } : answer;
    };
    const shown = controls.map((c) => ({ ...c, allowedStatuses: allowedStatuses(c), ...(profile ? { applicability: applies(c) } : {}) }));
    out(JSON.stringify({ ...(note ? { profileNote: note } : {}), ...resolved, controls: shown, inheritedControls: undefined, subdivisions: resolved.subdivisions.map(({ id, name, appliesWhen }) => ({ id, name, appliesWhen })) }, null, 2));
    if (note) errOut(note);
    return note ? 2 : 0;
  }
  if (resolved.stack) { errOut(`${resolved.key} is a stack pack: run it with ${COMMAND} stacks check ${resolved.id}`); return 2; }
  if (resolved.industry) { errOut(`${resolved.key} is an industry pack and has no controls to check: ${COMMAND} industry index --pack ${resolved.id}`); return 2; }
  const results = [];
  for (const c of controls) results.push(...await runControlChecks(c, { projectDir: root }));
  out(JSON.stringify(results, null, 2));
  if (results.some((r) => r.status === 'fail')) return 1;
  return results.some((r) => r.status === 'could-not-measure') ? 2 : 0;
}
