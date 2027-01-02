#!/usr/bin/env node
// Would this cloud-init file leave a new Ubuntu or Debian server as the host rules ask, without locking its owner out?
//
//   node check-first-boot.mjs <user data file> [--json]
//
// It reads one file. It creates no server, opens no connection and runs nothing of what the file says. Exit 0 every rule is
// kept, 1 something is missing or in the wrong order, also when something else could not be read, 2 nothing was found and
// something could not be read. What could not be read is always printed.
import fs from 'node:fs';
import { startedDirectly } from '../lib/entry.mjs';
import { NotMeasured } from '../lib/export.mjs';
import { asExport, followFirewall, keyNote, readUserData, restartProblem } from '../lib/first-boot.mjs';
import { judge } from '../lib/host-rules.mjs';
import { loadKernel } from '../lib/kernel.mjs';
import { readSsh } from '../lib/ssh.mjs';

const BOUNDARY = 'Boundary: this reads what the file asks for, before any server exists. It does not say that the image or the provider does it. After the first boot, collect the host and run check-host.mjs.';
const MAX_BYTES = 256 * 1024;
const { rules: ALL } = JSON.parse(fs.readFileSync(new URL('../data/host-rules.json', import.meta.url), 'utf8'));
// Whether a restart is pending is a fact of a running host: here the file is asked whether it restarts when needed.
const RULES = ALL.filter((r) => r.id !== 'reboot-pending');

function fileFrom(argv) {
  const unknown = argv.find((a) => a.startsWith('-') && a !== '--json');
  if (unknown) throw new NotMeasured(`unknown option ${unknown}`);
  const names = argv.filter((a) => a !== '--json');
  if (names.length !== 1) throw new NotMeasured('give one file, the user data of the server');
  if (!fs.statSync(names[0], { throwIfNoEntry: false })?.isFile()) throw new NotMeasured(`${names[0]} is not a file`);
  if (fs.statSync(names[0]).size > MAX_BYTES) throw new NotMeasured(`${names[0]} is larger than ${MAX_BYTES} bytes`);
  return fs.readFileSync(names[0]);
}

export async function check(argv, { use = () => {} } = {}) {
  const out = { code: 2, results: [], unmeasured: [], notes: [], boundary: BOUNDARY };
  try {
    const { parsers, values } = await loadKernel();
    use(values);
    const config = readUserData(fileFrom(argv), parsers);
    const exported = asExport(config, parsers);
    const add = (rule, status, message) => out.results.push({ rule, status, message });
    let firewall = null;
    try {
      const { ports } = readSsh(exported, parsers);
      firewall = followFirewall(exported.commands, ports);
      exported.waiting(firewall.added);
      if (firewall.locked.length) firewall.locked.forEach((m) => add('ssh-let-in-first', 'finding', m));
      else add('ssh-let-in-first', 'kept', 'no step closes the firewall before SSH is let in');
    } catch (e) {
      if (!(e instanceof NotMeasured)) throw e;
      add('ssh-let-in-first', 'not-measured', e.message);
    }
    exported.firewall = () => {
      if (!firewall) throw new NotMeasured('the steps of the firewall could not be followed');
      return firewall;
    };
    if (firewall && !exported.packages.includes('ufw')) out.notes.push('ufw is not among the packages: Debian images often come without it.');
    out.results.push(...judge(RULES, exported, parsers, () => ({ accepted: null, refused: [] })));
    const restart = restartProblem(config);
    add('restart-after-update', restart ? 'finding' : 'kept', restart ?? 'a restart follows when an update asks for one');
    const note = keyNote(config);
    if (note) out.notes.push(note);
  } catch (e) {
    out.unmeasured.push(e instanceof NotMeasured ? e.message : `the check stopped: ${e.message}`);
  }
  const has = (status) => out.results.some((r) => r.status === status);
  out.partial = out.unmeasured.length > 0 || has('not-measured') || !out.results.length;
  out.code = has('finding') ? 1 : out.partial ? 2 : 0;
  return out;
}

function print(out, clean) {
  const line = (s) => console.log(clean(s));
  for (const [status, label] of [['finding', 'MISSING'], ['not-measured', 'NOT MEASURED'], ['kept', 'kept']]) {
    for (const r of out.results.filter((x) => x.status === status)) line(`${label}  ${r.rule}: ${r.message}`);
  }
  for (const u of out.unmeasured) line(`NOT MEASURED  ${u}`);
  for (const n of out.notes) line(`Note: ${n}`);
  line(['The file asks for everything the rules want.', `Do not use this file yet: something is missing or in the wrong order.${out.partial ? ' Something else was not measured, see above.' : ''}`, 'COULD NOT MEASURE: this is not a clean answer.'][out.code]);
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
