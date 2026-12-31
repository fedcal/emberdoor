/** The text of `start`. What it will use was printed before it started, so it is not repeated. */
import { clean } from './text.mjs';

const WORDS = { finished: 'The run ended. What it did is on its branch: nothing here has looked at it', failed: 'The run ended badly', 'not-started': 'Not started', 'could-not-measure': 'Could not start' };
export const renderStart = (r) => `${WORDS[r.verdict]}${r.reason ? `: ${clean(r.reason, 400)}` : ''} (exit ${r.exitCode})`;
