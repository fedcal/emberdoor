#!/usr/bin/env node
// What is missing on an Ubuntu or Debian host, judged from output a person saved on it.
//
//   node check-host.mjs <export folder> [--json]
//
// The folder is the one collect-host.sh makes. This program opens no connection and runs nothing on
// any host. Run it in the project: a container port is accepted as public only by a whole, unexpired row
// of the project's register public-ports. Exit 0 every rule is kept, 1 something is missing, 2 something could not be read (the
// findings are still printed). 1 wins over 2.
import fs from 'node:fs';
import path from 'node:path';
import { startedDirectly } from '../lib/entry.mjs';
import { NotMeasured, SAVED, openExport } from '../lib/export.mjs';
import { readAdded } from '../lib/firewall.mjs';
import { judge } from '../lib/host-rules.mjs';
import { loadKernel } from '../lib/kernel.mjs';
import { isDay } from '../lib/plain-values.mjs';
import { exceptionFor, readPublicPorts } from '../lib/public-ports.mjs';

const BOUNDARY = 'Boundary: this describes the saved output at the moment it was collected. It does not say the host is secure, and it reads only the rules listed above.';
const FIXES = 'skills/audit-linux-host/references/fixes.md';
const DAY_MS = 86_400_000;
/** The only rule a person can accept an exception to. */
const PORTS = 'docker-behind-the-firewall';
const { rules: RULES } = JSON.parse(fs.readFileSync(new URL('../data/host-rules.json', import.meta.url), 'utf8'));
function folderFrom(argv) {
  const unknown = argv.find((a) => a.startsWith('-') && a !== '--json');
  if (unknown) throw new NotMeasured(`unknown option ${unknown}`);
  const names = argv.filter((a) => a !== '--json');
  if (names.length !== 1) throw new NotMeasured('give one folder, the one collect-host.sh made');
  const dir = path.resolve(names[0]);
  if (!fs.statSync(dir, { throwIfNoEntry: false })?.isDirectory()) throw new NotMeasured(`${names[0]} is not a folder`);
  return dir;
}

function collectedOn(exported, now) {
  const [text = ''] = exported.lines('date.txt') ?? [];
  const at = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(text) && isDay(text.slice(0, 10)) ? Date.parse(text) : NaN;
  if (Number.isNaN(at)) throw new NotMeasured(`date.txt does not hold the time of the collection${text ? `: it says ${text}` : ''}`);
  if (at > now + DAY_MS) throw new NotMeasured(`the export is dated ${text}, in the future: one of the two clocks is wrong`);
  return { on: text, days: Math.max(0, Math.floor((now - at) / DAY_MS)) };
}

function system(exported) {
  const lines = exported.lines('os-release.txt') ?? [];
  const value = (key) => lines.map((l) => new RegExp(`^${key}=(.*)$`).exec(l)?.[1].replace(/^"|"$/g, '')).find(Boolean);
  const id = value('ID');
  if (id !== 'ubuntu' && id !== 'debian') throw new NotMeasured(`the system is ${id ?? 'not named'}: these rules are for Ubuntu and Debian`);
  return value('PRETTY_NAME') ?? id;
}

function hostName(exported) {
  const lines = exported.lines('host.txt') ?? [];
  if (lines.length !== 1 || !/^\S+$/.test(lines[0])) throw new NotMeasured('host.txt does not hold the name of the host');
  return lines[0];
}

/** The whole answer as data. Never throws for anything the export holds. */
export async function check(argv, { now = Date.now(), root = process.cwd(), use = () => {} } = {}) {
  const out = { code: 2, host: null, system: null, collected: null, results: [], unmeasured: [], boundary: BOUNDARY };
  let mayBeAccepted = false;
  const read = (fn, otherwise = null) => {
    try { return fn(); } catch (e) {
      if (!(e instanceof NotMeasured)) throw e;
      out.unmeasured.push(e.message);
      return otherwise;
    }
  };
  try {
    // The kernel first: it is what prints a wrong folder name safely.
    const { parsers, engine, values } = await loadKernel();
    use(values);
    const dir = folderFrom(argv);
    const exported = openExport(dir, parsers);
    out.host = read(() => hostName(exported));
    out.collected = read(() => collectedOn(exported, now));
    out.system = read(() => system(exported));
    // Exceptions that cannot be read accept nothing. The ports are still shown, and alone they are not a sure finding.
    const recorded = read(() => readPublicPorts({ root, on: engine.today(new Date(now)), engine }));
    mayBeAccepted = recorded === null || (out.host === null && recorded.length > 0);
    for (const name of SAVED) read(() => exported.lines(name));
    out.unmeasured.push(...exported.strays());
    // While ufw runs no rule needs the waiting rules, so their shape is looked at here.
    read(() => {
      const added = exported.lines('ufw-added.txt');
      if (added && !readAdded(added)) throw new NotMeasured('ufw-added.txt does not look like the output of ufw show added');
    });
    out.results = judge(RULES, exported, parsers, (port) => exceptionFor(recorded ?? [], out.host, port));
  } catch (e) {
    out.unmeasured.push(e instanceof NotMeasured ? e.message : `the check stopped: ${e.message}`);
  }
  const has = (status) => out.results.some((r) => r.status === status);
  const sure = out.results.some((r) => r.status === 'finding' && !(mayBeAccepted && r.rule === PORTS));
  out.code = sure ? 1 : out.unmeasured.length || has('finding') || has('not-measured') || !out.results.length ? 2 : 0;
  return out;
}

function print(out, clean) {
  const line = (s) => console.log(clean(s));
  if (out.host) line(`Host: ${out.host}`);
  if (out.system) line(`System: ${out.system}`);
  if (out.collected) line(`Collected: ${out.collected.on}, ${out.collected.days} day(s) ago`);
  for (const [status, label] of [['finding', 'MISSING'], ['not-measured', 'NOT MEASURED'], ['kept', 'kept']]) {
    for (const r of out.results.filter((x) => x.status === status)) {
      line(`${label}  ${r.rule}: ${r.message}`);
      if (status !== 'finding') continue;
      const { why, source } = RULES.find((x) => x.id === r.rule);
      line(`  why: ${why}`);
      line(`  source: ${source.title}, ${source.url} (read on ${source.checkedOn})`);
      line(`  fix, and the way back in: ${FIXES}, section ${r.rule}`);
    }
  }
  for (const u of out.unmeasured) line(`NOT MEASURED  ${u}`);
  const n = (status) => out.results.filter((r) => r.status === status).length;
  line(`${n('finding')} missing, ${n('kept')} kept, ${n('not-measured') + out.unmeasured.length} not measured.`);
  line(out.boundary);
}

if (startedDirectly(import.meta.url)) {
  const argv = process.argv.slice(2);
  // Without the kernel nothing of the export was read, so there is nothing of it to clean.
  let printer = { clean: (s) => String(s).replace(/[\p{Cc}\p{Cf}]/gu, ' '), printJson: (v) => JSON.stringify(v, null, 2) };
  const out = await check(argv, { use: (values) => { printer = values; } });
  if (argv.includes('--json')) console.log(printer.printJson(out));
  else print(out, printer.clean);
  process.exitCode = out.code;
}
