/** What the page is served: its own files, and one stream with the events, the panels' source and the inventory. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectMark } from './from-hook.mjs';
import { diskReader, follow } from './disk.mjs';
import { readProject } from './project.mjs';
import { openStream } from './server.mjs';
import { spriteOf } from './sprite.mjs';

const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const JS = 'text/javascript; charset=utf-8';
/** A closed list: nothing else of the disk can be asked for. The modules are the ones the pane imports too. */
const FILES = {
  '/': ['page/index.html', 'text/html; charset=utf-8'], '/page.css': ['page/page.css', 'text/css; charset=utf-8'], '/page.mjs': ['page/page.mjs', JS], '/draw.mjs': ['page/draw.mjs', JS],
  ...Object.fromEntries(['office', 'timeline', 'floor', 'sprite', 'text-view', 'panels', 'panel-text'].map((n) => [`/lib/${n}.mjs`, [`lib/${n}.mjs`, JS]])),
};
export const SERVED = Object.freeze(Object.values(FILES).map(([file]) => file));

/** The icon of the page is one of the figures, made when it is asked for: no picture file ships. */
export function icon() {
  const rows = spriteOf('emberdoor-office', 'working');
  const cells = rows.flatMap((row, y) => row.map((colour, x) => (colour ? `<rect x="${x}" y="${y}" width="1" height="1" fill="${colour}"/>` : '')));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${rows[0].length} ${rows.length}">${cells.join('')}</svg>`;
}

/** `inventory` answers the question "what is installed" when it is asked, not on a timer. */
export function liveRoute({ data, project, everyMs = 250, projectEveryMs = 1000, inventory = async () => null, streams }) {
  const about = { mark: project ? projectMark(project) : null };
  const listen = (response) => {
    const write = openStream(response, streams());
    const record = follow(data);
    let last = '';
    let reading = false;
    write('about', about);
    const news = () => {
      try {
        const { again, events } = record.next();
        if (again || events.length > 0) write('record', { again, events });
      } catch { write('trouble', { what: 'record' }); }
    };
    const panels = async () => {
      if (reading || !project) return;
      reading = true;
      try {
        const text = JSON.stringify(await readProject(diskReader, project));
        if (text !== last) { last = text; write('project', JSON.parse(text)); }
      } catch { write('trouble', { what: 'project' }); } finally { reading = false; }
    };
    news();
    panels();
    const timers = [setInterval(news, everyMs), setInterval(panels, projectEveryMs)];
    response.on('close', () => timers.forEach(clearInterval));
  };
  return async ({ path: asked, response, send }) => {
    if (asked === '/events') return listen(response);
    if (asked === '/installed') return send(200, 'application/json; charset=utf-8', JSON.stringify(await inventory()));
    if (asked === '/icon.svg') return send(200, 'image/svg+xml', icon());
    const file = Object.hasOwn(FILES, asked) ? FILES[asked] : null;
    return file ? send(200, file[1], fs.readFileSync(path.join(PLUGIN, file[0]))) : false;
  };
}
