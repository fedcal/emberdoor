'use strict';

// The whole bridge between the window and the app: one function, a fixed list of names.
const { contextBridge, ipcRenderer } = require('electron');

const COMMANDS = new Set([
  'app.state', 'settings.change', 'project.choose', 'project.inspect', 'project.doctor', 'project.startClaude',
  'config.load', 'config.save', 'guides.read', 'guides.open', 'about.read', 'about.open', 'contributors.read', 'log.read', 'log.clear', 'limits.read', 'limits.open', 'cycle.read', 'cycle.openPlatform', 'cycle.ask',
]);

contextBridge.exposeInMainWorld('foundry', {
  ask: (name, input) => (COMMANDS.has(name) ? ipcRenderer.invoke(name, input) : Promise.resolve({ ok: false, error: 'unexpected' })),
});
