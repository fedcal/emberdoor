/**
 * What the window knows and does, without drawing anything: no React, no DOM, no Electron. The
 * interface shows `getState()` and calls the actions; a platform gives `ask`, the way to the commands.
 *
 * Two things are answers for the interface to act on: `status`, the text to announce, kept as a key so
 * that it follows the language, and `focus`, a new object each time the reader has to be moved.
 */
import { emptyApprover, emptyConfig, emptyEnvironment } from './config.mjs';
import { defaultPreferences } from './preferences.mjs';

export const VIEWS = Object.freeze(['project', 'connect', 'config', 'approvals']);
/** Pages about the app itself, reached from the foot of the page. */
export const MORE_VIEWS = Object.freeze(['contributors', 'about']);
const NEW_PROJECT = Object.freeze({ programs: null, doctor: null, draft: null, saved: null, unsaved: false, leaving: false, errors: [] });
const START = Object.freeze({
  ready: false, busy: false, status: null, focus: null, view: 'project', settings: defaultPreferences('en'), person: '',
  project: null, cycle: null, limits: [], guides: null, openGuide: null, about: null, version: '', contributors: null, openNotices: false, log: [], ...NEW_PROJECT,
});
/** The lists a person makes longer and shorter, and what a new item is. */
const NEW_ITEM = Object.freeze({ approvers: emptyApprover, environments: emptyEnvironment });
const DECISION_SAID = Object.freeze({ decided: 'approvals.done', cancelled: 'approvals.cancelled' });

/** A copy of `value` with the text at a dotted name replaced: `tools.jira.site`, `approvers.0.name`. */
export function replaceAt(value, name, text) {
  const [first, ...rest] = name.split('.');
  const next = rest.length === 0 ? text : replaceAt(value[first], rest.join('.'), text);
  return Array.isArray(value) ? value.with(Number(first), next) : { ...value, [first]: next };
}

export const valueAt = (value, name) => name.split('.').reduce((part, key) => part?.[key], value) ?? '';

/** The sentence that sums up a run of `foundry doctor`. */
export const doctorSummary = ({ verdict, reason }) => (verdict === 'not-run' ? `doctor.not-run.${reason}` : `doctor.${verdict}`);

