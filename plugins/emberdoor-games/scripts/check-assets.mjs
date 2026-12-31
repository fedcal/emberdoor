#!/usr/bin/env node
// check-assets.mjs [project folder] [--credits <file.md>] [--on YYYY-MM-DD] [--json]
// 0: every asset is accounted for and every res:// path exists. 1: defects. 2: could not measure.
// A permission that has ended today stays ended for an --on in the past; one that ends before --on is found too.
// Reads files only. --credits writes the credits page, and only when the answer is 0.
import fs from 'node:fs';
import path from 'node:path';
import { credits, judgeAsset, refusedList, rowCase } from '../lib/assets.mjs';
import { isObject, parseArgs, readGames, reasoned } from '../lib/config.mjs';
import { classify, extension, listFiles } from '../lib/files.mjs';
import { isDay, today } from '../lib/plain-values.mjs';
import { readProject } from '../lib/project.mjs';
import { references, resolveExact } from '../lib/refs.mjs';
import { createReport, defect, exitCode, note, print, unmeasured } from '../lib/report.mjs';
import { readTomls } from '../lib/reuse.mjs';
import { readRights } from '../lib/rights.mjs';
import { startedDirectly } from '../lib/entry.mjs';

const TYPES = JSON.parse(fs.readFileSync(new URL('../data/asset-types.json', import.meta.url), 'utf8'));
const NOT_LOOKED_AT = 'whether a declaration is true or a licence allows your use; what is inside binary resources and models; export filters; paths that do not start with res://.';

function checkReferences(report, root, files, builtPaths) {
  const listed = new Map();
  let binaries = 0;
  for (const file of files) {
    const ext = extension(file);
    if (TYPES.binaryResources.includes(ext)) binaries += 1;
    if (!TYPES.scanned.includes(ext) || file === 'export_presets.cfg') continue;
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    for (const ref of references(text, ext === 'gd' || ext === 'cs')) {
      const where = `${file}:${ref.line}`;
      if (ref.target.startsWith('.godot/')) continue;
      if (ref.built && builtPaths.some((b) => `res://${ref.target}`.startsWith(b.path))) continue;
      if (ref.built) unmeasured(report, where, `res://${ref.target} is completed while the game runs: its files cannot be checked. Accept it in games.assets.builtPaths with a reason`);
      else {
        const real = resolveExact(root, ref.target, listed);
        if (real === 'missing') defect(report, where, `res://${ref.target} does not exist`);
        else if (real !== 'ok') defect(report, where, `res://${ref.target} is written res://${real} on disk: capital letters differ`);
      }
    }
  }
  if (binaries) note(report, `${binaries} binary resource file(s) were not read`);
}

function readSettings(report, root) {
  if (!readProject(root)) return void unmeasured(report, root, 'no project.godot here: this is not a Godot project folder');
  const config = readGames(root);
  if (config.error) return void unmeasured(report, '.emberdoor/config.json', config.error);
  const assets = isObject(config.games.assets) ? config.games.assets : {};
  const exclude = reasoned(assets.exclude, 'path');
  const builtPaths = reasoned(assets.builtPaths, 'path');
  if (exclude.error) unmeasured(report, 'games.assets.exclude', exclude.error);
  if (builtPaths.error) unmeasured(report, 'games.assets.builtPaths', builtPaths.error);
  if (exclude.error || builtPaths.error) return undefined;
  const otherTypes = Array.isArray(assets.otherTypes) ? assets.otherTypes.map((e) => String(e).replace(/^\./, '').toLowerCase()) : [];
  return { exclude: exclude.entries, builtPaths: builtPaths.entries, otherTypes, refusedLicences: assets.refusedLicences };
}

function writeCredits(report, target, assets) {
  const header = credits([]).split('\n')[0];
  if (fs.existsSync(target) && !fs.readFileSync(target, 'utf8').startsWith(header)) {
    unmeasured(report, target, 'exists and was not generated here: it is left as it is');
    return;
  }
  fs.writeFileSync(target, credits(assets));
  note(report, `credits written to ${target}`);
}

export function check(root, { on }) {
  const report = createReport();
  const now = today();
  if (on !== now) note(report, `this answer is about ${on}, not about today`);
  const settings = readSettings(report, root);
  if (!settings) return { report, assets: [] };
  const { files, links } = listFiles(root, settings.exclude.map((e) => e.path));
  for (const l of links) unmeasured(report, l, 'is a link: it was not followed');
  for (const e of settings.exclude) note(report, `excluded ${e.path}: ${e.reason}`);
  const found = [];
  for (const file of files) {
    const c = classify(file, TYPES, settings.otherTypes);
    if (c.is === 'asset') found.push({ file, kind: c.kind });
    else if (c.is === 'unknown') unmeasured(report, file, 'unknown file type: is it an asset? Add its extension to games.assets.otherTypes if it is not, or exclude it with a reason');
  }
  const rights = readRights(root);
  if (rights.error) unmeasured(report, rights.file, rights.error);
  const { tomls, errors } = readTomls(root, files);
  for (const e of errors) unmeasured(report, e.file, e.message);
  const refused = refusedList(report, settings.refusedLicences);
  // With an unreadable list of declarations, "nobody recorded it" would be a guess.
  const readable = !rights.error && !errors.length;
  const assets = readable ? found.map((a) => judgeAsset(report, a, { root, tomls, rows: rights.rows, refused, today: on > now ? on : now })) : [];
  if (readable) rowCase(report, rights.rows, files);
  checkReferences(report, root, files, settings.builtPaths);
  if (!found.length) unmeasured(report, root, 'no asset was found: there is nothing to account for');
  else note(report, `${found.length} asset(s); made with AI: ${['yes', 'no', 'not stated'].map((v) => `${v} ${assets.filter((a) => a.ai === v).length}`).join(', ')}`);
  return { report, assets };
}

export function main(argv) {
  const args = parseArgs(argv, { values: ['credits', 'on'], flags: ['json'] });
  const root = path.resolve(args._[0] ?? '.');
  const on = args.on ?? today();
  const bad = args.unknown.length || !isDay(on);
  const { report, assets } = bad ? { report: createReport(), assets: [] } : check(root, { on });
  if (bad) unmeasured(report, 'arguments', args.unknown.length ? `unknown option ${args.unknown.join(' ')}` : `--on takes a day of the calendar, YYYY-MM-DD, not ${on}`);
  if (args.credits) {
    if (exitCode(report) === 0) writeCredits(report, path.resolve(args.credits), assets);
    else note(report, 'credits were not written: not every asset is accounted for');
  }
  return print(report, { title: `Godot assets: ${root}`, notLookedAt: NOT_LOOKED_AT, json: args.json, extra: { assets } });
}

if (startedDirectly(import.meta.url)) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (e) {
    process.stderr.write(`could not measure: ${e.message}\n`);
    process.exitCode = 2;
  }
}
