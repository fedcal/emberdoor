/**
 * The records of a year as they lie in a folder. Node standard library only.
 *
 *   listRecords(root, folder, need)   { report, folder, files: [{ path, group, sha256 }] }
 *   recordsPaper(found, year)         the specification of the workpaper
 */
import fs from 'node:fs';
import path from 'node:path';

import { kernel } from './kernel-live.mjs';

/** What a system puts in a folder by itself. Any other file is listed, also a hidden one. */
const NOBODYS = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini']);
const slashes = (p) => p.split(path.sep).join('/');
const LOOSE = 'not in a folder';

/** Links are named and not followed: what they lead to can change with nobody touching this folder. */
function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, 'en')).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (NOBODYS.has(e.name)) return [];
    return e.isDirectory() ? walk(full) : [{ full, plain: e.isFile() }];
  });
}

export function listRecords(root, given, need) {
  const folder = path.resolve(root, given);
  const none = (...unmeasured) => ({ report: { unmeasured }, files: [] });
  if (!slashes(path.relative(root, folder)) || path.relative(root, folder).startsWith('..') || path.isAbsolute(path.relative(root, folder))) return none('the folder of the records has to be a folder inside the project');
  let all;
  try { all = walk(folder); } catch (e) { return none(`${kernel.brief(given)} cannot be read (${e.code ?? e.message})`); }
  const read = all.map(({ full, plain }) => {
    const rel = slashes(path.relative(root, full));
    const inside = path.relative(folder, full).split(path.sep);
    return { path: rel, group: inside.length > 1 ? inside[0] : LOOSE, ...(plain ? kernel.fingerprint(root, rel) : { problem: 'is a link, and a link is not followed' }), empty: plain && fs.statSync(full).size === 0 };
  });
  const files = read.filter((f) => !f.problem);
  const has = (name) => files.some((f) => f.group.toLowerCase() === name.toLowerCase());
  const twice = [...Map.groupBy(files.filter((f) => !f.empty), (f) => f.sha256).values()].filter((l) => l.length > 1);
  return {
    files, folder: slashes(path.relative(root, folder)),
    report: {
      unmeasured: [...read.filter((f) => f.problem).map((f) => `${f.path} ${f.problem}`), ...(read.length ? [] : [`${kernel.brief(given)} holds no file`])],
      findings: [...need.filter((n) => !has(n)).map((n) => ({ at: kernel.brief(n), rule: 'nothing-there', message: `no file in ${kernel.brief(given)}/${kernel.brief(n)}`, why: 'Look for the records, or say that there were none' })),
        ...files.filter((f) => f.empty).map((f) => ({ at: f.path, rule: 'empty-file', message: 'the file holds nothing', why: 'Fetch it again from where it came' }))],
      notes: [`${files.length} file${files.length === 1 ? '' : 's'} listed.`, ...twice.map((l) => `the same file ${l.length} times: ${l.map((f) => f.path).join(', ')}`), ...(need.length ? [] : ['--need was not given, so nothing says which records should be there.'])],
      notices: kernel.noticesFor(['tax-return-filing']),
    },
  };
}

export function recordsPaper({ files, folder }, year) {
  const groups = [...Map.groupBy(files, (f) => f.group)].sort(([a], [b]) => a.localeCompare(b, 'en'));
  return {
    id: kernel.paperId('records', year), producedBy: 'records-index', title: `Records of ${year}`, period: String(year), reservedAct: 'tax-return-filing',
    text: [`# Records of ${kernel.cell(year)}`, '', `${files.length} files in ${kernel.cell(folder)}. The fingerprint (SHA-256) shows later whether a file is still the same. No record was read or added up.`, '',
      ...groups.flatMap(([name, list]) => [`## ${kernel.cell(name)}: ${list.length}`, '', '| File | Fingerprint |', '|---|---|', ...list.map((f) => `| ${kernel.cell(f.path)} | ${f.sha256} |`), ''])].join('\n'),
    inputs: files.map((f) => f.path),
    limitations: ['Records that are not in the folder are not in the list.', 'No amount was taken from a record.'],
  };
}
