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
 * The changes after one press: `remove`, `add`, `stand-in`, `no-stand-in`, `reset` or `confirm`. `stamp` is `{ by, at }`,
 * `ruled` is `{ team, reader }` of the proposal: who is in the team by rule, and who joins when somebody stands in.
 *
 * `task-team.v1` cannot say that an added agent or a stand-in was taken back: the program of the plugin refuses a
 * removal of who is not in the proposal. So the entry is dropped, and only for who is there by rule a `removed` stays.
 */
export function nextChanges(changes, { act, agent = null, kind = null }, stamp, ruled) {
  if (act === 'reset') return [];
  if (act === 'confirm') return [...changes];
  const others = changes.filter((one) => one.agent !== agent);
  const isRemoved = changes.some((one) => one.agent === agent && one.change === 'removed');
  const standsIn = (list) => list.some((one) => one.change === 'stands-in');
  const byRule = (list) => ruled.team.includes(agent) || (agent === ruled.reader && standsIn(list));
  /** The second reader goes with the last stand-in, and a removal of them would then refuse the whole choice. */
  const tidy = (list) => (standsIn(list) || ruled.team.includes(ruled.reader) ? list : list.filter((one) => !(one.agent === ruled.reader && one.change === 'removed')));
  if (act === 'remove') return tidy(byRule(changes) ? [...others, { agent, change: 'removed', ...stamp }] : others);
  if (act === 'add') {
    if (isRemoved) return byRule(changes) ? others : [...others, { agent, change: 'added', ...stamp }];
    return byRule(changes) || changes.some((one) => one.agent === agent && one.change === 'added') ? [...changes] : [...changes, { agent, change: 'added', ...stamp }];
  }
  const rest = changes.filter((one) => !(one.change === 'stands-in' && (one.kind ?? null) === kind));
  if (act === 'no-stand-in') return tidy(rest);
  return [...rest.filter((one) => !(one.agent === agent && one.change === 'removed')), { agent, change: 'stands-in', kind, specialist: kind === null ? 'not-known' : 'no', ...stamp }];
}

/**
 * Whether what was pressed names only what the program of the plugin named: an agent of its catalogue, and code that has no
 * writer. A press says a choice and never a text, because its words go into a commit and into the history of the task.
 */
export function isChoice(proposal, { act, agent, kind }) {
  const isAgent = proposal.agents.some(({ id }) => id === agent);
  const isKind = proposal.gaps.some((gap) => gap.kind === kind);
  if (act === 'stand-in') return isAgent && isKind;
  if (act === 'no-stand-in') return agent === null && isKind;
  return kind === null && (['add', 'remove'].includes(act) ? isAgent : agent === null);
}

/**
 * The team for the engine, by the answer of the program: everybody's `team`, who of them a person `brought` in, and who is `off`
 * by a person's change. Null when the program refuses the choice: what it does not take moves nobody.
 */
export function membersOf({ proposal, change }, saved) {
  if (change?.state === 'refused') return null;
  const team = change ? change.team.map(({ id }) => id) : proposal.team;
  const brought = changesOf(saved).filter((one) => one.change !== 'removed' && team.includes(one.agent)).map(({ agent }) => agent);
  return { team, brought: [...new Set(brought)], off: (change?.loses ?? []).map(({ id }) => id) };
}

/** The team is changed only while the task is assigned. `before` it there is only who writes the analysis. */
export function stageOf(step, unread = [], run = null) {
  const why = step.why[0];
  if (['analysis', 'approvals', 'run'].some((fact) => unread.includes(fact)) || why === 'task.why.differs' || !step.step) return 'unknown';
  const early = ['to-do', 'in-analysis'].includes(step.step) || (!run && step.step === 'analysis-ready');
  const assigned = !run && step.step === 'in-development' && why === 'task.why.to-develop' && !step.lapsed;
  const stage = early ? 'before' : assigned ? 'assigned' : 'after';
  // Without the delivery record the task may be merged already. Before the approval the page only reads, so that stage stays.
  return unread.includes('delivery') && stage !== 'before' ? 'unknown' : stage;
}

export const choiceFile = (key, analysis, changes) => ({ schema: SCHEMA, task: key, analysis, changes });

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

const AT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

/**
 * Who made each change and when, for the page. The file can be anybody's: what has not the form of an account or of a time is
 * null, and then the page says no name. A name is known only for an account of the platform that the task is on.
 */
export const choicesOf = (changes, { task, me }) => changes.map(({ agent, change, kind = null, by, at }) => {
  const isAccount = typeof by?.provider === 'string' && typeof by.accountId === 'string';
  const names = isAccount && task.source?.provider === by.provider ? task.names ?? {} : {};
  return {
    agent, change, kind, at: AT.test(at) && !Number.isNaN(Date.parse(at)) ? at : null,
    by: isAccount ? { account: by.accountId, name: Object.hasOwn(names, by.accountId) ? names[by.accountId] : null, isMe: me?.provider === by.provider && me.accountId === by.accountId } : null,
  };
});

/**
 * The departments of which nobody is called and nobody was added, with the reasons of the rule. A `no` about the code, where the
 * analysis names code of another kind, is marked: the task does touch code.
 */
const notCalledOf = (departments, inTeam, touches) => departments
  .filter(({ verdict, agents }) => verdict === 'not-called' && !agents.some((id) => inTeam.has(id)))
  .map(({ department, room, reasons }) => ({
    department, room,
    reasons: reasons.map(({ rule, answer, areas, text }) => ({ rule, answer, areas, text, isOtherCode: answer === 'no' && areas.includes('code') && touches?.code?.answer === 'yes' })),
  }));

/** `saved` is what team-file.mjs read, `analysis` the digest of the analysis that is shown, `touches` what it says. */
export function viewOf({ answer, saved, analysis, touches }) {
  const { proposal, change, check } = answer;
  const isRefused = change?.state === 'refused';
  const isAsProposed = isRefused || !change;
  const team = isAsProposed ? proposal.team.map((id) => ({ id, by: 'rule', stages: null, standsIn: [] })) : change.team;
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
    order: isAsProposed ? proposal.order : change.order, notCalled: notCalledOf(proposal.departments, inTeam, touches),
    gaps: check.gaps, covered: check.covered, called: change?.called ?? [], refused: check.refused, missing: check.missing,
    candidates: candidatesOf(proposal), changes: changesOf(saved.saved), isChosen: saved.state !== 'absent', isUnreadable: saved.state === 'unreadable', fault: saved.fault ?? null, otherTask: saved.otherTask ?? null,
    isStale: saved.state === 'found' && saved.saved.analysis !== analysis, isReady: check.state === 'ok',
  };
}
