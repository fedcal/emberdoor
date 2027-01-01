/**
 * The gate of active security tests, as other plugins use it (docs/adr/0004-engagement-gate.md). The work is in lib/test-authorization/;
 * plugins load this file through their own loader and never reach into that folder.
 *
 *   gateTools                          the readers of the kernel that lib/test-authorization/ is given
 *   gateRegisters()                    their descriptions, for a register of another plugin that points at them
 *   readGateRegister(id, opts)         one of the registers the gates read, from the description this plugin ships
 *   judgePlannedTest(test, opts)       judgePlanned, with `unsure` on each reason that means "could not tell"
 *   authorizationOf(row)               a row of test-authorisations as the contract test-authorization.v1
 *   shownByHand(command)               a command a person typed, without its secrets
 *
 * Node standard library only.
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { cidrContains, cidrOverlaps, parseCidr } from './parse/index.mjs';
import { loadSchema, validate } from './emberdoor.mjs';
import { commandRulesText } from './heredoc-data.mjs';
import { nestedCommands } from './nested-commands.mjs';
import { instant, normal, show } from './register-values.mjs';
import { checkRegister, readRows, rowsFile, today } from './registers.mjs';
import { noticesFor } from './reserved-acts.mjs';
import { safeAppend, safeMkdir } from './safe-write.mjs';
import { withoutComments, withoutPwshComments } from './shell-comments.mjs';
import { normalisePwsh } from './shell-pwsh.mjs';
import { shownCommand, withoutSecrets } from './shown-command.mjs';
import { stateBase, stateBases } from './state-folders.mjs';
import { expandBraces, quoteReadings, tokenize } from './switchboard-write.mjs';
import { UNCLEAR } from './test-authorization/authorisation.mjs';
import { findRuns } from './test-authorization/command-runs.mjs';
import { judgePlanned } from './test-authorization/planned-test.mjs';
import { maskAddress } from './test-authorization/program-words.mjs';
import { loadPrograms } from './test-authorization/programs.mjs';
import { gateStatus as statusWith } from './test-authorization/gate-status.mjs';

export { auditFile } from './test-authorization/gate-switch.mjs';
export { authorizationOf } from './test-authorization/contract.mjs';
export { covers, parseExclusion, parseTarget } from './test-authorization/targets.mjs';

const GATE_REGISTERS = Object.freeze(['test-authorisations', 'security-tests', 'production-changes']);

/** The descriptions are read from this plugin itself: a project cannot bring its own, and no setting can switch them off. */
export const gateRegisters = () => new Map(GATE_REGISTERS.map((name) => {
  const file = fileURLToPath(new URL(`../registers/${name}.json`, import.meta.url));
  return [name, { d: JSON.parse(fs.readFileSync(file, 'utf8')), plugin: 'emberdoor-core', file }];
}));

export function readGateRegister(id, { root, now = new Date() }) {
  const registers = gateRegisters();
  const { d } = registers.get(id);
  const place = rowsFile(root, id);
  const read = place.file ? readRows(place.file, d) : {};
  return { ...checkRegister(id, { root, on: today(now), loaded: { registers, problems: [], agents: new Set() } }), rows: read.rows ?? [], notices: noticesFor(d.regulated) };
}

function contractErrors(id, data) {
  const loaded = loadSchema(id);
  return loaded ? validate(loaded.schema, data, { schemaDir: loaded.dir }) : [`#: the contract ${id} is missing from this installation`];
}

export const gateTools = Object.freeze({
  contractErrors,
  cidrContains, cidrOverlaps, parseCidr, instant, normal, show, rowsFile, safeAppend, safeMkdir, stateBase, stateBases, shownCommand, withoutSecrets,
  tokenize, quoteReadings, expandBraces, nestedCommands, commandRulesText, withoutComments, withoutPwshComments, normalisePwsh, readRegister: readGateRegister,
});

export const gateStatus = (cwd, now) => statusWith(cwd, gateTools, now);

/** What `emberdoor doctor` says: nothing while the gate is on and no permission is open. */
export const authorizationChecks = (root) => gateStatus(root).lines.map((label) => ({ status: 'note', label, detail: '' }));

export function judgePlannedTest(planned, { tests, authorisations, now }) {
  const verdict = judgePlanned(planned, { tests, authorisations, now, kernel: gateTools });
  return { ...verdict, reasons: verdict.reasons.map((r) => (UNCLEAR.has(r.rule) ? { ...r, unsure: true } : r)) };
}

export function shownByHand(command) {
  const runs = findRuns(String(command), {}, loadPrograms(), gateTools);
  return runs.length ? runs.map((r) => r.shown).join('; ') : shownCommand(String(command).split(/\s+/).map(maskAddress));
}
