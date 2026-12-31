#!/usr/bin/env node
// Is the price book the version somebody recorded, and did each change name its change-impact manifest?
//
//   node check-price-versions.mjs [--root <project>] [--history <price-versions.json>]
//
// History (default pricing/price-versions.json): { "versions": [ { "version", "on", "sha256", "impact" } ] },
// oldest first; "sha256" is that of the price book file at that version; "impact" (from the second
// version on) is a change-impact.v1 manifest.
import { createHash } from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { isDay, isText, json, program } from '../lib/inputs.mjs';
import { readJson } from '../lib/report.mjs';
import { manifestProblems } from '../lib/contracts.mjs';
import { stateBase, stateName } from '../lib/state-folders.mjs';

const BOUNDARY = 'Boundary: whether the files a manifest lists were really changed is checked by "emberdoor impact check".';

program(import.meta.url, ['history'], BOUNDARY, (args, out) => {
  const history = json({ ...args, history: args.history ?? 'pricing/price-versions.json' }, out, 'history');
  const book = path.join(stateBase(args.root), 'registers', 'price-book.json');
  let sha;
  try { sha = createHash('sha256').update(fs.readFileSync(book)).digest('hex'); } catch { out.unmeasured.push(`${stateName(args.root)}/registers/price-book.json cannot be read`); }
  const versions = history?.versions;
  if (history && (!Array.isArray(versions) || !versions.length)) out.unmeasured.push('the history lists no "versions"');
  if (out.unmeasured.length) return;
  versions.forEach((v, i) => {
    if (!isText(v?.version) || !isDay(v.on) || !isText(v.sha256)) { out.unmeasured.push(`version number ${i + 1} needs "version", "on" and "sha256"`); return; }
    if (versions.findIndex((o) => o?.version === v.version) !== i) out.findings.push(`version ${v.version} is recorded twice`);
    if (!i) return;
    const manifest = isText(v.impact) ? readJson(path.resolve(args.root, v.impact)) : { error: 'is not named' };
    const wrong = manifest.error ? [manifest.error] : manifestProblems(manifest.value);
    if (wrong.length) out.findings.push(`version ${v.version}: a price change with no change-impact.v1 manifest (${v.impact ?? 'none named'}: ${wrong.join('; ')})`);
    if (isDay(versions[i - 1]?.on) && v.on < versions[i - 1].on) out.findings.push(`version ${v.version}: dated ${v.on}, earlier than the version before it`);
  });
  if (!out.unmeasured.length && versions.at(-1).sha256 !== sha) out.findings.push(`the price book differs from version ${versions.at(-1).version}: record the new version with its change-impact manifest (sha256 ${sha})`);
  out.checked = versions.length;
});
