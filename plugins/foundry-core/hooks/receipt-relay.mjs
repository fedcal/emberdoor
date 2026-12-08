#!/usr/bin/env node
/**
 * PostToolUse on the subagent tool — tell the parent what its subagent could not verify
 * (ROADMAP M94).
 *
 * A SubagentStop block is addressed to the subagent. When the subagent then returns without a
 * `verified` receipt — it restated its claim as unverified, or the runtime let it stop — the
 * parent would read its reply with nothing to say the claim was stopped. This hook reads the
 * receipts hooks/stop-verify.mjs kept for the session and adds each unverified one to the
 * parent's context, once. It never blocks.
 */
import fs from 'node:fs';
import { readHookInput, projectRoot, config, addContext, noOpinion, foundryInitialised } from '../lib/foundry.mjs';
import { readReceipts } from '../lib/receipt.mjs';

const input = await readHookInput();
const root = projectRoot(input.cwd);
if (!foundryInitialised(root)) noOpinion();
const cfg = config(root);
if (!cfg.verifyOnStop || cfg.enforcement === 'off' || cfg.verify.gate === 'phrase' || cfg.verify.subagents === false) noOpinion();

const pending = readReceipts(root, input.session_id).filter(({ receipt, file }) => receipt?.event === 'SubagentStop'
  && !['verified', 'accepted'].includes(receipt.state) && !fs.existsSync(`${file}.relayed`));
if (!pending.length) noOpinion();

const lines = pending.map(({ receipt, slot }) => {
  const what = receipt.state === 'blocked' ? receipt.reason : 'it stopped without running a verification command after its last edit';
  return `- ${receipt.agent ?? 'subagent'} (${slot}): ${receipt.state} — ${what}`;
});
for (const { file } of pending) {
  try { fs.writeFileSync(`${file}.relayed`, ''); } catch { /* told again next time rather than never */ }
}
addContext('PostToolUse',
  'Foundry gate `verify-before-claiming`: a subagent\'s completion claim has no verified receipt.\n' +
  `${lines.join('\n')}\n` +
  'Treat that work as unverified: run the project verification yourself before reporting it as done.');
