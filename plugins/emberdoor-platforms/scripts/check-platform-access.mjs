#!/usr/bin/env node
/**
 * Does anybody hold two roles that you never want in one pair of hands, and which administrators no longer log in?
 *
 *   node check-platform-access.mjs --users <export.csv> --policy <policy.json> [--on YYYY-MM-DD]
 *
 * It reads a file you exported from the platform, and connects to nothing. policy.json:
 * { "columns": { "user": "Username", "roles": "Profile", "lastLogin": "Last Login" }, "roleSeparator": ";",
 *   "neverTogether": [["Create supplier", "Approve payment"]], "adminRoles": ["System Administrator"],
 *   "adminMaxIdleDays": 60, "exportedOn": "2026-12-20", "exportMaxAgeDays": 30 }
 * A role of the policy that nobody in the export holds may be written differently there, or the separator may be another:
 * that is not measured, unless "unusedRoles": ["..."] says that you looked and nobody holds it. One user may be on several rows. The last login starts with a day as YYYY-MM-DD; an empty one means never.
 * A row whose day cannot be read makes the login of an administrator unknown, unless another row shows one within the limit.
 * They are never called idle for it, and their roles still count.
 * Exit 0: neither was found. 1: each account is named with the rule. 2: could not measure: no policy, an old export.
 */
import fs from 'node:fs';

import { oneLine, runCheck, unread } from '../lib/check-frame.mjs';
import { parseCsv } from '../lib/csv.mjs';

const DAY = 86_400_000;
const day = (v) => { const m = /^\d{4}-\d{2}-\d{2}/.exec(String(v ?? '')); const t = m ? Date.parse(`${m[0]}T00:00:00Z`) : NaN; return !Number.isNaN(t) && new Date(t).toISOString().startsWith(m[0]) ? t : NaN; };
const same = (s) => String(s).trim().toLowerCase();
const texts = (v) => Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'string' && x.trim());
const days = (v) => Number.isInteger(v) && v >= 0;

function policyProblems(p) {
  const out = [];
  if (!['user', 'roles', 'lastLogin'].every((k) => typeof p?.columns?.[k] === 'string')) out.push('the policy does not name the columns user, roles and lastLogin');
  if (!Array.isArray(p?.neverTogether) || !p.neverTogether.length || !p.neverTogether.every((x) => texts(x) && x.length === 2)) out.push('which two roles must one person never hold? (neverTogether)');
  if (!texts(p?.adminRoles)) out.push('which roles are those of an administrator? (adminRoles)');
  if (p?.unusedRoles !== undefined && !(Array.isArray(p.unusedRoles) && p.unusedRoles.every((x) => typeof x === 'string'))) out.push('unusedRoles is a list of roles');
  if (!days(p?.adminMaxIdleDays)) out.push('after how many days without a login is an administrator account a finding? (adminMaxIdleDays)');
  if (!days(p?.exportMaxAgeDays) || Number.isNaN(day(p?.exportedOn))) out.push('when was the list exported, and how old may it be? (exportedOn, exportMaxAgeDays)');
  return out;
}

const badDay = (v) => v !== '' && Number.isNaN(day(v));

/** One entry per user, with every role and the last login of all their rows. */
function usersOf(rows, { columns, roleSeparator = ';' }) {
  const users = new Map();
  for (const r of rows) {
    const name = r[columns.user].trim();
    const had = users.get(same(name)) ?? { name, roles: [], logins: [] };
    users.set(same(name), { ...had, roles: [...had.roles, ...r[columns.roles].split(roleSeparator).map(same).filter(Boolean)], logins: [...had.logins, r[columns.lastLogin].trim()] });
  }
  return [...users.values()];
}

const lastLogin = (user) => Math.max(...user.logins.filter((v) => v && !badDay(v)).map(day), -Infinity);
const idleDays = (user, on) => Math.floor((on - lastLogin(user)) / DAY);

