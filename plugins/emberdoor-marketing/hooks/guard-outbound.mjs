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
/** Keys that say where it goes. Their values are bound to the approval. */
const ADDRESS = /^(?:to|cc|bcc|channel|channel_?id|chat|chat_?id|recipients?|user_?id|email|to_email|thread_?ts|thread_?id|reply_to)$/i;
const flat = (v) => (Array.isArray(v) ? v.flatMap(flat) : [v]);

/** `{ text, to }`, or `{ unread }`: the first argument that may carry words or a place and is not read. */
function read(args) {
  const to = [];
  for (const [key, value] of Object.entries(args)) {
    if (typeof value === 'boolean' || typeof value === 'number' || value === null || value === '' || (Array.isArray(value) && !value.length)) continue;
    if (FIELDS.includes(key) && typeof value === 'string') continue;
    if (ADDRESS.test(key) && flat(value).every((v) => typeof v === 'string' || typeof v === 'number')) { to.push(...flat(value).map(String)); continue; }
    return { unread: key };
  }
  return { text: FIELDS.map((f) => args[f]).filter((v) => typeof v === 'string' && v).join('\n'), to };
}
const declared = (configs) => configs.flatMap((c) => Object.entries(isObject(c.outbound?.requireApproval) ? c.outbound.requireApproval : {}));
const matches = (pattern, tool) => typeof pattern === 'string' && (pattern.endsWith('*') ? tool.startsWith(pattern.slice(0, -1)) : tool === pattern);

gate({ hook: 'guard-outbound', id: 'marketing-outbound-approval', watched: (configs) => declared(configs).length > 0 }, ({ input, chain, configs }) => {
  const tool = input.tool_name;
  const channels = [...new Set(declared(configs).filter(([, tools]) => Array.isArray(tools) && tools.some((p) => matches(p, tool))).map(([channel]) => channel))];
  if (!channels.length) return;
  if (!isObject(input.tool_input)) refuseUnread('guard-outbound', 'tool_input is missing or not an object');
  const deny = (why) => answer('deny', `Emberdoor gate \`marketing-outbound-approval\`: ${why}.\n`
    + 'A person approves a message at a terminal: node "<emberdoor-marketing>/scripts/approve-message.mjs" <draft file> --channel <class> --to <recipient, or several with commas> --by <who> --prepared-by <who>.');
  const { text, to, unread } = read(input.tool_input);
  if (unread) deny(`${tool} carries "${String(unread).slice(0, 40)}", which this gate does not read, so no approval can cover it`);
  if (!text) deny(`${tool} carries no text this gate can read, so no approval can be matched to it`);
  const root = chain[0];
  const places = Object.assign({}, ...configs.map((c) => c.paths));
  const { voice } = records(root, places);
  const banned = voice?.action === 'block' ? voiceFindings(text, voice) : [];
  if (banned.length) deny(`the voice profile refuses this text: ${banned[0].detail} (line ${banned[0].line})`);
  const receipts = configs.map((c) => c.outbound?.receipts).find((v) => typeof v === 'string');
  for (const channel of channels) {
    const result = claimDelivery(root, { text, to, channel, tool, receipts, toolUseId: input.tool_use_id ?? null });
    if (result.refused) deny(result.refused);
  }
});