export function createSession(ask) {
  let state = START;
  const listeners = new Set();
  const change = (next) => { state = { ...state, ...next }; for (const listener of listeners) listener(); };
  const say = (key, values) => change({ status: key ? { key, values } : null });
  const moveTo = (id) => change({ focus: { id } });
  const request = async (command, input) => { try { return await ask(command, input); } catch { return { ok: false, error: 'unexpected' }; } };

  /** Asks for one thing at a time, says that it is working, then uses the answer or says what went wrong. */
  async function act(command, input, use = () => {}, working = 'app.working') {
    if (state.busy) return;
    change({ busy: true, status: { key: working } });
    const reply = await request(command, input);
    change({ busy: false, status: reply.ok ? null : { key: `error.${reply.error}` } });
    if (reply.ok) await use(reply.data);
  }

  const look = () => act('project.inspect', undefined, (programs) => change({ programs }), 'project.looking');
  async function loadCycle() {
    const reply = await request('cycle.read');
    if (reply.ok) change({ cycle: reply.data });
  }
  /** Everything known about a project. The only way in, for one just chosen and for one that was open already. */
  async function loadProject(project) {
    change({ project, ...NEW_PROJECT });
    if (!project) return;
    const loaded = await request('config.load');
    if (loaded.ok) change({ draft: loaded.data.config, saved: loaded.data.state });
    await look();
  }
  const edit = (draft, next) => change({ draft, unsaved: true, leaving: false, ...next });
  /** The errors name an item by its place, so they go when the places change. */
  const setList = (name, next, focus) => {
    edit({ ...state.draft, [name]: next(state.draft[name]) }, { errors: [] });
    moveTo(focus);
  };
  async function loadLog() {
    const reply = await request('log.read');
    if (reply.ok) change({ log: reply.data.toReversed() });
    else say(`error.${reply.error}`);
  }

  return Object.freeze({
    getState: () => state,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },

    async start() {
      const [app, limits, guides, about, contributors] = await Promise.all(['app.state', 'limits.read', 'guides.read', 'about.read', 'contributors.read'].map((name) => request(name)));
      const given = (reply, otherwise = null) => (reply.ok ? reply.data : otherwise);
      if (app.ok) change({ settings: app.data.settings, person: app.data.person, version: app.data.version });
      change({ limits: given(limits, []), guides: given(guides), about: given(about), contributors: given(contributors), ready: true });
      moveTo('page');
      await loadCycle();
      // The app outlives its window on macOS, so a new window can find a project open already.
      if (app.ok) await loadProject(app.data.project);
    },
    /** What was said about the page before is gone; work that is still going on is said again. */
    async show(view) {
      change({ view, status: state.busy ? { key: 'app.working' } : null });
      moveTo('title');
      if (view === 'about') await loadLog();
    },
    moveTo,
    /** Not held up by other work: a check can take a minute, and the language is needed to read it. */
    async changeSetting(name, value) {
      const reply = await request('settings.change', { ...state.settings, [name]: value });
      if (reply.ok) change({ settings: reply.data });
      else say(`error.${reply.error}`);
    },

    /** Changes that were not saved are lost only when the person asks twice. */
    async chooseProject() {
      if (state.unsaved && !state.leaving) { change({ leaving: true }); say('config.lose'); return; }
      await act('project.choose', undefined, async (project) => {
        if (!project || project.path === state.project?.path) return;
        moveTo('title');
        await loadProject(project);
      });
    },
    look,
    runDoctor: () => act('project.doctor', undefined, (doctor) => { change({ doctor }); say(doctorSummary(doctor)); }, 'doctor.running'),
    openClaude: () => act('project.startClaude', undefined, ({ outcome }) => say(`project.claude.${outcome}`)),

    toggleGuide: (id) => change({ openGuide: state.openGuide === id ? null : id }),
    openGuidePage: (id) => act('guides.open', { id }),
    toggleNotices: () => change({ openNotices: !state.openNotices }),
    clearLog: () => act('log.clear', undefined, async () => { await loadLog(); moveTo('log'); say('log.cleared'); }),
    openAddress: (id) => act('about.open', { id }),
    openLimitPage: (id) => act('limits.open', { id }),

    setField: (name, text) => edit(replaceAt(state.draft, name, text)),
    /** Without a place the name means nothing, and it would stay in the file unseen. */
    setStore: (name, store) => edit(replaceAt(state.draft, name, { store, name: store === '' ? '' : valueAt(state.draft, `${name}.name`) })),
    addItem: (name) => setList(name, (list) => [...list, NEW_ITEM[name]()], `${name}.${state.draft[name].length}.name`),
    removeItem: (name, index) => { setList(name, (list) => list.filter((_, i) => i !== index), name); say(`config.${name}.removed`); },
    moveEarlier: (name, index) => { setList(name, (list) => list.with(index - 1, list[index]).with(index, list[index - 1]), `${name}.${index - 1}.name`); say('config.moved', { number: index }); },
    save: () => act('config.save', { ...emptyConfig(), ...state.draft }, ({ errors }) => {
      change({ errors, saved: errors.length === 0 ? 'saved' : state.saved, unsaved: errors.length > 0 });
      if (errors.length === 0) say('config.saved');
      else moveTo('config-errors');
    }),

    /** Asks for a decision. The answer is given in a dialog of the system, never in the window. */
    askFor: (id, decision) => act('cycle.ask', { id, decision }, async ({ outcome, reason }) => {
      await loadCycle();
      moveTo(`title-${id}`);
      say(DECISION_SAID[outcome] ?? `approvals.refused.${reason}`);
    }),
    openPlatform: (id) => act('cycle.openPlatform', { id }, () => say('approvals.opened')),
  });
}
