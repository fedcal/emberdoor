#!/usr/bin/env node
/**
 * Is this computer set as its owner wants, by a report the owner saved?
 *
 *   node check-workstation.mjs --report <report.json> --policy <policy.json> [--on YYYY-MM-DD]
 *
 * report.json: { "savedOn": "2026-12-20", "computer": "laptop", "settings": { "diskEncryption": "on", "pendingUpdates": 0 } }
 * policy.json: { "reportMaxAgeDays": 30, "settings": { "diskEncryption": "on", "screenLockMinutes": { "max": 5 } } }
 *
 * You fill the report from your system's own tools. This runs no command on the computer, opens only these two files, and
 * sends nothing. A setting the policy asks for and the report leaves out is not measured. Exit 0: each value is as
 * asked. 1: one is not; the setting, the wanted value and the one found are printed. 2: could not measure.
 */
import { day, isObject, json, oneLine, runCheck, unread } from '../lib/check-frame.mjs';

const DAY = 86_400_000;
const plain = (v) => ['string', 'number', 'boolean'].includes(typeof v);
const same = (a, b) => (typeof a === 'string' && typeof b === 'string' ? a.trim().toLowerCase() === b.trim().toLowerCase() : a === b);
const limits = (w) => isObject(w) && Object.keys(w).length > 0 && Object.entries(w).every(([k, v]) => ['min', 'max'].includes(k) && Number.isFinite(v));

/** null when the value is as wanted, else the wanted value in words. A limit needs a number. */
function wanted(want, found) {
  if (plain(want)) return same(want, found) ? null : JSON.stringify(want);
  const ok = typeof found === 'number' && found >= (want.min ?? -Infinity) && found <= (want.max ?? Infinity);
  return ok ? null : ['min', 'max'].filter((k) => k in want).map((k) => `${k === 'min' ? 'at least' : 'at most'} ${want[k]}`).join(' and ');
}

function main(argv) {
  const opt = Object.fromEntries(argv.map((a, i) => [a, argv[i + 1]]).filter((_, i) => i % 2 === 0));
  const on = day(opt['--on'] ?? new Date().toISOString().slice(0, 10));
  if (![4, 6].includes(argv.length) || !opt['--report'] || !opt['--policy'] || Number.isNaN(on)) { console.error('usage: check-workstation.mjs --report <report.json> --policy <policy.json> [--on YYYY-MM-DD]'); return 2; }
  const policy = json(opt['--policy']);
  const report = json(opt['--report']);
  const rules = isObject(policy?.settings) ? Object.entries(policy.settings) : [];
  if (!rules.length || !Number.isInteger(policy.reportMaxAgeDays)) return unread(['the policy needs settings, and reportMaxAgeDays: how old may the report be?']);
  const strange = rules.filter(([, w]) => !plain(w) && !limits(w));
  if (!isObject(report?.settings) || Number.isNaN(day(report.savedOn))) return unread(['the report needs settings, and savedOn as YYYY-MM-DD']);
  const age = Math.floor((on - day(report.savedOn)) / DAY);
  if (age < 0 || age > policy.reportMaxAgeDays) return unread([age < 0 ? 'the report was saved in the future' : `the report is ${age} days old, the limit is ${policy.reportMaxAgeDays}`]);
  const usable = rules.filter((r) => !strange.includes(r));
  const missing = usable.filter(([k]) => !plain(report.settings[k]));
  const findings = usable.filter(([k]) => plain(report.settings[k])).map(([k, w]) => ({ k, want: wanted(w, report.settings[k]) })).filter((x) => x.want);
  for (const { k, want } of findings) console.log(oneLine(`${k}: wanted ${want}, found ${JSON.stringify(report.settings[k])}`));
  const holes = [...strange.map(([k]) => `the policy for ${k} is not a value, nor a min or max`), ...missing.map(([k]) => `the report does not say ${k}`)];
  if (holes.length) unread(holes);
  if (findings.length) return 1;
  if (holes.length) return 2;
  console.log(`${rules.length} setting${rules.length === 1 ? '' : 's'} as asked, by a report of ${report.savedOn}. The computer itself was not looked at.`);
  return 0;
}

runCheck(main);
