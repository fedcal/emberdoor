/**
 * What the page of the team shows, and what a press changes in the saved choice (interface 1.4). Pure: no disk, no window.
 * Who is called, who cannot be removed and what is lost all come from the answer of the program of the plugin.
 */

export const SCHEMA = 'task-team.v1';
export const MOST_CHANGES = 100;

/** The changes of a saved file, or none when it cannot be read. Each is a current choice, one for each agent. */
export const changesOf = (saved) => (Array.isArray(saved?.changes) ? saved.changes.filter((one) => one !== null && typeof one === 'object') : []);

/** What the program is asked about a saved file: null means that nobody chose, and an unreadable one is refused by it. */
export const choiceFor = ({ state, saved }) => (state === 'absent' ? null : saved ?? {});

/**
 * The changes after one press: `remove`, `add`, `stand-in`, `no-stand-in`, `reset` or `confirm`. `stamp` is
 * `{ by, at }`. A removal that is taken back leaves no entry, and so does an addition that is taken back.
 */
export function nextChanges(changes, { act, agent = null, kind = null }, stamp) {
  const without = (test) => changes.filter((one) => !test(one));
  const entryOf = (change) => changes.find((one) => one.agent === agent && one.change === change);
  const others = () => without((one) => one.agent === agent);
  if (act === 'reset') return [];
  if (act === 'confirm') return [...changes];
  if (act === 'remove') return entryOf('added') || entryOf('stands-in') ? others() : [...others(), { agent, change: 'removed', ...stamp }];
  if (act === 'add') return entryOf('removed') ? others() : [...others(), { agent, change: 'added', ...stamp }];
  const rest = without((one) => one.change === 'stands-in' && (one.kind ?? null) === kind);
  if (act === 'no-stand-in') return rest;
  return [...rest.filter((one) => one.agent !== agent), { agent, change: 'stands-in', kind, specialist: kind === null ? 'not-known' : 'no', ...stamp }];
}

export const choiceFile = (key, analysis, changes) => ({ schema: SCHEMA, task: key, analysis, changes: changes.slice(0, MOST_CHANGES) });

/** Seconds and no parts of them, as the schema asks. */
export const atOf = (date) => `${date.toISOString().slice(0, 19)}Z`;

const rowFrom = (agent, member) => ({
  id: agent.id, department: agent.department, reasons: agent.reasons, lock: agent.lock, loses: agent.loses,
  available: agent.available, stages: member?.stages ?? agent.stages, by: member?.by ?? null, standsIn: member?.standsIn ?? [],
});

/** Every agent that the program would accept to write code that has no writer, in the order of their names: nobody is suggested. */
export const candidatesOf = (proposal) => proposal.agents
  .filter((one) => one.canEdit && !one.stages.includes('checks'))
  .map(({ id, available }) => ({ id, available }))
  .sort((one, other) => one.id.localeCompare(other.id));

/** `saved` is what team-file.mjs read, `analysis` the digest of the analysis that is shown. */
export function viewOf({ answer, saved, analysis }) {
  const { proposal, change, check } = answer;
  const isRefused = change?.state === 'refused';
  const team = isRefused || !change ? proposal.team.map((id) => ({ id, by: 'rule', stages: null, standsIn: [] })) : change.team;
  const agentOf = new Map(proposal.agents.map((one) => [one.id, one]));
  const inTeam = new Set(team.map(({ id }) => id));
  const lost = new Map((change?.loses ?? []).map(({ id, rule, text }) => [id, { rule, text }]));
  const off = proposal.agents
    .filter((one) => !inTeam.has(one.id) && (lost.has(one.id) || ['maybe', 'not-known'].includes(one.verdict)))
    .map((one) => ({ ...rowFrom(one), loses: lost.get(one.id) ?? one.loses, verdict: one.verdict, isRemoved: lost.has(one.id) }));
  const shown = new Set([...inTeam, ...off.map(({ id }) => id)]);
  return {
    state: proposal.state, customersData: proposal.customersData, notAnswered: proposal.notAnswered, doubts: proposal.doubts,
    rows: team.filter(({ id }) => agentOf.has(id)).map((member) => ({ ...rowFrom(agentOf.get(member.id), member), stages: member.stages ?? agentOf.get(member.id).stages })),
    off, others: proposal.agents.filter((one) => !shown.has(one.id)).map(({ id, department, available }) => ({ id, department, available })),
    gaps: check.gaps, covered: check.covered, called: change?.called ?? [], refused: check.refused, missing: check.missing,
    candidates: candidatesOf(proposal), changes: changesOf(saved.saved), isChosen: saved.state !== 'absent',
    isStale: saved.state === 'found' && saved.saved.analysis !== analysis, isReady: check.state === 'ok',
  };
}
