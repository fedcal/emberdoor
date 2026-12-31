// The approval ledger for messages an agent drafts (ROADMAP M25, REQ-ECCS-023). An approval binds the sha256 of the
// exact text to one channel class and its recipients; a delivery claims it once, with a receipt. An edited text has another sha256, so
// its approval does not hold for it.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { readPlain, safeAppend, safeWrite } from './safe-write.mjs';
import { stateBase } from './state-folders.mjs';

export const hashOf = (text) => crypto.createHash('sha256').update(String(text).replace(/\r\n/g, '\n').trimEnd()).digest('hex');
/** The recipients as one value: order and repetition do not change where a message goes. */
export const addressOf = (to) => [...new Set((Array.isArray(to) ? to : String(to ?? '').split(',')).map((v) => String(v).trim()).filter(Boolean))].sort().join(',');
export const ledgerFile = (root) => path.join(stateBase(root), 'outbound', 'approvals.jsonl');

export function approvals(root) {
  let raw;
  try { raw = readPlain(ledgerFile(root)); } catch { return []; }
  return raw.split('\n').flatMap((line) => {
    try { const row = JSON.parse(line); return typeof row?.sha256 === 'string' && typeof row.id === 'string' ? [row] : []; } catch { return []; }
  });
}

/** Record one approval of the text of `draft`. `two` is true when the preparer may not approve. */
export function approve(root, { draft, channel, to = '', by, preparedBy, two = false, at = new Date().toISOString() }) {
  if (!channel || !by || !preparedBy) throw new Error('--channel, --by and --prepared-by are all needed');
  if (two && by.trim().toLowerCase() === preparedBy.trim().toLowerCase()) throw new Error('the person who prepared the message may not approve it at this scale');
  const sha256 = hashOf(fs.readFileSync(path.resolve(root, draft), 'utf8'));
  const row = { id: `${sha256.slice(0, 16)}-${channel}-${Date.parse(at)}`.replace(/[^\w-]/g, '_'), sha256, channel, to: addressOf(to), draft, by, preparedBy, at };
  safeAppend(root, ledgerFile(root), `${JSON.stringify(row)}\n`);
  return row;
}

/**
 * Take the one delivery claim of an approval for `text` on `channel`: `{ ok }`, or `{ refused }` with why.
 * The receipt is created only if it does not exist, so of two sends at once one gets it.
 */
export function claimDelivery(root, { text, to = [], channel, tool, receipts, toolUseId = null }) {
  const sha256 = hashOf(text);
  const rows = approvals(root).filter((r) => r.channel === channel);
  const matching = rows.filter((r) => r.sha256 === sha256);
  if (!matching.length) {
    return { refused: rows.length
      ? `approval epoch mismatch: the approvals for ${channel} are for another text than this one (sha256 ${sha256.slice(0, 12)})`
      : `no approval for this text on ${channel} (sha256 ${sha256.slice(0, 12)})` };
  }
  const address = addressOf(to);
  const here = matching.filter((r) => (r.to ?? '') === address);
  if (!here.length) return { refused: `this text is approved on ${channel} for another recipient than "${address.slice(0, 80)}"` };
  const folder = receipts ? path.resolve(root, receipts) : path.join(stateBase(root), 'outbound', 'receipts');
  for (const row of here) {
    const receipt = { approval: row.id, sha256, channel, to: address, tool, toolUseId, approvedBy: row.by, preparedBy: row.preparedBy, claimedAt: new Date().toISOString() };
    try {
      safeWrite(root, path.join(folder, `${row.id}.json`), `${JSON.stringify(receipt)}\n`, { exclusive: true });
      return { ok: row };
    } catch (error) {
      if (error?.code !== 'EEXIST') throw error;
    }
  }
  return { refused: 'this approval has already been used for one delivery: a new send needs a new approval' };
}
