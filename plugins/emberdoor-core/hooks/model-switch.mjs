#!/usr/bin/env node
/**
 * PostModelSwitch — record one `model_switch` event. Record-only: the event is non-blocking, and
 * this never blocks or prints. Whether a switch invalidates the prompt cache is an open spike
 * question (ROADMAP §4.12 question 8), so no cache notice is shown.
 */
import { readHookInput, projectRoot, emberdoorInitialised, recordMetric } from '../lib/emberdoor.mjs';
import { toModelSwitchEvent } from '../lib/usage.mjs';

const input = await readHookInput();
const root = projectRoot(input.cwd);
if (!emberdoorInitialised(root)) process.exit(0);
const event = toModelSwitchEvent(input);
if (event.from || event.to) recordMetric(root, event);
process.exit(0);
