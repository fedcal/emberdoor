/**
 * The platforms' own automations in the report of `check`: one part for each rule that moves the item, one for each channel (REQ-DELIV-050, -068).
 *
 *   automationParts(tenant, { platforms, facts, chats, online, seen, today, releasesFrom }) -> [capability]
 *     chats   [{ id, chat }]: each channel with the name it has in the report
 *     online  null offline, else { automation }: what the platform said of its rules, or null when this version cannot ask it
 *     seen    `delivery.automationsSeen` of config.json, or null
 *
 * Offline every part is not-checkable. Online it is active, with how it was seen; missing, which is a finding; or could-not-measure. A person
 * switches each one on: nothing here moves an item or sends a notice.
 */
import { preparedRules, stateOf } from './automation-rules.mjs';
import { NOBODY, cap, platform } from './capability.mjs';
import { say } from './messages.mjs';

const messages = (list) => list.map(({ code, ...values }) => say(code, values));

/** `prepared` = { id, text, name }: see stateOf(). `lines` say how to set it up, and `reason` why no program reads it. */
function part(prepared, { vendor, lines, reason, needs }, { online, seen, today }) {
  if (!online) return cap(prepared.id, 'not-checkable', vendor, { notes: lines, reason, needs });
  const { state, how, why } = stateOf(prepared, prepared.name ? online.automation : null, seen, today);
  const open = state === 'could-not-measure';
  const entry = JSON.stringify({ id: prepared.id, for: prepared.text, by: '<your name>', at: '<YYYY-MM-DD>' });
  return cap(prepared.id, state, vendor, { finding: state === 'missing', notes: [...messages(how), ...lines, ...(open ? [say('automation-say-so', { entry })] : [])], reason: open ? why ?? reason : null, needs });
}

/** What a rule needs: the permission, and what the vendor's plans allow. */
function needsOf(known, provider, facts) {
  const fact = facts.find((f) => f.provider === provider && f.capability === 'automation');
  return fact ? say('automation-needs-plan', { what: known.needs, statement: fact.statement, source: fact.source, readOn: fact.readOn }) : say('automation-needs', { what: known.needs });
}

function trackerParts(t, ctx) {
  const noWrite = say('items-moved-by-platform');
  if (!t.tracker) return [cap('automation:tracker', 'missing', NOBODY, { missing: ['tracker.provider'], notes: [noWrite] })];
  const data = ctx.platforms.tracker[t.tracker.provider];
  const known = data.automation;
  const about = { vendor: platform(t.tracker.provider, data.name), reason: say('automation-not-read', { what: known.reason }), needs: needsOf(known, t.tracker.provider, ctx.facts) };
  const { rules, byPerson } = preparedRules(t, data);
  // A platform whose rules this version does not write out keeps the vendor's own way, as one part.
  if (!known.triggers) return [part({ id: 'automation:tracker', text: known.what, name: null }, { ...about, lines: [noWrite, say('automation-setup', { what: known.what, guide: known.guide })] }, ctx)];
  if (!rules.length) return [cap('automation:tracker', ctx.online ? 'could-not-measure' : 'not-checkable', about.vendor, { notes: [noWrite], reason: say('automation-nothing-prepared') })];
  return rules.map((rule, i) => part({ ...rule, id: `automation:tracker:${rule.id}` }, {
    ...about,
    lines: [...(i ? [] : [noWrite, ...(byPerson.length ? [say('automation-by-person', { columns: byPerson })] : [])]), say('automation-rule', { name: rule.name, trigger: rule.trigger, condition: rule.condition, column: rule.column, guide: known.guide })],
  }, ctx));
}

function chatPart(t, { id, chat }, ctx) {
  const data = ctx.platforms.chat[chat.provider];
  const vendor = platform(chat.provider, data.name);
  const noWrite = say('notices-sent-by-platform');
  const known = data.subscribe?.[t.forge?.provider];
  const name = `automation:chat:${id}`;
  if (!known || !t.forge.repository) return cap(name, ctx.online ? 'could-not-measure' : 'not-checkable', vendor, { notes: [noWrite], reason: say('automation-no-guide') });
  // Without the events the vendor's app tells only of the runs of a pull request, so nobody would hear of a release that waits.
  const events = known.events[ctx.releasesFrom === 'branch' ? 'branch' : 'tag'];
  const command = known.command.replace('{repository}', () => t.forge.repository).replace('{events}', () => events.map((e) => `"${e}"`).join(','));
  const needs = say('automation-needs', { what: known.needs });
  const lines = [noWrite, say('automation-setup', { what: `in the channel, ${command}`, guide: known.guide }), say('notice-shows', { shows: known.shows, events })];
  if (ctx.online && !chat.connectedBy) return cap(name, 'missing', vendor, { finding: true, notes: [say('chat-not-connected'), ...lines], needs });
  return part({ id: name, text: `${chat.channel ?? 'the channel'}, ${command}`, name: null }, { vendor, lines, reason: say('automation-not-read', { what: known.reason }), needs }, ctx);
}

export function automationParts(t, ctx) {
  const chats = ctx.chats.length ? ctx.chats.map((c) => chatPart(t, c, ctx)) : [cap('automation:chat', 'missing', NOBODY, { missing: ['chat.provider'], notes: [say('notices-sent-by-platform')] })];
  return [...trackerParts(t, ctx), ...chats];
}
