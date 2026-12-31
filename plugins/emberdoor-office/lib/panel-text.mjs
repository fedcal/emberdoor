/** The panels as sentences: the page, the pane and the terminal say the same words. */
const NOT = 'not measured';
const VERB = { gate_blocked: 'stopped', gate_escalated: 'asked a person about', gate_override_used: 'was overridden for', gate_not_verified: 'could not verify' };
const number = (value) => (value === null ? NOT : String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ','));
export const budgetSentence = ({ scope, budget, used, limit, basis }) => `The token budget of ${budget ? `the ${scope} ${budget}` : `a ${scope}`} was passed: ${number(used)} of ${number(limit)} tokens (${basis})`;
const money = (cost) => (cost === null ? 'UNPRICED' : `${cost.amount.toFixed(2)} ${cost.currency}${cost.asOf ? `, prices of ${cost.asOf}` : ''}`);

const whoOf = (gate, names) => (gate.agent === null ? `an agent of the kind ${gate.agentType}` : names.get(gate.agent) ?? 'an agent');

export function gateLines(panels, names) {
  if (!panels.measured.gates) return [`Gates: ${NOT}. This project has no Emberdoor record, or it could not be read.`];
  if (panels.gates.length === 0) return ['No gate stopped or asked anything in this session.'];
  return panels.gates.map((g) => `${g.ts.slice(11, 19)} UTC  ${g.gate} ${VERB[g.kind] ?? 'spoke about'} ${whoOf(g, names)}`);
}

const spentLine = (name, s) => `${name}: ${number(s.input)} in, ${number(s.output)} out, ${number(s.cacheRead)} from cache (${s.basis}); ${s.models.join(', ') || 'model not said'}; cost ${money(s.cost)}`;

const fullness = (c) => `${c.percent}% full, ${c.level} (${c.basis})`;

export function tokenLines({ tokens }, names = new Map()) {
  return [
    ...(tokens.session ? [spentLine('Session', tokens.session)] : [`Tokens: ${NOT}. Nobody recorded usage for this session.`]),
    ...tokens.agents.map((a) => spentLine(a.name, a)),
    ...tokens.returns.map((r) => `${r.name ?? 'An agent'} gave back about ${number(r.tokens)} tokens (${r.basis})`),
    ...tokens.budgets.map((b) => `${budgetSentence(b)}, said at the end of this session`),
    tokens.context ? `Context: ${fullness(tokens.context)}` : `Context: ${NOT}. It is known only while the Emberdoor status line is in use.`,
    ...tokens.contexts.map((c) => `Context of ${names.get(c.id) ?? c.agentType ?? 'an agent'}: ${fullness(c)}`),
  ];
}

export function memoryLines({ memory }) {
  const handoffs = memory.handoffs?.map((h) => `Handoff ${h.from ?? '(name not shown)'} to ${[...h.to, ...(h.unnamed ? [`${h.unnamed} more`] : [])].join(', ') || '(name not shown)'}: ${h.status}`) ?? [`Handoffs: ${NOT}`];
  return [
    `Lessons to look at: ${memory.candidates ?? NOT}`, `Signals without an answer: ${memory.signals ?? NOT}`,
    `Facts given to this session: ${memory.facts === null ? NOT : memory.facts.join(', ') || 'none'}`, ...(handoffs.length ? handoffs : ['No handoffs.']),
  ];
}
