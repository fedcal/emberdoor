#!/usr/bin/env node
/**
 * PreToolUse(mcp__*): a message a project declared as needing approval is not sent without one (ROADMAP M25,
 * REQ-ECCS-023), nor with a phrase its voice profile bans when the profile says `"action": "block"`.
 *
 * Off until the project declares `marketing.outbound.requireApproval`: `{ "<channel class>": ["<tool>", "<prefix>*"] }`.
 * It denies, and never allows: the answer of the connector gate still applies to a send that passes here. An approval
 * is claimed before the call runs, so a send that then fails needs a new approval.
 */
import { claimDelivery } from '../lib/approvals.mjs';
import { records, voiceFindings } from '../lib/copy-rule.mjs';
import { answer, gate, isObject, refuseUnread } from '../lib/gate.mjs';

const FIELDS = ['subject', 'title', 'text', 'body', 'message', 'content', 'caption', 'html', 'comment'];
const declared = (configs) => configs.flatMap((c) => Object.entries(isObject(c.outbound?.requireApproval) ? c.outbound.requireApproval : {}));
const matches = (pattern, tool) => typeof pattern === 'string' && (pattern.endsWith('*') ? tool.startsWith(pattern.slice(0, -1)) : tool === pattern);

gate({ hook: 'guard-outbound', id: 'marketing-outbound-approval', watched: (configs) => declared(configs).length > 0 }, ({ input, chain, configs }) => {
  const tool = input.tool_name;
  const channels = [...new Set(declared(configs).filter(([, tools]) => Array.isArray(tools) && tools.some((p) => matches(p, tool))).map(([channel]) => channel))];
  if (!channels.length) return;
  if (!isObject(input.tool_input)) refuseUnread('guard-outbound', 'tool_input is missing or not an object');
  const deny = (why) => answer('deny', `Emberdoor gate \`marketing-outbound-approval\`: ${why}.\n`
    + 'A person approves a message at a terminal: node "<emberdoor-marketing>/scripts/approve-message.mjs" <draft file> --channel <class> --by <who> --prepared-by <who>.');
  const text = FIELDS.map((f) => input.tool_input[f]).filter((v) => typeof v === 'string' && v).join('\n');
  if (!text) deny(`${tool} carries no text this gate can read, so no approval can be matched to it`);
  const root = chain[0];
  const places = Object.assign({}, ...configs.map((c) => c.paths));
  const { voice } = records(root, places);
  const banned = voice?.action === 'block' ? voiceFindings(text, voice) : [];
  if (banned.length) deny(`the voice profile refuses this text: ${banned[0].detail} (line ${banned[0].line})`);
  const receipts = configs.map((c) => c.outbound?.receipts).find((v) => typeof v === 'string');
  for (const channel of channels) {
    const result = claimDelivery(root, { text, channel, tool, receipts, toolUseId: input.tool_use_id ?? null });
    if (result.refused) deny(result.refused);
  }
});
