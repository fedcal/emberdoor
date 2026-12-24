#!/usr/bin/env node
/**
 * PostModelSwitch — record one `model_switch` event. Record-only: the event is non-blocking, and
 * this never blocks or prints. Whether a switch invalidates the prompt cache is an open spike
 * question (ROADMAP §4.12 question 8), so no cache notice is shown.
 */
import { readHookInput, projectRoot, emberdoorInitialised, recordMetric, noOpinion } from '../lib/emberdoor.mjs';
import { toModelSwitchEvent } from '../lib/usage.mjs';

const input = await readHookInput();
const root = projectRoot(input.cwd);
if (!emberdoorInitialised(root)) noOpinion();
const event = toModelSwitchEvent(input);
if (event.from || event.to) recordMetric(root, event);
noOpinion();
