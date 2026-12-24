/** Every part of the app, in the order of the navigation. A new part is a folder here and one line in this list. */
import { inPlace } from '../core/part.mjs';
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
import remote from './remote/part.mjs';
import settings from './settings/part.mjs';
import updates from './updates/part.mjs';

export const PARTS = Object.freeze([app, display, delivery, remote, project, approvals, cycle, connect, config, plugins, settings, contributors, about, updates]);

export const VIEWS = Object.freeze(inPlace(PARTS, 'main'));
/** Pages about the app itself, in a group of their own in the navigation. */
export const MORE_VIEWS = Object.freeze(inPlace(PARTS, 'more'));