/** A day that cannot be read matters only for an administrator whose other rows show no login within the limit. */
const loginUnknown = (user, p, on) => user.logins.some(badDay) && p.adminRoles.some((r) => user.roles.includes(same(r))) && idleDays(user, on) > p.adminMaxIdleDays;

function findingsOf(user, p, on) {
  const has = (role) => user.roles.includes(same(role));
  const out = p.neverTogether.filter(([a, b]) => has(a) && has(b)).map(([a, b]) => `${user.name}: holds "${a}" and "${b}"`);
  if (!p.adminRoles.some(has)) return out;
  if (loginUnknown(user, p, on)) return out;
  const last = lastLogin(user);
  if (last === -Infinity) return [...out, `${user.name}: an administrator who never logged in`];
  const idle = idleDays(user, on);
  return idle > p.adminMaxIdleDays ? [...out, `${user.name}: an administrator, last login ${idle} days ago, the limit is ${p.adminMaxIdleDays}`] : out;
}

function main(argv) {
  const opt = Object.fromEntries(argv.map((a, i) => [a, argv[i + 1]]).filter((_, i) => i % 2 === 0));
  const on = opt['--on'] === undefined ? day(new Date().toISOString()) : day(opt['--on']);
  if (![4, 6].includes(argv.length) || !opt['--users'] || !opt['--policy'] || Number.isNaN(on)) { console.error('usage: check-platform-access.mjs --users <export.csv> --policy <policy.json> [--on YYYY-MM-DD]'); return 2; }
  const p = JSON.parse(fs.readFileSync(opt['--policy'], 'utf8').replace(/^\uFEFF/, ''));
  const wrong = policyProblems(p);
  if (wrong.length) return unread(wrong);
  const age = Math.floor((on - day(p.exportedOn)) / DAY);
  if (age > p.exportMaxAgeDays || age < 0) return unread([age < 0 ? 'the list was exported in the future' : `export-stale: ${age} days old, the limit is ${p.exportMaxAgeDays}`]);
  const { header, rows, error } = parseCsv(fs.readFileSync(opt['--users'], 'utf8'));
  if (error) return unread([error]);
  const missing = Object.values(p.columns).filter((c) => !header.includes(c));
  if (missing.length) return unread(missing.map((c) => `the export has no column "${c}"`));
  if (!rows.length) return unread(['the export has no user']);
  const nameless = rows.flatMap((r, i) => (r[p.columns.user].trim() ? [] : [i + 1]));
  const users = usersOf(rows.filter((r) => r[p.columns.user].trim()), p);
  const known = new Set(usersOf(rows, p).flatMap((u) => u.roles));
  const unused = new Set((p.unusedRoles ?? []).map(same));
  const absent = [...new Set([...p.neverTogether.flat(), ...p.adminRoles])].filter((r) => !known.has(same(r)) && !unused.has(same(r)));
  const findings = users.flatMap((u) => findingsOf(u, p, on));
  for (const f of findings) console.log(oneLine(f));
  const undated = users.filter((u) => loginUnknown(u, p, on)).map((u) => `${u.name}: a last login does not start with a day as YYYY-MM-DD, so whether the account is idle is not known`);
  const holes = [...(nameless.length ? [`${nameless.length} data row${nameless.length === 1 ? ' has' : 's have'} no user, the first is ${nameless[0]}`] : []), ...undated, ...absent.map((r) => `nobody in the export holds "${r}": check how the platform writes it and what separates two roles; if nobody has it, add it to unusedRoles`)];
  if (holes.length) unread(holes);
  if (findings.length) return 1;
  if (holes.length) return 2;
  console.log(`${users.length} user${users.length === 1 ? '' : 's'}, no pair of roles and no idle administrator found. A right given outside these roles is not in the export.`);
  return 0;
}

runCheck(main, { notJson: 'the policy is not JSON' });
