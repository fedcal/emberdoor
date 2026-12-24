// The rights row behind each file that goes out. The rows are the `asset-rights` register
// (registers/asset-rights.json, format register.1); this reads them for one publication only.
// The register's own rules are checked by `emberdoor register check asset-rights`.
import fs from 'node:fs';
import path from 'node:path';
import { stateBase } from './state-folders.mjs';
import { defect, isDay, readJson, today, unmeasured } from './report.mjs';

/** The package's own asset-rights.json, else the project's register. */
export function loadRights(report, { dir, root, named }) {
  const candidates = named ? [path.resolve(dir, named)]
    : [path.join(dir, 'asset-rights.json'), path.join(stateBase(root), 'registers', 'asset-rights.json')];
  const file = candidates.find((f) => fs.existsSync(f));
  if (!file) return { rows: [] };
  const r = readJson(file);
  if (r.error || !Array.isArray(r.value.rows)) {
    unmeasured(report, path.basename(file), r.error ?? 'no rows list');
    return { rows: [], broken: true };
  }
  return { rows: r.value.rows };
}

/**
 * `use` is the channel family the file goes to ("social", "video"). `commercial` is the
 * publication's own declaration. A permission must cover the day of `on` and must not have ended today:
 * an `on` in the past brings no ended one back.
 */
export function checkRights(report, where, { rights, ref, file, use, commercial, on }) {
  if (rights.broken) return undefined;
  if (!ref) return defect(report, where, 'no rights row: give "rights" with the id of a row of the asset-rights register');
  const row = rights.rows.find((r) => r.id === ref);
  if (!row) return defect(report, where, `rights row "${ref}" is not in the asset-rights register`);
  const at = `rights row ${ref}`;
  if (row.file && file && path.basename(row.file) !== path.basename(file)) defect(report, at, `the row is for ${row.file}, not for ${path.basename(file)}`);
  if (row.origin !== 'made-here' && !row.licence) defect(report, at, 'no licence recorded for work that was not made here');
  for (const expires of [row.expires, row.licence?.expires]) {
    if (expires === undefined || expires === '') continue;
    if (!isDay(expires)) unmeasured(report, at, `expires is not a day: ${expires}`);
    else if (expires < on || expires < today()) defect(report, at, `expired on ${expires}`);
  }
  if (!Array.isArray(row.channels) || !row.channels.includes(use)) defect(report, at, `the permitted channels do not include "${use}"`);
  if (commercial === false) return undefined;
  if (commercial !== true) return unmeasured(report, where, 'say whether the publication is commercial: "commercial": true or false');
  if (row.commercialUse === 'not-allowed') return defect(report, at, 'non-commercial licence in a commercial publication');
  if (row.origin !== 'made-here' && row.commercialUse !== 'allowed') return unmeasured(report, at, 'commercialUse is not recorded as allowed or not-allowed');
  return undefined;
}
