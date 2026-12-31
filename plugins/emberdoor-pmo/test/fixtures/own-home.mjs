/**
 * An empty home directory for one test file (issue #250, ROADMAP M95).
 *
 * The hooks, the CLI and the kernel library read this person's own configuration file
 * (`XDG_CONFIG_HOME`, `APPDATA` or the home directory) and keep session records under the home
 * directory. A test that inherited them measured the machine it ran on. Importing this file FIRST
 * points this process, and every process it starts with `...process.env`, at a new directory that
 * is removed at exit. A test that needs a layer of its own still sets these variables for its child.
 *
 * The managed file is not covered: its path is fixed on purpose (docs/adr/0008), so
 * test/own-home.test.mjs names it when the machine has one.
 *
 * Copied byte for byte into each plugin whose tests need it; own-home.test.mjs compares them.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const OWN_HOME = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-own-home-')));
process.env.HOME = OWN_HOME;
process.env.USERPROFILE = OWN_HOME;
delete process.env.XDG_CONFIG_HOME;
delete process.env.APPDATA;
process.on('exit', () => { try { fs.rmSync(OWN_HOME, { recursive: true, force: true }); } catch { /* a child still holds a file: the system clears its temporary directory */ } });
