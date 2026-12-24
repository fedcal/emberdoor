/**
 * What the window knows and does, without drawing anything: no React, no DOM, no Electron. The
 * interface shows `getState()` and calls the actions; a platform gives `ask`, the way to the commands.
 *
 * Two things are answers for the interface to act on: `status`, the text to announce, kept as a key so
 * that it follows the language, and `focus`, a new object each time the reader has to be moved.
 */
import { emptyConfig } from './config.mjs';

export const VIEWS = Object.freeze(['project', 'connect', 'config', 'approvals']);
const NEW_PROJECT = Object.freeze({ programs: null, doctor: null, draft: null, saved: null, errors: [] });
const START = Object.freeze({
  ready: false, busy: false, status: null, focus: null, view: 'project', settings: { language: 'en', theme: 'system' }, person: '',
  project: null, cycle: null, limits: [], guides: null, openGuide: null, ...NEW_PROJECT,
});
const DECISION_SAID = Object.freeze({ decided: 'approvals.done', cancelled: 'approvals.cancelled' });

/** A copy of `value` with the text at a dotted name replaced: `tools.jira.site`, `approvers.0.name`. */
export function replaceAt(value, name, text) {
  const [first, ...rest] = name.split('.');
  const next = rest.length === 0 ? text : replaceAt(value[first], rest.join('.'), text);
  return Array.isArray(value) ? value.with(Number(first), next) : { ...value, [first]: next };
}

export const valueAt = (value, name) => name.split('.').reduce((part, key) => part?.[key], value) ?? '';

/** The sentence that sums up a run of `emberdoor doctor`. */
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

  const look = () => { change({ programs: null }); return act('project.inspect', undefined, (programs) => change({ programs }), 'project.looking'); };
  async function loadCycle() {
    const reply = await request('cycle.read');
    if (reply.ok) change({ cycle: reply.data });
  }
  const setApprovers = (next, focus) => {
    change({ draft: { ...state.draft, approvers: next(state.draft.approvers) }, errors: [] });
    moveTo(focus);
  };

  return Object.freeze({
    getState: () => state,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },

    async start() {
      const [about, limits, guides] = await Promise.all(['app.state', 'limits.read', 'guides.read'].map((name) => request(name)));
      if (about.ok) change({ settings: about.data.settings, person: about.data.person, project: about.data.project });
      change({ limits: limits.ok ? limits.data : [], guides: guides.ok ? guides.data : null, ready: true });
      await loadCycle();
    },
    show(view) { change({ view }); moveTo('title'); },
    moveTo,
    changeSetting: (name, value) => act('settings.change', { ...state.settings, [name]: value }, (settings) => change({ settings })),

    chooseProject: () => act('project.choose', undefined, async (project) => {
      if (!project || project.path === state.project?.path) return;
      change({ project, ...NEW_PROJECT });
      moveTo('title');
      const loaded = await request('config.load');
      if (loaded.ok) change({ draft: loaded.data.config, saved: loaded.data.state });
      await look();
    }),
    look,
    runDoctor: () => act('project.doctor', undefined, (doctor) => { change({ doctor }); say(doctorSummary(doctor)); }, 'doctor.running'),
    openClaude: () => act('project.startClaude', undefined, ({ outcome }) => say(`project.claude.${outcome}`)),

    toggleGuide: (id) => change({ openGuide: state.openGuide === id ? null : id }),
    openGuidePage: (id) => act('guides.open', { id }),
    openLimitPage: (id) => act('limits.open', { id }),

    setField: (name, text) => change({ draft: replaceAt(state.draft, name, text) }),
    addApprover: () => setApprovers((list) => [...list, { name: '', contact: '' }], `approvers.${state.draft.approvers.length}.name`),
    removeApprover: (index) => { setApprovers((list) => list.filter((_, i) => i !== index), 'approvers'); say('config.approvers.removed'); },
    save: () => act('config.save', { ...emptyConfig(), ...state.draft }, ({ errors }) => {
      change({ errors, saved: errors.length === 0 ? 'saved' : state.saved });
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
