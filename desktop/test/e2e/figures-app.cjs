'use strict';

/** Not the app: one empty window, never shown, for figures.test.mjs. It may reach only this computer. */
const { app, BrowserWindow } = require('electron');

app.setPath('userData', process.env.FIGURES_DATA);
app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND, EXCLUDE 127.0.0.1');
app.whenReady().then(() => new BrowserWindow({ show: false, width: 900, height: 700 }).loadURL('about:blank'));
