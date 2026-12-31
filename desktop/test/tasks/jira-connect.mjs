/** The pages that connect Jira over the real commands, the real program of the product and an invented Jira. No window and no network. */
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rolldown } from 'rolldown';
import { createJiraProgram } from '../../src/computer/tasks/jira-program.mjs';
import { createJiraSeen } from '../../src/computer/tasks/jira-seen.mjs';
import { readGuides } from '../../src/core/guides.mjs';
import { definePart } from '../../src/core/part.mjs';
import { defaultPreferences } from '../../src/core/preferences.mjs';
import { createSession } from '../../src/core/session.mjs';
import connect from '../../src/parts/connect/part.mjs';
import { commands as commandsOf } from '../../src/parts/jira/computer.mjs';
import jiraPart from '../../src/parts/jira/part.mjs';
import { textsOutsideText } from '../native/bundle.mjs';
import { FOLDER, onJira } from './jira-pages.mjs';

const at = (name) => fileURLToPath(new URL(name, import.meta.url));
const GUIDES = readGuides(JSON.parse(readFileSync(at('../../../plugins/emberdoor-core/data/integrations.json'), 'utf8')));

/** `{ draw, remove }`: the two pages, put together once for a file of tests. */
export async function drawing() {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'jira-pages-'));
  const bundle = await rolldown({ input: at('../native/jira.jsx'), platform: 'node', resolve: { alias: { 'react-native': at('../native/react-native.mjs') }, modules: [at('../../node_modules')] }, onLog: () => {} });
  await bundle.write({ file: path.join(directory, 'out.mjs'), format: 'esm', codeSplitting: false });
  await bundle.close();
  return { ...await import(pathToFileURL(path.join(directory, 'out.mjs')).href), remove: () => rm(directory, { recursive: true, force: true }) };
}

const plainOf = (markup) => markup.replace(/<[^>]*>/g, '\n').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\n+/g, '\n');

/**
 * One app with the connections and the page of Jira. `platform` is the system it runs on, `more` what the part is given in another
 * way. `sent` has every request of the window, `texts()` what is on the page, and is strict about every text and every id.
 * `broken` says which steps on the way could not be drawn.
 */
export async function pages(draw, { language = 'it', faults, signIn = null, more = {}, ...options } = {}) {
  const it = await onJira({ faults, signIn, ...options });
  // The page says "today" by the clock of this computer, so the invented Jira answers by it too.
  it.site.jira.now = Date.now();
  const [sent, copied, opened] = [[], [], []];
  const jiraSeen = createJiraSeen({ dataStore: it.given.dataStore }, { now: it.site.now });
  const given = { ...it.given, jiraSeen, copyText: (text) => copied.push(text), openListed: async (page) => opened.push(page), ...more };
  const own = commandsOf(given, { jira: (all) => createJiraProgram(all, { startProgram: it.site.startProgram, now: it.site.now }) });
  const answers = {
    'app.state': () => ({ settings: defaultPreferences(language), person: 'maria', version: '1', project: { name: 'orders', path: FOLDER } }),
    'guides.read': () => GUIDES, ...own,
  };
  const ask = async (command, input) => {
    sent.push([command, input]);
    try { return { ok: true, data: await answers[command](input) }; } catch (error) { return { ok: false, error: error.code ?? 'unexpected' }; }
  };
  const parts = [definePart({ id: 'app', commands: ['app.state'] }), connect, jiraPart];
  const session = createSession({ ask, parts });
  await session.start();
  function texts(view = session.getState().view) {
    const markup = draw({ session, parts, view });
    assert.deepEqual(textsOutsideText(markup), []);
    const ids = [...markup.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(ids.filter((one, i) => ids.indexOf(one) !== i), [], 'no id is there twice');
    assert.doesNotMatch(markup, /undefined|\[object/);
    return { markup, ids, text: plainOf(markup) };
  }
  const broken = [];
  session.subscribe(() => { if (['connect', 'jira'].includes(session.getState().view)) try { texts(); } catch (error) { broken.push(error.message); } });
  /** Only the card of Jira. */
  function card() {
    const { markup } = texts('connect');
    const from = markup.indexOf('id="platform-jira"');
    return plainOf(markup.slice(from, markup.indexOf('id="toggle-jira"', from)));
  }
  return { it, session, broken, sent, copied, opened, jiraSeen, texts, card, link: () => session.getState().jiraLink, asked: () => it.site.asked.length, close: it.close };
}
