/**
 * What the window knows and does, without drawing anything: no React, no DOM, no Electron. The state and the
 * actions are those of the parts (part.mjs) put together; this file has only what they share. The interface
 * shows `getState()` and calls the actions; a platform gives `ask`, the way to the commands, and `listen`,
 * the way the computer's side says that something has changed.
 *
 * Two things are answers for the interface to act on: `status`, the text to announce, kept as a key so
 * that it follows the language, and `focus`, a new object each time the reader has to be moved.
 *
 * `status.beside` is something done that the person has just been told, such as a file that was written. The end of
 * other work does not take its place: both are said, until the person starts something else or leaves the page.
 */
import { commandsOf, inPlace, joinOnce } from './part.mjs';
import { defaultPreferences } from './preferences.mjs';

const SHARED = Object.freeze({ ready: false, busy: false, working: [], status: null, focus: null, settings: defaultPreferences('en'), person: '', version: '', project: null });

/** Whether an operation is going on, for the control that starts it. Others are not held up. */
export const isWorking = (state, command) => state.working.includes(command);

/** Runs `hook` when there is news. News that comes meanwhile is worth one more run, however many times it came. */
function oneAtATime(hook) {
  let going = false;
  let again = false;
  return async () => {
    again = true;
    if (going) return;
    going = true;
    try { while (again) { again = false; await hook(); } } finally { going = false; }
  };
}

export function createSession({ ask, listen = () => {}, parts }) {
  const aboutProject = new Set(commandsOf(parts.filter((part) => Object.keys(part.perProject).length > 0)));
  const perProject = joinOnce('state for a project', parts.map((part) => part.perProject));
  let state = Object.freeze({ ...joinOnce('state', [SHARED, perProject, ...parts.map((part) => part.state)]), view: inPlace(parts, 'main')[0] });
  const listeners = new Set();
  const running = new Map();
  const change = (next) => { state = { ...state, ...next }; for (const listener of listeners) listener(); };
  /** What was done and is still to be read, or null. */
  let done = null;
  const said = (key, values) => ({ key, values, ...(done ? { beside: done } : {}) });
  const say = (key, values) => change({ status: said(key, values) });
  /** Says that something was done. What ends after it is said beside it. */
  const confirm = (key, values) => { say(key, values); done = { key, values }; };
  /** The person has gone on: what is said next stands alone. */
  const goOn = () => { done = null; };
  const moveTo = (id) => change({ focus: { id } });
  const send = async (command, input) => { try { return await ask(command, input); } catch { return { ok: false, error: 'unexpected' }; } };
  /**
   * The same command is asked again only when its last answer is there: the computer's side would refuse it, and
   * an old answer that came later would take the place of the new one.
   */
  const asking = new Map();
  function request(command, input) {
    const before = asking.get(command);
    const answer = before ? before.then(() => send(command, input)) : send(command, input);
    asking.set(command, answer);
    answer.then(() => { if (asking.get(command) === answer) asking.delete(command); });
    return answer;
  }

  /** What is still going on, or nothing. */
  const waiting = () => { const last = [...running.values()].at(-1); return last ? { key: last.working, waiting: true } : null; };
  const names = () => ({ working: [...new Set([...running.values()].map((one) => one.command))], busy: running.size > 0 });

  /**
   * Asks for one thing, says that it is working, then uses the answer or says what went wrong. Different
   * operations go on side by side; the same one twice does not. The answer to a command of a part that keeps
   * something for each project is dropped when that project is no longer open. `one` says what counts as the
   * same operation, and is the command unless the caller says more.
   */
  async function act(command, input, use = () => {}, working = 'app.working', one = command) {
    if (running.has(one)) { say('error.busy'); return; }
    goOn();
    const { project } = state;
    const answer = request(command, input);
    running.set(one, { command, answer, working });
    change({ ...names(), status: waiting() });
    const reply = await answer;
    running.delete(one);
    const gone = aboutProject.has(command) && state.project !== project;
    const status = state.status?.waiting ? waiting() : state.status;
    change({ ...names(), status: reply.ok || gone ? status : said(`error.${reply.error}`) });
    if (reply.ok && !gone) await use(reply.data);
  }

  /**
   * Opens one of the pages that a list names. Another page asked for meanwhile waits for its turn and is opened
   * too; the same page twice is the same operation.
   */
  const open = (command, id, use) => act(command, { id }, use, 'app.working', `${command} ${id}`);

  /** Everything known about a project. The only way in, for one just chosen and for one that was open already. */
  async function openProject(project) {
    change({ project, ...perProject });
    if (project) await Promise.all(parts.map((part) => part.onProject?.(kit, project, () => state.project === project)));
  }

  /** One after the other, so that two quick choices are both kept. */
  let settling = Promise.resolve();
  function changeSetting(name, value) {
    settling = settling.then(async () => {
      const reply = await request('settings.change', { ...state.settings, [name]: value });
      if (reply.ok) change({ settings: reply.data });
      else say(`error.${reply.error}`);
    });
    return settling;
  }

  /** Whether something that was typed would be lost, in any part. */
  const isUnsaved = () => parts.some((part) => part.unsaved(state));

  const kit = Object.freeze({
    get: () => state, change, say, confirm, goOn, moveTo, request, act, open, openProject,
    /** Until an operation that may be going on has ended. */
    settled: (command) => running.get(command)?.answer,
    isUnsaved,
  });

  return Object.freeze(joinOnce('action', [{
    getState: () => state,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    async start() {
      for (const part of parts) for (const [name, hook] of Object.entries(part.onNews)) listen(name, oneAtATime(() => hook(kit)));
      const [app] = await Promise.all([request('app.state'), ...parts.map((part) => part.onStart?.(kit))]);
      if (app.ok) change({ settings: app.data.settings, person: app.data.person, version: app.data.version });
      change({ ready: true });
      moveTo('page');
      // The app outlives its window on macOS, so a new window can find a project open already.
      await Promise.all([...parts.map((part) => part.onReady?.(kit)), app.ok && openProject(app.data.project)]);
      // Last: a project that opens starts work of its own, and that takes away what was said before.
      if (app.ok && app.data.restarted) confirm('app.restarted');
      else if (app.ok && app.data.endedBadly) confirm('app.ended-badly');
    },
    /** What was said about the page before is gone; work that is still going on is said again. */
    async show(view) {
      const from = state.view;
      goOn();
      change({ view, status: waiting() });
      moveTo('title');
      await parts.find(({ id }) => id === view)?.onShow?.(kit, from);
    },
    /** The button that closes the notice goes away with it, so the keyboard goes back to the page. */
    closeNotice() { goOn(); change({ status: null }); moveTo('page'); },
    moveTo,
    isUnsaved,
    changeSetting,
  }, ...parts.map((part) => part.actions(kit))]));
}
