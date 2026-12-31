/**
 * The office beside the chat: a mod of Claude Code. It opens only when the person types /office-pane, reads the
 * same record as the page and shows the session it is in. It holds no tool call, answers no question, asks the
 * network for nothing and starts no process: test/pane-calls.test.mjs reads this file and fails if it could.
 *
 * It writes once: when the plugin is switched off or removed, it deletes the record.
 */
import { view } from '../lib/office.mjs';
import { emptyTimeline, feed } from '../lib/timeline.mjs';
import { readRecord } from '../lib/office-event.mjs';
import { floorOf, saidOf } from '../lib/floor.mjs';
import { panelsFor } from '../lib/panels.mjs';
import { gateLines, memoryLines, tokenLines } from '../lib/panel-text.mjs';
import { cellsOf, svgOf } from '../lib/paint.mjs';
import { readProject } from '../lib/project.mjs';
import { SIGNS } from '../lib/sprite.mjs';
import { ASKED_NOTE } from '../lib/text-view.mjs';

const PANE = 'office';
const TITLE = 'Agent office';
const COMMAND = 'office-pane';
const EVERY_MS = 1000;
const FILES = ['events.1.jsonl', 'events.jsonl'];
const MOST_BYTES = 4_000_000;

const isAbsent = (e) => / failed: (?:ENOENT|ENOTDIR)$/.test(e?.message ?? '');
const orNull = (e) => { if (isAbsent(e)) return null; throw e; };
const joined = (...parts) => parts.join('/');

/** The same three questions the page's server asks the disk, asked through Claude Code. */
const readerOf = ($) => ({
  join: joined,
  text: (file) => $.fs.read(file).catch(orNull),
  list: async (dir) => (await $.fs.list(dir).catch(orNull))?.map((e) => ({ name: e.name, folder: e.kind === 'dir', at: e.mtimeMs })) ?? null,
});

/** What this module remembers. A reload starts it again, and the record is read again. */
let kept = { timeline: emptyTimeline(), project: null, size: null, trouble: null };
let places = null;
let timer = null;
let looking = false;

async function where($) {
  if (places) return places;
  const env = await $.process.hookEnv();
  places = { data: env.CLAUDE_PLUGIN_DATA, project: env.CLAUDE_PROJECT_DIR ?? (await $.session.cwd()), session: await $.session.id() };
  return places;
}

const wholeLines = (text) => text.slice(0, text.lastIndexOf('\n') + 1);

/** The timeline with what was added. When the file was changed for another one, both files are read again. */
async function news($, data) {
  const current = joined(data, FILES[1]);
  const size = (await $.fs.stat(current).catch(orNull))?.size ?? 0;
  if (kept.size !== null && size === kept.size) return kept;
  if (kept.size === null || size < kept.size) {
    const older = await $.fs.read(joined(data, FILES[0])).catch(orNull);
    const whole = size > 0 ? wholeLines(await $.fs.read(current)) : '';
    return { timeline: feed(emptyTimeline(), readRecord(`${older ?? ''}\n${whole}`).events), size: whole.length };
  }
  const whole = wholeLines(await $.fs.read(current, { offset: kept.size, length: Math.min(MOST_BYTES, size - kept.size) }));
  return { timeline: feed(kept.timeline, readRecord(whole).events), size: kept.size + whole.length };
}

async function look($) {
  if (looking) return;
  looking = true;
  try {
    const { data, project: root } = await where($);
    const { timeline, size } = await news($, data);
    const project = await readProject(readerOf($), root).catch(() => null);
    kept = { timeline, size, project, trouble: null };
  } catch { kept = { ...kept, trouble: 'The record could not be read. What is below may be old.' }; } finally { looking = false; }
}

async function tick($) {
  await look($);
  $.ui.invalidate('ui.render');
}
function begin($) { timer ??= $.clock.every(EVERY_MS, () => tick($)); }
function end() { timer?.cancel(); timer = null; }

export const register = (on) => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: COMMAND, description: 'Show who is working in this session, beside the chat' });
    places = null;
    return next(e);
  });

  on('command.run', { command: COMMAND }, async ($) => {
    await tick($);
    begin($);
    const { isPlaced, reason } = await $.ui.open({ id: PANE, title: TITLE });
    return { text: isPlaced ? 'The office is open beside the chat. It shows what was reported and cannot act on anything.' : `The office could not be shown here (${reason}).` };
  });

  on('ui.close', { id: PANE }, ($, e, next) => { end(); return next(e); });

  // Raised only when the plugin is switched off or removed, never by a reload or an update.
  on('session.end', { reason: 'unload' }, async ($, e, next) => {
    end();
    const { data } = await where($);
    for (const file of FILES) await $.fs.remove(joined(data, file)).catch(() => undefined);
    return next(e);
  });

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, ...drawn } = $.ui.resolve(e);
    // After a reload the pane is still open and this module has read nothing yet.
    if (kept.size === null) await look($);
    begin($);
    const { timeline, project, trouble } = kept;
    const now = await $.clock.now();
    const { session: id } = await where($);
    const session = view(timeline.office, now).sessions.find((s) => s.id === id);
    const line = (text, more = {}) => h(Text, more, text);
    const foot = line('This shows what was reported. It proves nothing about the work.', { dimColor: true });
    if (!session) return h(Box, { flexDirection: 'column' }, line(trouble ?? 'Nothing is recorded for this session yet.'), foot);
    const panels = panelsFor(session, timeline.events, project);
    const rooms = floorOf(session, now, panels);
    const desks = rooms.flatMap((r) => r.desks);
    const alt = desks.map((d) => `${d.name}: ${SIGNS[d.pose].word}`).join('; ');
    const width = e.props.bodyColumns ?? 60;
    let picture;
    // By the surface, not by whether the element is there: elsewhere Raster is an empty box.
    if (e.surface === 'terminal') {
      const { columns, rows, words } = cellsOf(rooms, width);
      picture = h(drawn.Raster, { key: 'floor', columns, rows, cells: new Uint8Array(words.buffer).toBase64() });
    } else picture = h(drawn.Svg, { source: svgOf(rooms), alt });
    const names = new Map(desks.map((d) => [d.id, d.name]));
    const block = (title, lines) => [line(title, { bold: true }), ...lines.map((text) => line(text))];
    return h(Box, { flexDirection: 'column' },
      ...(trouble ? [line(trouble)] : []),
      picture,
      ...block('Who is here', desks.map((d) => `${SIGNS[d.pose].mark} ${d.name} (${d.room}) ${saidOf(d, SIGNS[d.pose].word)}${d.tool ? `, ${d.tool}` : ''}, ${d.time}`)),
      ...(desks.some((d) => d.asked) ? [line(ASKED_NOTE, { dimColor: true })] : []),
      ...block('Gates', gateLines(panels, names)), ...block('Tokens and context', tokenLines(panels, names)), ...block('Memory and handoffs', memoryLines(panels)),
      foot);
  });
};
