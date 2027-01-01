#!/usr/bin/env node
/**
 * PostModelSwitch — record one `model_switch` event. Record-only: the event is non-blocking, and
 * this never blocks. It shows one notice when the recorded fact says that a switch gives up the
 * prompt cache (lib/model-switch-notice.mjs).
 */
import { readHookInput, projectRoot, emberdoorInitialised, recordMetric, emit, noOpinion } from '../lib/emberdoor.mjs';
import { toModelSwitchEvent } from '../lib/usage.mjs';
import { modelSwitchNotice } from '../lib/model-switch-notice.mjs';

const input = await readHookInput();
const root = projectRoot(input.cwd);
if (!emberdoorInitialised(root)) noOpinion();
const event = toModelSwitchEvent(input);
if (event.from || event.to) recordMetric(root, event);
const notice = modelSwitchNotice(input);
if (notice) emit({ systemMessage: notice });
noOpinion();
