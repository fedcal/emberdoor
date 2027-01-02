#!/usr/bin/env node
// Where does a Windows server differ from the policy this project owns, and is the old LAPS still in use? Judged from four
// files a person saved on the server.
//
//   node check-windows.mjs <export folder> [--json]
//
// Run it in the project: the policy is its register windows-policy, the accepted differences its register windows-exceptions.
// This program opens no connection and runs nothing on any server. Exit 0 every setting of the policy is kept or accepted, 1
// something differs or legacy LAPS is there, also when something else could not be read, 2 nothing was found and something could
// not be read, or no policy is recorded. What could not be read is always printed.
import fs from 'node:fs';
import path from 'node:path';
import { startedDirectly } from '../lib/entry.mjs';
import { NotMeasured } from '../lib/export.mjs';
import { loadKernel } from '../lib/kernel.mjs';
import { recorded } from '../lib/recorded.mjs';
import { legacyLaps, readAudit, readSecurity } from '../lib/windows-export.mjs';
import { compareSetting, exceptionFor } from '../lib/windows-policy.mjs';

const BOUNDARY = 'Boundary: this compares saved files with the settings your project asks for. It does not say that your policy is enough or that it matches a published baseline, and it does not read what a domain policy will change later.';
const LAPS = 'Legacy LAPS keeps the password of the local administrator in Active Directory in clear text, and is deprecated since Windows 11 23H2 (https://learn.microsoft.com/en-us/windows-server/identity/laps/laps-overview, read on 2026-12-31). Plan the move to Windows LAPS';

function folderFrom(argv) {
  const unknown = argv.find((a) => a.startsWith('-') && a !== '--json');
  if (unknown) throw new NotMeasured(`unknown option ${unknown}`);
  const names = argv.filter((a) => a !== '--json');
  if (names.length !== 1) throw new NotMeasured('give one folder, with the four files saved on the server');
  const dir = path.resolve(names[0]);
  if (!fs.statSync(dir, { throwIfNoEntry: false })?.isDirectory()) throw new NotMeasured(`${names[0]} is not a folder`);
  return dir;
}

/** One row of the policy against the export. */
function judgeRow(row, { security, audit, exceptions }) {
  const source = row.export === 'audit' ? audit : security;
  const got = compareSetting(row, row.export === 'audit' ? source.get(row.setting) : source.get(row.section, row.setting));
  if (got.kept) return { status: 'kept', message: got.message };
  const { accepted, refused } = exceptionFor(exceptions, { host: audit.host, policy: row.id, value: got.value });
  if (accepted) return { status: 'kept', message: `${got.message}, accepted by ${accepted.decidedBy} until ${accepted.expiresOn}: ${accepted.reason}` };
  return { status: 'finding', message: [`${got.message}. ${row.why}`, ...refused].join('. ') };
}

export async function check(argv, { now = Date.now(), root = process.cwd(), use = () => {} } = {}) {
  const out = { code: 2, host: null, results: [], unmeasured: [], boundary: BOUNDARY };
  const read = (fn, otherwise = null) => {
    try { return fn(); } catch (e) {
      if (!(e instanceof NotMeasured)) throw e;
      out.unmeasured.push(e.message);
      return otherwise;
    }
  };
  try {
    const { parsers, engine, values } = await loadKernel();
    use(values);
    const dir = folderFrom(argv);
    const laps = legacyLaps(dir, parsers);
    out.unmeasured.push(...laps.unread);
    out.results.push(...laps.signs.map((m) => ({ rule: 'legacy-laps', status: 'finding', message: `${m}. ${LAPS}` })));
    if (!laps.signs.length && !laps.unread.length) out.results.push({ rule: 'legacy-laps', status: 'kept', message: 'no sign of legacy LAPS' });
    const audit = read(() => readAudit(dir, parsers));
    out.host = audit?.host ?? null;
    const security = read(() => readSecurity(dir, parsers));
    const where = { root, on: engine.today(new Date(now)), engine };
    const policy = read(() => recorded('windows-policy', where), []);
    if (policy === null) out.unmeasured.push('no policy is recorded: write what you ask of your servers in the register windows-policy');
    const rows = (policy ?? []).map((p) => p.row);
    const wrong = (policy ?? []).filter((p) => p.problems.length);
    out.unmeasured.push(...wrong.map((p) => `the policy row ${p.row.id ?? 'without an id'} cannot be used: ${p.problems.join('; ')}`));
    const exceptions = read(() => recorded('windows-exceptions', { ...where, others: { 'windows-policy': rows } }), []) ?? [];
    if (audit && security) {
      for (const { row } of (policy ?? []).filter((p) => !p.problems.length)) {
        const got = read(() => judgeRow(row, { security, audit, exceptions }));
        if (got) out.results.push({ rule: row.id, ...got });
      }
    }
  } catch (e) {
    out.unmeasured.push(e instanceof NotMeasured ? e.message : `the check stopped: ${e.message}`);
  }
  out.code = out.results.some((r) => r.status === 'finding') ? 1 : out.unmeasured.length || !out.results.length ? 2 : 0;
  return out;
}

function print(out, clean) {
  const line = (s) => console.log(clean(s));
  if (out.host) line(`Server: ${out.host}`);
  for (const [status, label] of [['finding', 'DIFFERS'], ['kept', 'kept']]) for (const r of out.results.filter((x) => x.status === status)) line(`${label}  ${r.rule}: ${r.message}`);
  for (const u of out.unmeasured) line(`NOT MEASURED  ${u}`);
  line(['Every setting your policy names is kept or accepted.', `Something differs from your policy.${out.unmeasured.length ? ' Something else was not measured, see above.' : ''}`, 'COULD NOT MEASURE: this is not a clean answer.'][out.code]);
  line(out.boundary);
}

if (startedDirectly(import.meta.url)) {
  const argv = process.argv.slice(2);
  let printer = { clean: (s) => String(s).replace(/[\p{Cc}\p{Cf}]/gu, ' '), printJson: (v) => JSON.stringify(v, null, 2) };
  const out = await check(argv, { use: (values) => { printer = values; } });
  if (argv.includes('--json')) console.log(printer.printJson(out));
  else print(out, printer.clean);
  process.exitCode = out.code;
}
