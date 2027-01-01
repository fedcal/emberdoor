/**
 * Every part of the app, in the order of the navigation. A new part is a folder here and one line in this list, or in
 * the list of its switch (src/core/switches.mjs): those come after the others.
 */
import { inPlace } from '../core/part.mjs';
import { mayChoose, partsOf, readSwitches } from '../core/switches.mjs';
import committed from '../data/switches.json' with { type: 'json' };
import ENGINE_PARTS from './engine-parts.mjs';
import TASK_PARTS from './task-parts.mjs';
import about from './about/part.mjs';
import app from './app/part.mjs';
import approvals from './approvals/part.mjs';
import config from './config/part.mjs';
import connect from './connect/part.mjs';
import contributors from './contributors/part.mjs';
import cycle from './cycle/part.mjs';
import delivery from './delivery/part.mjs';
import display from './display/part.mjs';
import plugins from './plugins/part.mjs';
import project from './project/part.mjs';
import projectDraft from './projectDraft/part.mjs';
import remote from './remote/part.mjs';
import settings from './settings/part.mjs';
import upToDate from './upToDate/part.mjs';
import updates from './updates/part.mjs';

const ALWAYS = [app, display, delivery, remote, project, approvals, cycle, connect, config, projectDraft, plugins, settings, upToDate, contributors, about, updates];

/** A developer's own choice, only in a run of the sources. The window has no `process`: its choice is built in. */
function ownChoice() {
  const node = globalThis.process;
  if (!mayChoose(node)) return null;
  const fs = node.getBuiltinModule('node:fs');
  const file = new URL('../../out/switches.json', import.meta.url);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
}

export const SWITCHED = Object.freeze({ tasks: TASK_PARTS, engine: ENGINE_PARTS });
export const ON = readSwitches(committed, ownChoice());
export const PARTS = partsOf(ALWAYS, SWITCHED, ON);
/** Those of the switches that are off too: for what has to know every folder. */
export const EVERY_PART = partsOf(ALWAYS, SWITCHED, { tasks: true, engine: true });

export const VIEWS = Object.freeze(inPlace(PARTS, 'main'));
/** Pages about the app itself, in a group of their own in the navigation. */
export const MORE_VIEWS = Object.freeze(inPlace(PARTS, 'more'));
/** Pages without an entry in the navigation, reached from another one. */
export const INNER_VIEWS = Object.freeze(inPlace(PARTS, 'page'));
