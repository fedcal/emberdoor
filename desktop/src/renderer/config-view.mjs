import { h, mark, message } from './dom.mjs';

const ENVIRONMENTS = ['development', 'acceptance', 'production'];
const TOOL_FIELDS = [
  'repository.url', 'repository.credential', 'jira.site', 'jira.project', 'jira.credential',
  'slack.channel', 'slack.credential', 'teams.channel', 'teams.credential',
];

/** Reads the form into the shape of the configuration, from the dotted names of its fields. */
function readForm(form, approverCount) {
  const group = (prefix, ...names) => Object.fromEntries(names.map((name) => [name, form.elements[`${prefix}.${name}`]?.value ?? '']));
  return {
    tenant: group('tenant', 'name', 'id'),
    tools: {
      jira: group('tools.jira', 'site', 'project', 'credential'),
      slack: group('tools.slack', 'channel', 'credential'),
      teams: group('tools.teams', 'channel', 'credential'),
      repository: group('tools.repository', 'url', 'credential'),
    },
    environments: Object.fromEntries(ENVIRONMENTS.map((name) => [name, group(`environments.${name}`, 'url', 'credential')])),
    approvers: Array.from({ length: approverCount }, (_, i) => group(`approvers.${i}`, 'name', 'contact')),
  };
}

const valueAt = (config, name) => name.split('.').reduce((value, key) => value?.[key], config) ?? '';
const problem = (id, text) => h('p', { class: 'invalid', id }, mark('danger'), text);

function fieldFactory({ t, state }) {
  const wrong = new Map(state.errors.map((e) => [e.field, e.code]));
  return function field(name, { label = t(`config.${name}`), hint = name.endsWith('.credential') ? t('config.credential.hint') : null, required = false } = {}) {
    const code = wrong.get(name);
    const described = [hint && `${name}-hint`, code && `${name}-error`].filter(Boolean).join(' ');
    return h('div', { class: 'field' },
      h('label', { for: name }, label),
      hint && h('p', { class: 'help', id: `${name}-hint` }, hint),
      code && problem(`${name}-error`, t(`invalid.${code}`)),
      h('input', {
        id: name, name, type: 'text', value: valueAt(state.draft, name), autocomplete: 'off', autocapitalize: 'off',
        'aria-required': required ? 'true' : null, 'aria-invalid': code ? 'true' : null, 'aria-describedby': described || null,
      }));
  };
}

const group = (title, help, ...fields) => h('fieldset', {}, h('legend', {}, title), help && h('p', { class: 'help' }, help), ...fields);

function approvers(app, field) {
  const { t, state } = app;
  const people = state.draft.approvers;
  const wrong = state.errors.find((e) => e.field === 'approvers');
  const setPeople = (next, focus) => {
    app.change({ draft: { ...app.state.draft, approvers: next(app.state.draft.approvers) }, errors: [] });
    document.getElementById(focus)?.focus();
  };
  const add = () => setPeople((list) => [...list, { name: '', contact: '' }], `approvers.${people.length}.name`);
  const remove = (index) => () => { setPeople((list) => list.filter((_, i) => i !== index), 'approvers'); app.say(t('config.approvers.removed')); };
  return group(t('config.approvers'), t('config.approvers.explain'),
    wrong && problem('approvers-error', t(`invalid.${wrong.code}`)),
    people.map((_, i) => h('div', { class: 'person' },
      field(`approvers.${i}.name`, { label: t('config.approvers.name', { number: i + 1 }), required: true }),
      field(`approvers.${i}.contact`, { label: t('config.approvers.contact', { number: i + 1 }), required: true }),
      h('button', { type: 'button', onclick: remove(i) }, t('config.approvers.remove', { number: i + 1 })))),
    h('button', { type: 'button', id: 'approvers', 'aria-describedby': wrong ? 'approvers-error' : null, onclick: add }, t('config.approvers.add')));
}

/** What needs a paid plan of a platform, and what nobody enforces without it. No prices: the provider's page has them. */
function limits(app) {
  const { t, state } = app;
  const item = ({ id, platform, read }) => {
    const needs = t(`limit.${id}.needs`);
    return h('li', { 'data-limit': id }, h('p', {}, h('strong', {}, needs)), h('p', {}, t(`limit.${id}.without`)),
      h('button', { type: 'button', id: `limit-${id}`, 'aria-label': t('limits.open.name', { platform, needs }), onclick: () => app.act('limits.open', { id }, () => {}) }, t('limits.open', { platform })),
      h('p', { class: 'help' }, t('limits.read', { date: read })));
  };
  return h('section', { 'aria-labelledby': 'limits' }, h('h2', { id: 'limits' }, t('limits.title')), h('p', {}, t('limits.explain')), h('ul', { class: 'checks' }, state.limits.map(item)));
}

/** Every problem in one place, each a link to its field (WCAG 2.2 SC 3.3.1). */
function errorSummary({ t, state }) {
  const go = (field) => (event) => { event.preventDefault(); document.getElementById(field)?.focus(); };
  const nameOf = (field) => {
    const person = /^approvers\.(\d+)\.(name|contact)$/.exec(field);
    return person ? t(`config.approvers.${person[2]}`, { number: Number(person[1]) + 1 }) : t(`config.${field}`);
  };
  return h('div', { id: 'config-errors', class: 'message danger', tabindex: '-1', role: 'group', 'aria-labelledby': 'config-errors-title' },
    h('div', {},
      h('p', { id: 'config-errors-title' }, t('config.errors', { count: state.errors.length })),
      h('ul', {}, state.errors.map(({ field, code }) => h('li', {}, h('a', { href: `#${field}`, onclick: go(field) }, `${nameOf(field)}: ${t(`invalid.${code}`)}`))))));
}

function save(app) {
  return (event) => {
    event.preventDefault();
    app.act('config.save', app.state.draft, ({ errors }) => {
      app.change({ errors, saved: errors.length === 0 ? 'saved' : app.state.saved });
      if (errors.length === 0) app.say(app.t('config.saved'));
      else document.getElementById('config-errors').focus();
    });
  };
}

function form(app) {
  const { t, state } = app;
  if (!state.project) return [h('p', {}, t('error.no-project')), h('button', { type: 'button', id: 'choose', class: 'primary', onclick: app.chooseProject }, t('project.choose'))];
  if (!state.draft) return h('p', { class: 'help' }, t('app.working'));
  const field = fieldFactory(app);
  const keepDraft = (event) => app.keep({ draft: readForm(event.currentTarget, app.state.draft.approvers.length) });
  return [
    h('p', {}, t('config.explain')),
    state.saved === 'unreadable' && message('warning', t('config.unreadable')),
    state.errors.length > 0 && errorSummary(app),
    h('form', { novalidate: true, id: 'config', onsubmit: save(app), oninput: keepDraft },
      group(t('config.tenant'), null, field('tenant.name', { hint: t('config.tenant.name.hint'), required: true }), field('tenant.id', { hint: t('config.tenant.id.hint'), required: true })),
      group(t('config.environments'), null, ENVIRONMENTS.map((name) => [field(`environments.${name}.url`), field(`environments.${name}.credential`)])),
      approvers(app, field),
      group(t('config.tools'), t('config.tools.explain'), TOOL_FIELDS.map((name) => field(`tools.${name}`, name === 'teams.channel' ? { hint: t('config.tools.teams.hint') } : {}))),
      h('button', { type: 'submit', id: 'save', class: 'primary' }, t('config.save'))),
  ];
}

export const configView = (app) => [form(app), limits(app)];
