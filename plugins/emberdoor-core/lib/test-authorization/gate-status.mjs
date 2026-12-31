/**
 * What a person should see about the gate without asking: is it off, and which permission is open now?
 *
 *   gateStatus(root, kernel, now)   { lines: [text], disabled }; no line when it is on and nothing is open
 *
 * Used at the start of each session, by `emberdoor doctor` and by test-authorization-status.mjs of emberdoor-security.
 */
import { auditFile, countDisabled, readSwitch } from './gate-switch.mjs';
import { governing } from './governing.mjs';

export function gateStatus(cwd, kernel, now = new Date()) {
  const { root, folders, problem } = governing(cwd, kernel);
  if (!root) return { lines: [], disabled: false };
  const gate = readSwitch(folders);
  const lines = [];
  if (problem) lines.push(`test-authorization gate on, and it refuses every active test: ${problem}`);
  if (gate.problem) lines.push(`test-authorization gate on: ${gate.problem}`);
  if (gate.disabled) {
    const { runs, unread } = countDisabled(auditFile(kernel.stateBase(root)));
    lines.push(`test-authorization gate DISABLED: ${gate.reason} (since ${gate.since}, ${runs === null ? 'runs could not be counted' : `${runs} runs recorded`}${unread ? `, ${unread} lines of the record cannot be read` : ''})`);
  }
  const permissions = kernel.readRegister('test-authorisations', { root, now });
  const at = now.getTime();
  const bad = new Set(permissions.findings.map((f) => f.id));
  for (const row of permissions.rows.filter((r) => r.state === 'in-force' && !bad.has(String(r.id)))) {
    if (kernel.instant(row.validFrom) <= at && at <= kernel.instant(row.validTo)) lines.push(`permission ${row.id} for active tests on ${row.client} is open until ${row.validTo}`);
  }
  return { lines, disabled: gate.disabled };
}
