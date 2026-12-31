#!/usr/bin/env node
/**
 * PreToolUse(Write|Edit): outbound copy of a company, checked as it is written (ROADMAP M25, REQ-K410B-018).
 *
 * It asks and never refuses a write for what the copy says: a claim with no row in the claim file, a phrase the voice
 * profile bans, a comparison that names a competitor of the register (also left as a signal for emberdoor-legal), or a
 * register row that has expired. It is off until the project declares `marketing.paths.copy`, and
 * `marketing.copyGuard: false` switches it off. The one deny is for a call it cannot read.
 *
 * It reads words, not meaning, and only the text being added: silence is not a claim being true.
 */
import crypto from 'node:crypto';
import path from 'node:path';
import { copyFindings, isCopy, MAX_HOOK_SCAN, records } from '../lib/copy-rule.mjs';
import { answer, gate, isObject, refuseUnread } from '../lib/gate.mjs';
import { readPlain, safeWrite } from '../lib/safe-write.mjs';
import { stateBase } from '../lib/state-folders.mjs';

const copyPaths = (configs) => configs.flatMap((c) => (Array.isArray(c.paths?.copy) ? c.paths.copy : []));

/** The lines an Edit adds: a claim that was there already is not asked about again. */
function added(input) {
  const pairs = Array.isArray(input.edits) ? input.edits.filter(isObject) : [input];
  return pairs.flatMap((e) => {
    if (typeof e.new_string !== 'string') return [];
    const before = new Set(String(e.old_string ?? '').split('\n').map((l) => l.trim()));
    return e.new_string.split('\n').filter((l) => !before.has(l.trim()));
  }).join('\n');
}

/** One signal.v1 for each comparison seen, in a list of at most three. */
function leaveSignals(root, rel, comparisons) {
  const file = path.join(stateBase(root), 'blackboard', 'marketing', 'marketing-copy.signals.json');
  let list = [];
  try { list = JSON.parse(readPlain(file)); } catch { /* the first one */ }
  if (!Array.isArray(list)) return;
  for (const c of comparisons) {
    const id = `comparative-${crypto.createHash('sha256').update(`${rel}\n${c.detail}`).digest('hex').slice(0, 12)}`;
    if (list.length >= 3 || list.some((s) => s?.id === id)) continue;
    list.push({
      schema: 'signal.v1', producedBy: 'marketing-copy.signals', id, domain: 'legal', suggestedOwner: 'emberdoor-legal',
      claim: `Outbound copy in ${rel} compares with ${c.competitor}.`.slice(0, 300), basis: 'observed',
      evidence: [{ kind: 'file', ref: rel, excerpt: c.detail.slice(0, 600) }],
      asksFor: 'May this comparison be published as it is worded, and what must stand beside it?',
      urgency: 'before-release', trigger: 'the outbound copy gate read a comparison that names a competitor',
    });
  }
  if (list.length) safeWrite(root, file, `${JSON.stringify(list, null, 2)}\n`);
}

gate({
  hook: 'guard-copy',
  id: 'marketing-copy',
  watched: (configs) => copyPaths(configs).length > 0,
  off: (configs) => configs.every((c) => c.copyGuard === false),
}, ({ input, chain, configs }) => {
  const tool = input.tool_name;
  if (tool !== 'Write' && tool !== 'Edit') return;
  const ti = input.tool_input;
  if (!isObject(ti) || typeof ti.file_path !== 'string') refuseUnread('guard-copy', 'tool_input.file_path is missing');
  const paths = copyPaths(configs);
  let root = null;
  let rel = null;
  for (const dir of chain) {
    const from = path.relative(dir, path.resolve(dir, ti.file_path)).replace(/\\/g, '/');
    if (isCopy(from, paths)) { root = dir; rel = from; break; }
  }
  if (!root) return;
  if (tool === 'Write' ? typeof ti.content !== 'string' : typeof ti.new_string !== 'string' && !Array.isArray(ti.edits)) {
    refuseUnread('guard-copy', 'the text being written is missing');
  }
  const text = tool === 'Write' ? ti.content : added(ti);
  if (!text) return;
  const places = Object.assign({}, ...configs.map((c) => c.paths));
  const found = copyFindings(text, records(root, places), MAX_HOOK_SCAN);
  if (!found.length) return;
  const comparisons = found.filter((f) => f.kind === 'comparative');
  if (comparisons.length) try { leaveSignals(root, rel, comparisons); } catch { /* the question below is still asked */ }
  const shown = found.slice(0, 6).map((f, i) => `${i + 1}. [${f.kind}] ${f.detail}`).join('\n');
  answer('ask', `Emberdoor gate \`marketing-copy\`: ${found.length} thing(s) to settle in \`${rel}\` before this copy goes out.\n`
    + `${shown}\n`
    + 'Approve if each is right. A claim is settled by a row in the claim file (marketing.paths.claims, default marketing/claims.json): '
    + 'its words, a source and the day it was read. To switch the gate off: {"marketing":{"copyGuard":false}}.');
});
