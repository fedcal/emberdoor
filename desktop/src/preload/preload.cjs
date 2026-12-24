'use strict';

// The whole bridge between the window and the app: one function that asks, and one that hears that something
// has changed. The names of both are fixed when the window is made, by the list of parts (src/parts/index.mjs).
const { contextBridge, ipcRenderer } = require('electron');

const namesOf = (what) => {
  const start = `--emberdoor-${what}=`;
  const given = process.argv.find((argument) => argument.startsWith(start));
  return new Set(given ? given.slice(start.length).split(',').filter(Boolean) : []);
};
const COMMANDS = namesOf('commands');
const NEWS = namesOf('news');

contextBridge.exposeInMainWorld('emberdoor', {
  ask: (name, input) => (COMMANDS.has(name) ? ipcRenderer.invoke(name, input) : Promise.resolve({ ok: false, error: 'unexpected' })),
  listen: (name, listener) => {
    if (!NEWS.has(name)) return false;
    ipcRenderer.on('news', (_event, said, count) => { if (said === name) listener(count); });
    return true;
  },
});
