/** The page: it hears the events, keeps the same office as every other view, and shows it. It sends nothing back. */
import { view } from './lib/office.mjs';
import { emptyTimeline, feed, until } from './lib/timeline.mjs';
import { floorOf, saidOf } from './lib/floor.mjs';
import { SIGNS } from './lib/sprite.mjs';
import { panelsFor } from './lib/panels.mjs';
import { gateLines, memoryLines, tokenLines } from './lib/panel-text.mjs';
import { ASKED_NOTE, lasting, lastHeard } from './lib/text-view.mjs';
import { draw, planOf } from './draw.mjs';

const RECENT = 5;
const STEP_MS = 250;
const at = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const night = matchMedia('(prefers-color-scheme: dark)');

let timeline = emptyTimeline();
let project = null;
let mark = null;
/** null while the page follows what happens; a time of the past while it replays. */
let moment = null;
let playing = false;
let plan = null;
let askedBefore = null;

const element = (tag, properties = {}, ...children) => {
  const made = Object.assign(document.createElement(tag), properties);
  made.append(...children);
  return made;
};
/** Rebuilt only when the words change, so that a reader's place and a selection are not lost each second. */
const put = (parent, key, build) => { if (parent.dataset.shows === key) return; parent.dataset.shows = key; parent.replaceChildren(...build()); };
const say = (parent, lines) => put(parent, lines.map((l) => l.text).join('\n'), () => lines.map((l) => element('li', {}, l.href ? element('a', { href: l.href, rel: 'noreferrer' }, l.text) : l.text)));

const eventsOf = (id) => timeline.events.filter((e) => e.session_id === id);
const spanOf = (events) => [Date.parse(events[0].ts), Date.parse(events[events.length - 1].ts)];
const sorted = (sessions) => [...sessions].sort((a, b) => lastHeard(b) - lastHeard(a));

/** What of the project was known at a moment. */
const projectAt = (time) => (project && time !== null ? { ...project, metrics: project.metrics?.filter((m) => Date.parse(m.ts) <= time) ?? null } : project);
/** The state folder read is that of one project: sessions of another have nothing measured. */
const projectOf = (session, time) => (session.project !== null && session.project === mark ? projectAt(time) : null);

function current() {
  const chosen = at('session').value;
  const now = moment ?? Date.now();
  const office = moment === null ? timeline.office : until(eventsOf(chosen), moment);
  const all = sorted(view(office, now).sessions);
  const sessions = chosen ? all.filter((s) => s.id === chosen) : all.slice(0, RECENT);
  return { now, chosen, sessions, hidden: chosen ? 0 : all.length - sessions.length, floors: sessions.map((session) => {
    const panels = panelsFor(session, timeline.events, projectOf(session, moment));
    return { session, panels, title: titleOf(session, now), rooms: floorOf(session, now, panels) };
  }) };
}
const titleOf = (session, now) => `Session ${session.id.slice(0, 8)}, last news ${lasting(now - lastHeard(session))} ago`;

function rowOf(desk) {
  const cell = (name, text) => { const made = element('td', {}, text); made.dataset.name = name; return made; };
  const { word } = SIGNS[desk.pose];
  const pose = element('span', { className: 'pose' }, word);
  pose.dataset.pose = desk.pose;
  const notes = [desk.gate ? `gate ${desk.gate}` : '', desk.handoff ? `handoff ${desk.handoff.status}${desk.handoff.to.length ? ` to ${desk.handoff.to.join(', ')}` : ''}` : ''].filter(Boolean).join('; ');
  const state = cell('State', '');
  state.replaceChildren(pose, saidOf(desk, word).slice(word.length));
  return element('tr', {}, element('th', { scope: 'row' }, desk.name), cell('Room', desk.room), state, cell('Tool', [desk.tool, desk.call].filter(Boolean).join(', ')), cell('Time', desk.time), cell('Notes', notes));
}

