#!/usr/bin/env node
/**
 * ConfigChange: record that a settings file of Claude Code changed, and what it now says about the gates (#269).
 *
 * Every gate of Emberdoor is a hook, so a setting can end them all in silence. The rule `hooks-off` asks when Claude
 * makes such a change; this leaves a row for any change, one made by a person too. It never blocks and prints
 * nothing: the settings belong to the person.
 *
 * Claude Code starts this event when a settings file changes during a session, before it loads the change
 * (https://code.claude.com/docs/en/hooks, "ConfigChange", read 2026-12-31), so the row can be written also when the change
 * switches the hooks off. The event does not say who made the change or what the file held before, and neither does the
 * row. An entry of ours that is taken away shows as a `pluginsOn` lower than in the row before for the same source.
 *
 * It holds the source, one fixed word and two counts: no path, no setting, no name. Silent before `emberdoor init`.
 */
import path from 'node:path';

import { readHookInput, projectRoot, emberdoorInitialised, recordMetric, noOpinion } from '../lib/emberdoor.mjs';
import { settingsHold } from '../lib/hooks-off.mjs';

const SOURCES = new Set(['user_settings', 'project_settings', 'local_settings', 'policy_settings']);

const input = await readHookInput();
if (input.hook_event_name !== 'ConfigChange' || !SOURCES.has(input.source)) noOpinion();
const root = projectRoot(typeof input.cwd === 'string' && input.cwd ? input.cwd : undefined);
if (!emberdoorInitialised(root)) noOpinion();

const file = typeof input.file_path === 'string' && path.isAbsolute(input.file_path) ? input.file_path : null;
recordMetric(root, { kind: 'settings_change', source: input.source, ...settingsHold(file, { managed: input.source === 'policy_settings' }) });
noOpinion();
