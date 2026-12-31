/**
 * Receipts as the kernel's hook writes them on a developer's machine, for one commit of a clone.
 *
 *   receiptFor(commit, edit)          a verified receipt with nothing uncommitted, changed by `edit`
 *   keepReceipt(root, receipt, slot)  where the hook keeps it: scratch/receipts/<session>/<slot>.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { CORE } from './project.mjs';

const VERIFIED = JSON.parse(fs.readFileSync(path.join(CORE, 'test', 'fixtures', 'receipts', 'verified.json'), 'utf8'));
/** What must never reach the record: a path, a user name, an argument and the id of the session. */
export const PRIVATE = ['/Users/mario.rossi/orders/backend', 'mario.rossi', '-Dtest=OrderServiceTest', 'session-9f3a', 'src/secret-plan.js'];

export function receiptFor(commit, edit = () => {}) {
  const r = structuredClone(VERIFIED);
  Object.assign(r, { createdAt: '2026-12-01T08:45:00.000Z', session: PRIVATE[3], producedBy: PRIVATE[0] });
  r.git = { commit, baseCommit: null, changedFiles: [] };
  r.lastEdit.file = PRIVATE[4];
  r.commands[0].command = `cd ${PRIVATE[0]} && mvn test ${PRIVATE[2]}`;
  r.commands[0].runner = 'junit';
  r.limitations = [`Run by ${PRIVATE[1]}`];
  edit(r);
  return r;
}

export function keepReceipt(root, receipt, slot = 'main') {
  const dir = path.join(root, '.emberdoor', 'scratch', 'receipts', 'one');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${slot}.json`), JSON.stringify(receipt));
}
