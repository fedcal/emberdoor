// What the data checks of this plugin read, and how each answers.
import fs from 'node:fs';
import path from 'node:path';

import { parseCsv } from './csv.mjs';
import { startedDirectly } from './entry.mjs';
import { stateBase } from './state-folders.mjs';
import { createReport, defect, isDay, parseArgs, print, program, readConfig, today, unmeasured } from './report.mjs';

export const isText = (v) => typeof v === 'string' && v.trim() !== '';
export const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);
/** A text that states something: "none" or "TBD" in a basis or a way to delete states that there is none. */
export const isStated = (v) => isText(v) && !/^\s*(none|no|n\/?a|not available|nessun[oa]?|no path|tbd|to ?do|to be (?:defined|decided|confirmed)|da definire|-|\?)\s*\.?\s*$/i.test(v);
export const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * A check run as a program. `work(c)` gets { args, root, on, config, found, missing, file, json, csv }.
 * `found` is a defect (exit 1), `missing` could not be measured (exit 2).
 */
export function check(moduleUrl, { title, notCovered, values = [], flags = [] }, work) {
  if (!startedDirectly(moduleUrl)) return;
  program(() => {
    const args = parseArgs(process.argv.slice(2), ['json', ...flags], ['root', 'on', ...values]);
    const root = path.resolve(args.root ?? process.cwd());
    const report = createReport({ unmeasuredWins: true });
    const missing = (where, message) => unmeasured(report, where, message);
    const file = (name, shown = name) => {
      try { return fs.readFileSync(path.resolve(root, name), 'utf8').replace(/^\uFEFF/, ''); } catch (e) {
        missing(shown, e.code === 'ENOENT' ? 'does not exist' : `cannot be read (${e.code})`);
        return null;
      }
    };
    const c = {
      args, root, report, missing, file,
      on: args.on ?? today(),
      config: readConfig(report, root),
      found: (where, message) => defect(report, where, message),
      note: (message) => report.notes.push(message),
      json: (name) => {
        const text = file(name);
        if (text === null) return null;
        try {
          const value = JSON.parse(text);
          if (value && typeof value === 'object') return value;
        } catch { /* said below */ }
        missing(name, 'is not a JSON object or list');
        return null;
      },
      csv: (name, columns) => {
        const text = file(name);
        if (text === null) return null;
        const table = parseCsv(text);
        const absent = table.error ? [] : columns.filter((x) => !table.header.includes(x));
        if (table.error) missing(name, table.error);
        else if (absent.length) missing(name, `has no column ${absent.join(', ')}`);
        else if (!table.rows.length) missing(name, 'has no rows');
        else return table.rows;
        return null;
      },
    };
    work(c);
    return print(report, { title, notCovered, json: args.json });
  });
}

export { isDay };

/** true, false or 'unknown': one of the `facts` of .emberdoor/compliance/profile.json. */
export function profileFact(root, fact) {
  let profile;
  try { profile = JSON.parse(fs.readFileSync(path.join(stateBase(root), 'compliance', 'profile.json'), 'utf8')); } catch { return 'unknown'; }
  const v = profile?.facts?.[fact];
  return typeof v === 'boolean' ? v : 'unknown';
}

/** Every .html file under a folder, as paths relative to it with "/". */
export function pages(dir) {
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  return walk(dir).filter((f) => /\.html?$/i.test(f)).map((f) => path.relative(dir, f).split(path.sep).join('/')).sort();
}
