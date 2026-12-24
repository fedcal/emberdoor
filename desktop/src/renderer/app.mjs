import { translator } from './locales/index.mjs';
import { approvalsView } from './approvals-view.mjs';
import { configView } from './config-view.mjs';
import { connectView } from './connect-view.mjs';
import { h } from './dom.mjs';
import { projectView } from './project-view.mjs';

const VIEWS = { project: projectView, connect: connectView, config: configView, approvals: approvalsView };
const NEW_PROJECT = { programs: null, doctor: null, draft: null, saved: null, errors: [] };

const status = h('p', { role: 'status', id: 'status' });
const page = h('div', { id: 'page' });

let state = { view: 'project', settings: { language: 'en', theme: 'system' }, person: '', project: null, cycle: null, limits: [], guides: null, openGuide: null, ...NEW_PROJECT };

/** What a view is given: the state, the words, and the few things it can do. */
const app = {
  get state() { return state; },
  get t() { return translator(state.settings.language); },
  keep(change) { state = { ...state, ...change }; },
  change(change) { app.keep(change); render(); },
  say(text) { status.textContent = text; },
  act,
  look,
  loadCycle,
  chooseProject,
};

/** Asks the app for something: says that it is working, then either uses the answer or says what went wrong. */
async function act(command, input, use, working = app.t('app.working')) {
  if (page.getAttribute('aria-busy') === 'true') return;
  app.say(working);
  page.setAttribute('aria-busy', 'true');
  let reply;
  try { reply = await window.foundry.ask(command, input); } catch { reply = { ok: false, error: 'unexpected' }; }
  page.setAttribute('aria-busy', 'false');
  app.say(reply.ok ? '' : app.t(`error.${reply.error}`));
  if (reply.ok) await use(reply.data);
}

function look() {
  app.change({ programs: null });
  return act('project.inspect', undefined, (programs) => app.change({ programs }), app.t('project.looking'));
}

async function loadCycle() {
  const reply = await window.foundry.ask('cycle.read');
  if (reply.ok) app.change({ cycle: reply.data });
}

function chooseProject() {
  return act('project.choose', undefined, async (project) => {
    if (!project || project.path === state.project?.path) return;
    app.change({ project, ...NEW_PROJECT });
    document.getElementById('title').focus();
    const loaded = await window.foundry.ask('config.load');
    if (loaded.ok) app.change({ draft: loaded.data.config, saved: loaded.data.state });
    await look();
  });
}

const changeSetting = (name) => (event) => act('settings.change', { ...state.settings, [name]: event.target.value }, (settings) => app.change({ settings }));

const choice = (name, options) => h('div', { class: 'choice' },
  h('label', { for: name }, app.t(`app.${name}`)),
  h('select', { id: name, onchange: changeSetting(name) }, options.map(([value, text, lang]) => h('option', { value, lang, selected: state.settings[name] === value }, text))));

function show(view) {
  app.change({ view });
  document.getElementById('title').focus();
}

function applySettings({ language, theme }) {
  const root = document.documentElement;
  root.lang = language;
  if (theme === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', theme);
}

function header(t) {
  const view = (name) => h('button', { type: 'button', id: `view-${name}`, 'aria-current': name === state.view ? 'page' : null, onclick: () => show(name) }, t(`${name}.view`));
  return h('header', {},
    h('p', { class: 'product' }, t('app.name')),
    h('nav', { 'aria-label': t('app.views') }, Object.keys(VIEWS).map(view)),
    choice('language', [['en', 'English', 'en'], ['it', 'Italiano', 'it']]),
    choice('theme', ['system', 'light', 'dark'].map((v) => [v, t(`app.theme.${v}`)])));
}

function render() {
  const { t } = app;
  const focused = document.activeElement?.id;
  applySettings(state.settings);
  document.title = `${t(`${state.view}.title`)} - ${t('app.name')}`;
  const toContent = (event) => { event.preventDefault(); document.getElementById('title').focus(); };
  page.replaceChildren(
    h('a', { class: 'skip', href: '#title', onclick: toContent }, t('app.skip')),
    header(t),
    h('main', {}, h('h1', { id: 'title', tabindex: '-1' }, t(`${state.view}.title`)), VIEWS[state.view](app)),
  );
  if (focused) document.getElementById(focused)?.focus({ preventScroll: true });
}

async function start() {
  document.body.append(page, status);
  const [about, limits, guides] = await Promise.all(['app.state', 'limits.read', 'guides.read'].map((name) => window.foundry.ask(name)));
  if (about.ok) app.keep({ settings: about.data.settings, person: about.data.person, project: about.data.project });
  if (limits.ok) app.keep({ limits: limits.data });
  if (guides.ok) app.keep({ guides: guides.data });
  render();
  await loadCycle();
}

start();
