/**
 * The sessions this app started, kept in memory and nowhere else. The window reads them by asking; it is
 * given names, times and results, and the texts of a conversation only when it opens that conversation.
 */
import { readEvent } from '../../core/agents/office-event.mjs';
import { apply, emptyOffice, view } from '../../core/agents/office.mjs';
import { createPermissions } from '../../core/agents/permissions.mjs';
import { isLimit, isMessage } from '../../core/agents/port.mjs';
import { describeCall } from '../../core/agents/request-text.mjs';

const MOST_AT_ONCE = 4;
const MOST_KEPT = 20;
const MOST_TEXTS = 500;
const LONGEST_TEXT = 200_000;
const READ_WITHIN_MS = 20_000;
const SESSION_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const NEW = Object.freeze({ phase: 'starting', signIn: null, agents: [], texts: [], calls: [], use: null, limitReached: null, outcome: null, reason: null, unread: 0, handle: null });
const refused = (reason) => ({ outcome: 'refused', reason });

/** A text at the end, in the place of the ones it replaces. A long one is cut, and says so. */
function withText(texts, { text, replaces = [], ...entry }, changed) {
  const kept = texts.filter((t) => t.id !== entry.id && !replaces.includes(t.id));
  return [...kept, { ...entry, text: text.slice(0, LONGEST_TEXT), cut: text.length > LONGEST_TEXT, changed }].slice(-MOST_TEXTS);
}

/** Which tool waits, and what for only in the conversation that is open: with the long texts the dialog has no room for. */
function showCall(call, open) {
  const described = describeCall(call);
  const base = { id: call.id, agent: call.agent, tool: described.tool };
  return open ? { ...base, ...described, long: described.counted.map(({ name }) => ({ name, text: String(call.input[name]) })) } : base;
}

/**
 * `begin(options)` starts the program (port.mjs), or gives back the word for why it cannot. `list()` gives the
 * sessions of this computer or null. `askStart` and `askPermission` put a question to the person in a dialog
 * of the system.
 */
