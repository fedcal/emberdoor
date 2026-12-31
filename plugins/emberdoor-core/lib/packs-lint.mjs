/**
 * `emberdoor packs lint`: the rules of an industry pack, then its links followed (REQ-CONS-IND-019).
 * Exit 0 sound, 1 something to fix, 2 not measured: no file, no such pack, or no jurisdiction pack to
 * follow the law rows into. An unresolved law row and an unknown edition are printed, not failed.
 */
import fs from 'node:fs';
import path from 'node:path';

import { config, estimateTokens } from './emberdoor.mjs';
import { packFormat, packProblems } from './pack-rules.mjs';
import { findPack, loadPacks } from './packs.mjs';
import { defaultPluginsDir, packSources, pluginRoots } from './plugins.mjs';
import { lintIndustryPack } from './industry-pack.mjs';

/** Every installed pack, enabled or not: a link is right or wrong whatever this project switched on. */
export const installedPacks = (pluginsDir = defaultPluginsDir()) => loadPacks({ sources: packSources({ pluginsDir, enabled: null }) });

/** The names of the agents of every installed plugin. */
export function installedAgents(pluginsDir = defaultPluginsDir()) {
  return new Set(pluginRoots(pluginsDir).flatMap(({ root }) => {
    try { return fs.readdirSync(path.join(root, 'agents')).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3)); } catch { return []; }
  }));
}

function named(ref, loaded) {
  if (fs.existsSync(path.resolve(ref))) return { files: [path.resolve(ref)] };
  if (/\.json$/i.test(ref)) return { error: `cannot read ${ref}: no such file` };
  const found = findPack({ packs: loaded.packs.filter((p) => p.industry) }, ref);
  return found.error ? { error: found.error } : { files: [found.pack.file] };
}

function printReport(name, r, limit, out) {
  const { counts: c } = r;
  out(`${name}: ${c.records} records, ${c.lawRows} law rows (${c.resolved} resolved), ${c.standards} standards (${c.unknownEditions} with an unknown edition)`);
  if (c.keyedControls !== null) out(`  controls that ask for the pack's law facts: ${c.keyedControls}; linked: ${c.keyedLinked}`);
  if (c.lenses.length) out(`  lenses, estimated tokens: ${c.lenses.map((l) => `${l.agent} ${l.tokens}`).join(', ')} (${limit ? `limit ${limit}` : 'no limit is set: industry.lensMaxTokens'})`);
  for (const p of r.problems) out(`  error: ${p}`);
  for (const n of r.notes) out(`  note: ${n}`);
}

export function packsLint(opt, { root, out, errOut }) {
  const limit = root ? config(root).industry?.lensMaxTokens ?? null : null;
  const pluginsDir = opt.pluginsDir ? path.resolve(opt.pluginsDir) : defaultPluginsDir();
  const loaded = installedPacks(pluginsDir);
  // A pack that was refused is not among the loaded ones: without a name it must still be reported.
  const refused = loaded.problems.filter((p) => p.level === 'error').map((p) => p.file);
  const target = opt.ref ? named(opt.ref, loaded) : { files: [...loaded.packs.filter((p) => p.industry).map((p) => p.file), ...refused.filter((f) => isIndustryFile(f))] };
  if (target.error) { errOut(target.error); return 2; }
  if (!target.files.length) { errOut('No industry pack is installed: nothing was checked.'); return 2; }
  const agents = installedAgents(pluginsDir);
  const codes = [...new Set(target.files)].map((file) => lintFile(file, { loaded, agents, limit, out, errOut }));
  return codes.includes(1) ? 1 : codes.includes(2) ? 2 : 0;
}

const isIndustryFile = (file) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')).schema === 'pack.v5'; } catch { return false; } };

function lintFile(file, { loaded, agents, limit, out, errOut }) {
  const name = path.basename(file);
  let doc;
  try { doc = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, '')); } catch (e) { errOut(`${name}: cannot be read (${e.code ?? 'not JSON'})`); return 2; }
  if (packFormat(doc) !== 'pack.v5') { errOut(`${name}: not an industry pack; ${packFormat(doc) ?? 'an unknown format'} is checked when it is loaded (emberdoor packs list)`); return 2; }
  const problems = packProblems(doc, { file });
  if (problems.length) { for (const p of problems) out(`${name}: error: ${p.message}`); return 1; }
  const parent = doc.pack.parent && !loaded.packs.some((p) => p.key === `industry/${doc.pack.parent}`);
  const report = lintIndustryPack(doc, loaded, { estimate: estimateTokens, agents });
  const long = limit ? report.counts.lenses.filter((l) => l.tokens > limit).map((l) => `lens for "${l.agent}": about ${l.tokens} tokens, more than the ${limit} of industry.lensMaxTokens`) : [];
  const all = { ...report, problems: [...report.problems, ...long, ...(parent ? [`parent "${doc.pack.parent}" is not an installed industry pack`] : [])] };
  printReport(name, all, limit, out);
  if (all.problems.length) return 1;
  if (!all.measured) { errOut(`${name}: the law rows were not followed: no jurisdiction pack is installed (plugin emberdoor-legal)`); return 2; }
  return 0;
}