function showPeople({ floors, hidden }) {
  const key = JSON.stringify(floors.map((f) => [f.title, f.rooms]));
  put(at('people'), key, () => floors.map((f) => element('div', { className: 'session' }, element('h3', {}, f.title), element('table', {},
    element('thead', {}, element('tr', {}, ...['Agent', 'Room', 'State', 'Tool', 'Time', 'Notes'].map((t) => element('th', { scope: 'col' }, t)))),
    element('tbody', {}, ...f.rooms.flatMap((r) => r.desks.map(rowOf)))))));
  const asked = floors.some((f) => f.rooms.some((r) => r.desks.some((d) => d.asked)));
  at('asked').textContent = asked ? ASKED_NOTE : '';
  at('older').textContent = hidden > 0 ? `${hidden} older sessions are not shown. Choose one from the list.` : '';
}

/** Said aloud only when somebody asks: a page that speaks at each event is switched off. */
function announce({ floors }) {
  const asked = floors.flatMap((f) => f.rooms.flatMap((r) => r.desks.filter((d) => d.pose === 'asked').map((d) => `${f.session.id} ${d.id}|${d.name}`)));
  const news = askedBefore === null ? [] : asked.filter((w) => !askedBefore.includes(w));
  askedBefore = asked;
  if (news.length > 0) at('news').textContent = `${news.map((w) => w.slice(w.lastIndexOf('|') + 1)).join(', ')} asked for a permission.`;
}

function showSessions(sessions) {
  const select = at('session');
  const key = sessions.map((s) => s.id).join();
  if (select.dataset.shows === key) return;
  select.dataset.shows = key;
  const chosen = select.value;
  select.replaceChildren(element('option', { value: '' }, 'All recent sessions'), ...sessions.map((s) => element('option', { value: s.id }, `${s.id.slice(0, 8)}, began ${new Date(eventsOf(s.id)[0]?.ts ?? 0).toLocaleString('en-GB')}`)));
  select.value = sessions.some((s) => s.id === chosen) ? chosen : '';
}

function showPanels({ chosen, floors }) {
  const one = chosen ? floors[0] : null;
  at('panels').hidden = !one;
  at('pick').hidden = Boolean(chosen);
  at('replay').hidden = !chosen;
  if (!one) return;
  const names = new Map(one.rooms.flatMap((r) => r.desks.map((d) => [d.id, d.name])));
  say(at('gates'), gateLines(one.panels, names).map((text, i) => ({ text, href: one.panels.gates[i]?.page })));
  say(at('tokens'), tokenLines(one.panels).map((text) => ({ text })));
  say(at('memory'), memoryLines(one.panels).map((text) => ({ text })));
  const [from, to] = spanOf(eventsOf(chosen));
  if (moment === null) at('moment').value = at('moment').max;
  else at('moment').value = String(to > from ? Math.round(((moment - from) / (to - from)) * 1000) : 1000);
  const clock = new Date(moment ?? to).toLocaleTimeString('en-GB');
  at('when').textContent = clock;
  at('moment').setAttribute('aria-valuetext', clock);
  at('live').hidden = moment === null;
}

const status = (state, text) => { const shown = at('state'); if (shown.textContent !== text) shown.textContent = text; shown.dataset.state = state; };
let connected = false;
function refresh() {
  if (!connected && timeline.events.length === 0) return;
  const now = current();
  showSessions(sorted(view(timeline.office, Date.now()).sessions));
  showPeople(now);
  showPanels(now);
  announce(now);
  at('empty').hidden = timeline.events.length > 0;
  at('empty').textContent = 'Nothing is recorded yet. The recorder writes while the plugin emberdoor-office is enabled, from the next session on.';
  at('office').parentElement.hidden = now.floors.length === 0;
  if (moment !== null) status('replay', `Replay of the past, ${new Date(moment).toLocaleString('en-GB')}`);
  else if (connected) status('live', timeline.events.length > 0 ? `Following the record. Last event ${lasting(Date.now() - Date.parse(timeline.events.at(-1).ts))} ago` : 'Following the record');
  const width = at('office').clientWidth;
  if (width > 0) plan = planOf(now.floors, width);
  changed = true;
}

