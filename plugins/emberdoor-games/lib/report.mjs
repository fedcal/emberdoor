// The answer of both checks of this plugin (exit codes: check-report.mjs).
import { printer } from './check-report.mjs';
import { flat } from './printable.mjs';

export { createReport, defect, exitCode, note, unmeasured } from './check-report.mjs';

/** Names and values come from the project: `flat` lets none add a line, or redraw one, in what a person reads. */
export const print = printer({ show: flat, clean: 'what was checked is clean.', limitKey: 'notLookedAt', limitLabel: 'Not looked at' });
