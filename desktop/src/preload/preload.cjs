'use strict';

// The whole bridge between the window and the app: a function that asks, with a fixed list of names, and one
// that listens to the only thing the app says by itself, how the window is.
const { contextBridge, ipcRenderer } = require('electron');

const COMMANDS = new Set([
  'app.state', 'settings.change', 'project.choose', 'project.inspect', 'project.doctor', 'project.startClaude',
  'config.load', 'config.save', 'guides.read', 'guides.open', 'about.read', 'about.open', 'contributors.read', 'log.read', 'log.clear', 'limits.read', 'limits.open', 'display.read', 'display.change', 'cycle.read', 'cycle.openPlatform', 'cycle.ask',
]);

contextBridge.exposeInMainWorld('foundry', {
  ask: (name, input) => (COMMANDS.has(name) ? ipcRenderer.invoke(name, input) : Promise.resolve({ ok: false, error: 'unexpected' })),
  watch: (listener) => { ipcRenderer.on('display-changed', (_event, state) => listener(state)); },
});