let changed = false;
let frame = 0;
const still = () => calm.matches || at('still').checked;
/** Paints when something changed or a figure has to move, never without a reason. */
function paint() {
  const next = still() ? 0 : Math.floor(performance.now() / STEP_MS) % 2;
  if (plan && (changed || next !== frame)) {
    frame = next;
    const began = performance.now();
    draw(at('office'), plan, { frame, dark: night.matches });
    if (performance.getEntriesByName('office-frame').length > 600) performance.clearMeasures('office-frame');
    performance.measure('office-frame', { start: began, end: performance.now() });
    if (changed && timeline.events.length > 0) document.body.dataset.shown = timeline.events.at(-1).ts;
    changed = false;
  }
  requestAnimationFrame(paint);
}

const source = new EventSource('events');
const hear = (name, act) => source.addEventListener(name, (message) => { act(JSON.parse(message.data)); refresh(); });
hear('about', (data) => { connected = true; mark = data.mark; });
hear('record', ({ again, events }) => { timeline = feed(again ? emptyTimeline() : timeline, events); });
hear('project', (data) => { project = data; });
hear('trouble', ({ what }) => { if (what === 'project') project = null; });
source.addEventListener('error', () => { connected = false; status('lost', 'Not following any more: the office was closed or cannot be reached. What is below is old.'); });

at('session').addEventListener('change', () => { moment = null; playing = false; at('play').textContent = 'Replay'; refresh(); });
at('moment').addEventListener('input', () => {
  const [from, to] = spanOf(eventsOf(at('session').value));
  moment = from + ((to - from) * Number(at('moment').value)) / 1000;
  refresh();
});
at('live').addEventListener('click', () => { moment = null; playing = false; at('play').textContent = 'Replay'; at('play').focus(); refresh(); });
at('play').addEventListener('click', () => {
  const [from, to] = spanOf(eventsOf(at('session').value));
  playing = !playing;
  if (playing && (moment === null || moment >= to)) moment = from;
  at('play').textContent = playing ? 'Pause' : 'Go on';
  refresh();
});
at('still').addEventListener('change', () => { changed = true; });

const several = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`;
at('look').addEventListener('click', async () => {
  at('looked').textContent = 'Looking';
  try {
    const found = await (await fetch('installed')).json();
    if (!found) { at('looked').textContent = 'Not measured: emberdoor-core was not found beside this plugin.'; return; }
    at('looked').textContent = `Plugins found: ${found.plugins.length}. Read at ${new Date().toLocaleTimeString('en-GB')}.${(found.unread ?? []).map((why) => ` ${why}, so what is enabled was not measured.`).join('')}`;
    at('installed').replaceChildren(element('ul', {}, ...found.plugins.map((p) => {
      const drift = p.hooks.filter((h) => h.state === 'drift');
      const enabled = p.enabled === null ? 'enabled or not: not measured' : p.enabled ? 'enabled' : 'not enabled';
      const intact = { match: 'hooks as released', drift: `drift: ${[...new Set([...drift.map((h) => h.script), ...p.drifted.map((f) => f.split('/').at(-1))])].join(', ')}`, 'no-hooks': 'no hooks' }[p.integrity] ?? 'hooks not measured';
      return element('li', {}, `${p.name} ${p.version ?? ''}, ${enabled}, ${several(p.agents, 'agent')}, ${several(p.skills, 'skill')}, ${several(p.hooks.length, 'hook')}, ${intact}`);
    })));
  } catch { at('looked').textContent = 'Not measured: the office did not answer.'; }
});

let before = performance.now();
setInterval(() => {
  const now = performance.now();
  if (playing && moment !== null) {
    const [, to] = spanOf(eventsOf(at('session').value));
    moment = Math.min(to, moment + (now - before) * Number(at('speed').value));
    if (moment >= to) { playing = false; at('play').textContent = 'Replay again'; }
    refresh();
  }
  before = now;
}, 100);
setInterval(() => { if (!playing) refresh(); }, 1000);
new ResizeObserver(() => refresh()).observe(at('office').parentElement);
requestAnimationFrame(paint);
