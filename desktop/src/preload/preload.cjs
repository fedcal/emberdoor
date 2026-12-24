'use strict';

// The whole bridge between the window and the app: one function, a fixed list of names.
const { contextBridge, ipcRenderer } = require('electron');

const COMMANDS = new Set([
  'app.state', 'settings.change', 'project.choose', 'project.inspect', 'project.doctor', 'project.startClaude',
  'config.load', 'config.save', 'guides.read', 'guides.open', 'about.read', 'about.open', 'contributors.read', 'log.read', 'log.clear', 'limits.read', 'limits.open', 'cycle.read', 'cycle.openPlatform', 'cycle.ask',
]);

// The updater answers for itself (src/main/updates.mjs): its names are listed apart.
const UPDATE_COMMANDS = ['updates.read', 'updates.check', 'updates.settings', 'updates.restart', 'updates.show', 'updates.page'];

contextBridge.exposeInMainWorld('foundry', {
  ask: (name, input) => (COMMANDS.has(name) || UPDATE_COMMANDS.includes(name) ? ipcRenderer.invoke(name, input) : Promise.resolve({ ok: false, error: 'unexpected' })),
});
