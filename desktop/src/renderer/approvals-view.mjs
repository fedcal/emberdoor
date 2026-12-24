import { badge, facts, h, message } from './dom.mjs';

const EVIDENCE_TONE = { passed: 'success', failed: 'danger', missing: 'warning' };
const OUTCOME = { decided: 'approvals.done', cancelled: 'approvals.cancelled' };

/** Asks for a decision. The answer is given in a dialog of the system, never here. */
function askFor(app, id, decision) {
  return () => app.act('cycle.ask', { id, decision }, async ({ outcome, reason }) => {
    await app.loadCycle();
    document.getElementById(`title-${id}`)?.focus();
    app.say(app.t(OUTCOME[outcome] ?? `approvals.refused.${reason}`));
  });
}

function decisions(app, item, names) {
  const { t, state } = app;
  const blocked = item.blockers.length > 0;
  const button = (decision, disabled) => h('button', {
    type: 'button', class: decision === 'approve' ? 'primary' : null, 'data-decision': decision, disabled,
    'aria-label': t(`approvals.${decision}.name`, names), onclick: askFor(app, item.id, decision),
  }, t(`approvals.${decision}`));
  return [
    blocked && message('warning', t('approvals.blocked')),
    h('div', { class: 'actions' }, button('approve', blocked), button('reject', false)),
    h('p', { class: 'help' }, t('approvals.identity', { person: state.person })),
  ];
}

/** A platform holds the release: the decision is taken there, and this app only opens the page. */
function onPlatform(app, item, names) {
  const { t } = app;
  const platform = item.enforcedBy;
  const open = () => app.act('cycle.openPlatform', { id: item.id }, () => app.say(t('approvals.opened')));
  return [
    h('p', {}, t('approvals.onPlatform', { platform })),
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'primary', 'data-open-platform': true, 'aria-label': t('approvals.openPlatform.name', { platform, ...names }), onclick: open }, t('approvals.openPlatform', { platform }))),
  ];
}

const isEnforced = (item) => typeof item.enforcedBy === 'string' && item.enforcedBy !== '';

/** Never shows a decision as binding unless the cycle named the platform that enforces it. */
function standing(t, item) {
  const enforced = isEnforced(item);
  const decided = item.status !== 'waiting';
  const tone = !enforced ? 'neutral' : item.status === 'approved' ? 'success' : 'danger';
  return [
    decided && h('p', {}, badge(tone, t(`approvals.${enforced ? 'status' : 'noted'}.${item.status}`, { person: item.decidedBy }))),
    h('p', { 'data-enforced': String(enforced) }, enforced ? badge('info', t('approvals.enforced', { platform: item.enforcedBy })) : badge('warning', t('approvals.not-enforced'))),
    !enforced && h('p', { class: 'help' }, t('approvals.not-enforced.explain')),
  ];
}

function promotion(app, item) {
  const { t, state } = app;
  const names = { version: item.version, from: t(`environment.${item.from}`), to: t(`environment.${item.to}`) };
  const evidence = h('ul', { class: 'evidence' }, item.evidence.map((e) => h('li', {}, `${t(`evidence.${e.kind}`)} `, badge(EVIDENCE_TONE[e.result], t(`evidence.${e.result}`)))));
  return h('article', { 'data-promotion': item.id, 'data-status': item.status, 'aria-labelledby': `title-${item.id}` },
    h('h3', { id: `title-${item.id}`, tabindex: '-1' }, t('approvals.promotion', names)),
    state.cycle.source === 'demo' && h('p', { class: 'demo' }, badge('info', t('approvals.demo.badge'))),
    standing(t, item),
    facts([t('approvals.tasks'), item.tasks.join(', ')], [t('approvals.requestedBy'), item.requestedBy],
      [t('approvals.approvers'), item.approvers.join(', ')], [t('approvals.evidence'), evidence]),
    item.status === 'waiting' && (isEnforced(item) ? onPlatform : decisions)(app, item, names));
}

const taskTable = (t, tasks) => h('div', { class: 'scroll', tabindex: '0', role: 'region', 'aria-labelledby': 'tasks' }, h('table', {},
  h('thead', {}, h('tr', {}, ['task', 'assignee', 'stage'].map((k) => h('th', { scope: 'col' }, t(`approvals.${k}`))))),
  h('tbody', {}, tasks.map((task) => h('tr', {}, h('th', { scope: 'row' }, `${task.id} ${task.title}`), h('td', {}, task.assignee), h('td', {}, t(`stage.${task.stage}`)))))));

export function approvalsView(app) {
  const { t, state: { cycle } } = app;
  if (!cycle) return h('p', { class: 'help' }, t('app.working'));
  const waiting = cycle.promotions.filter((p) => p.status === 'waiting');
  const decided = cycle.promotions.filter((p) => p.status !== 'waiting');
  const list = (items) => items.map((item) => promotion(app, item));
  const demo = cycle.source === 'demo';
  return [
    demo && message('info', t('approvals.demo')),
    h('section', { 'aria-labelledby': 'waiting' }, h('h2', { id: 'waiting' }, t('approvals.waiting')), waiting.length ? list(waiting) : h('p', {}, t('approvals.none'))),
    decided.length > 0 && h('section', { 'aria-labelledby': 'decided' }, h('h2', { id: 'decided' }, t('approvals.decided')), list(decided)),
    h('section', {}, h('h2', { id: 'tasks' }, t('approvals.taskList')), demo && h('p', { class: 'demo' }, badge('info', t('approvals.demo.badge'))), taskTable(t, cycle.tasks)),
  ];
}