export function createDesk({ begin, list, askStart, askPermission, projectKey, now, after, newId }) {
  let office = emptyOffice();
  let sessions = new Map();
  let version = 1;
  let starting = false;
  let closing = false;
  let beginning = Promise.resolve();
  let readers = [];

  const changed = () => { version += 1; const waiting = readers; readers = []; for (const wake of waiting) wake(); };
  const update = (id, fields) => { sessions = new Map(sessions).set(id, { ...sessions.get(id), ...fields }); };
  const forget = (id) => { sessions = new Map([...sessions].filter(([key]) => key !== id)); };
  const alive = () => [...sessions.values()].filter((s) => s.phase !== 'over');
  const mine = (id, project) => { const session = sessions.get(id); return session?.project === project ? session : null; };
  const say = (id, entry) => update(id, { texts: withText(sessions.get(id).texts, entry, version + 1) });

  const permissions = createPermissions({
    waiting: (id, call) => sessions.get(id)?.calls.find((c) => c.id === call) ?? null,
    answer(id, call, yes) {
      const { calls, handle } = sessions.get(id);
      update(id, { calls: calls.filter((c) => c.id !== call) });
      const taken = handle.answer(call, yes);
      changed();
      return taken;
    },
    askPerson: ({ session: id, call, described, signal }) => askPermission({ described, signal, project: sessions.get(id).project, agent: call.agent === 'main' ? null : office.sessions[id]?.agents[call.agent]?.type ?? call.agent }),
  });

  /** What each piece of news (port.mjs, stream.mjs) changes in the session it comes from. */
  const HEARD = {
    event(id, { event }) {
      const read = readEvent({ ts: new Date(now()).toISOString(), session_id: id, project: projectKey(sessions.get(id).project), ...event });
      if (read) office = apply(office, read);
    },
    ready: (id, { signIn, agents }) => update(id, { phase: 'open', signIn, agents }),
    part: (id, { text }) => say(id, { id: 'writing', who: 'main', from: 'main', text: `${sessions.get(id).texts.find((t) => t.id === 'writing')?.text ?? ''}${text}` }),
    text: (id, { who, from, text, id: textId, replaces }) => say(id, { id: textId, who, from, text, replaces: who === 'main' ? [...replaces, 'writing'] : replaces }),
    about: (id, { agent, text }) => say(id, { id: `about-${agent}`, who: agent, from: 'about', text }),
    ask: (id, { request }) => update(id, { calls: [...sessions.get(id).calls, request] }),
    withdrawn(id, { id: call }) { update(id, { calls: sessions.get(id).calls.filter((c) => c.id !== call) }); permissions.withdraw(id, call); },
    limit: (id, { until }) => update(id, { limitReached: { until } }),
    turn(id, { outcome, use }) {
      const { texts, use: before, limitReached } = sessions.get(id);
      update(id, { outcome, use: use ?? before, limitReached: outcome === 'limit' ? limitReached ?? { until: null } : null, texts: texts.filter((t) => t.id !== 'writing') });
    },
    over(id, { reason, unread }) { update(id, { phase: 'over', reason, unread, calls: [] }); permissions.withdraw(id); },
  };

  /** A session open in two places loses messages, so one that is alive somewhere is not opened here too. */
  async function obstacleTo(resume) {
    if (!SESSION_ID.test(resume)) return 'unknown-session';
    if (sessions.has(resume) && sessions.get(resume).phase !== 'over') return 'open-elsewhere';
    const known = await list();
    if (known === null) return 'cannot-tell';
    return known.some((s) => s.id === resume && s.alive) ? 'open-elsewhere' : null;
  }
  function makeRoom() {
    const over = [...sessions.values()].filter((s) => s.phase === 'over');
    for (const { id } of over.slice(0, Math.max(0, over.length - MOST_KEPT))) forget(id);
  }

  async function start(project, { resume = null, limitUsd = null } = {}) {
    if (!isLimit(limitUsd)) return refused('limit');
    if (closing) return refused('closing');
    if (starting) return refused('dialog-open');
    if (alive().length >= MOST_AT_ONCE) return refused('too-many');
    starting = true;
    try {
      const obstacle = resume === null ? null : await obstacleTo(resume);
      if (obstacle) return refused(obstacle);
      if ((await askStart({ project, limitUsd })) !== true || closing) return { outcome: 'cancelled' };
      const id = resume ?? newId();
      makeRoom();
      sessions = new Map(sessions).set(id, { ...NEW, id, project, limitUsd });
      beginning = begin({ id, resume: resume !== null, limitUsd, project, onNews: (news) => { HEARD[news.say]?.(id, news); changed(); } });
      const handle = await beginning;
      if (typeof handle === 'string') { forget(id); return refused(handle); }
      update(id, { handle });
      changed();
      return { outcome: 'started', session: id };
    } finally { starting = false; }
  }

  function send(project, { session: id, text, agent = 'main' }) {
    const session = mine(id, project);
    if (!session) return refused('unknown-session');
    // The program takes messages for the conversation only. Sent there, this one would reach somebody else.
    if (agent !== 'main') return refused('one-agent');
    if (!isMessage(text)) return refused('message');
    if (session.phase !== 'open' || !session.handle?.send(text)) return refused('not-open');
    say(id, { id: newId(), who: 'main', from: 'person', text });
    update(id, { limitReached: null });
    changed();
    return { outcome: 'sent' };
  }

  function look(project, { open = null, textsAfter = 0 }) {
    const here = [...sessions.values()].filter((s) => s.project === project);
    const others = alive().filter((s) => s.project !== project);
    const ids = new Set(here.map((s) => s.id));
    const show = ({ handle: _handle, texts: _texts, project: _project, calls, ...session }) => ({ ...session, calls: calls.map((call) => showCall(call, session.id === open)) });
    return {
      version, sessions: here.map(show), office: { sessions: view(office, now()).sessions.filter((s) => ids.has(s.id)) },
      others: { sessions: others.length, waiting: others.filter((s) => s.calls.length > 0).length },
      texts: ids.has(open) ? sessions.get(open).texts.filter((t) => t.changed > textsAfter) : [],
    };
  }
  /** What there is now, or as soon as something changes after `last`; the same again when nothing does for a while. */
  async function read(project, { after: last = 0, ...what } = {}) {
    if (version <= last) {
      await new Promise((resolve) => {
        const wake = () => { cancel(); resolve(); };
        const cancel = after(READ_WITHIN_MS, () => { readers = readers.filter((r) => r !== wake); resolve(); });
        readers = [...readers, wake];
      });
    }
    return look(project, what);
  }

  const act = (name) => (project, { session: id, agent }) => {
    const session = mine(id, project);
    if (session?.phase !== 'open') return refused(session ? 'not-open' : 'unknown-session');
    return session.handle?.[name](agent) ? { outcome: 'asked' } : refused('nothing-to-stop');
  };
  return Object.freeze({
    start, send, read,
    /** Puts the question of one waiting call to the person. It takes no answer from who calls it. */
    question: async (project, { session, call }) => (mine(session, project) ? permissions.request({ session, id: call }) : refused('unknown-session')),
    interrupt: act('interrupt'),
    stopAgent: act('stopAgent'),
    async end(project, { session: id }) {
      const session = mine(id, project);
      if (!session?.handle || session.phase === 'over') return refused(session ? 'not-open' : 'unknown-session');
      await session.handle.end();
      return { outcome: 'ended' };
    },
    /** The sessions of this project that were started somewhere else. Null when it is not known. */
    async elsewhere(project) {
      const known = await list();
      return known === null ? null : known.filter((s) => s.path === project && !sessions.has(s.id)).map(({ path: _path, ...s }) => s);
    },
    aliveCount: () => alive().length,
    /** Ends what this app started, and nothing else. */
    async endAll() {
      closing = true;
      const last = await beginning.catch(() => null);
      await Promise.all([last, ...alive().map((s) => s.handle)].map((handle) => handle?.end?.()));
    },
  });
}
