import { badge, facts, h, message } from './dom.mjs';

const STATE_TONE = { found: 'success', absent: 'warning', unknown: 'neutral' };
const VERDICT_TONE = { passed: 'success', failed: 'danger', 'not-measured': 'warning', unreadable: 'warning', 'not-run': 'neutral' };
const CHECK_TONE = { ok: 'success', fail: 'danger', cnm: 'warning', note: 'info' };

const summaryKey = ({ verdict, reason }) => (verdict === 'not-run' ? `doctor.not-run.${reason}` : `doctor.${verdict}`);

function program(name, found, { t }, action) {
  const off = name === 'foundry' && found.state === 'found' && !found.enabled;
  const help = found.state === 'found' ? off && t('project.foundry.disabled') : t(`project.${name}.${found.state}`);
  return h('li', { 'data-program': name, 'data-state': found.state },
    h('h3', {}, t(`project.${name}`)),
    h('p', {}, badge(STATE_TONE[found.state], t(`project.state.${found.state}`)), found.version ? ` ${t('project.version', { version: found.version })}` : null),
    help && h('p', { class: 'help' }, help),
    action);
}

function programs(app) {
  const { t, state, act } = app;
  if (!state.programs) return h('p', { class: 'help' }, t('project.looking'));
  const openClaude = () => act('project.startClaude', undefined, ({ outcome }) => app.say(t(`project.claude.${outcome}`)));
  const start = state.programs.claude.state === 'found' && h('button', { type: 'button', id: 'start-claude', onclick: openClaude }, t('project.claude.start'));
  return [
    h('ul', { class: 'cards' }, program('claude', state.programs.claude, app, start), program('foundry', state.programs.foundry, app), program('node', state.programs.node, app)),
    h('button', { type: 'button', id: 'look-again', onclick: app.look }, t('project.look')),
  ];
}

const check = (t) => ({ status, label, detail }) => h('li', { 'data-check': status },
  badge(CHECK_TONE[status], t(`doctor.${status}`)), h('span', { lang: 'en' }, label), detail && h('pre', { lang: 'en' }, detail));

function doctorResult({ t, state: { doctor } }) {
  if (!doctor) return null;
  return h('div', { id: 'doctor-result', 'data-verdict': doctor.verdict },
    message(VERDICT_TONE[doctor.verdict], t(summaryKey(doctor))),
    doctor.checks.length > 0 && [h('p', { class: 'help' }, t('doctor.english')), h('ul', { class: 'checks' }, doctor.checks.map(check(t)))],
    doctor.unparsed.length > 0 && [h('h3', {}, t('doctor.unparsed')), h('pre', { lang: 'en' }, doctor.unparsed.join('\n'))]);
}

export function projectView(app) {
  const { t, state: { project }, act } = app;
  const choose = h('button', { type: 'button', id: 'choose', class: project ? null : 'primary', onclick: app.chooseProject }, t(project ? 'project.change' : 'project.choose'));
  if (!project) return [h('p', {}, t('project.none')), choose];
  const runDoctor = () => act('project.doctor', undefined, (doctor) => {
    app.change({ doctor });
    app.say(t(summaryKey(doctor)));
  }, t('doctor.running'));
  return [
    facts([t('project.folder'), h('strong', {}, project.name), h('span', { class: 'path' }, project.path)]),
    choose,
    h('section', { 'aria-labelledby': 'installed' }, h('h2', { id: 'installed' }, t('project.installed')), programs(app)),
    h('section', { 'aria-labelledby': 'doctor' },
      h('h2', { id: 'doctor' }, t('doctor.title')),
      h('p', { class: 'help' }, t('doctor.explain')),
      h('button', { type: 'button', id: 'run-doctor', class: 'primary', onclick: runDoctor }, t('doctor.run')),
      doctorResult(app)),
  ];
}
