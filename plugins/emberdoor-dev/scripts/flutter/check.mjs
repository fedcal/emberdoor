/**
 * The check of the Dart and Flutter pack that a tool cannot answer. Node standard library only.
 *
 *   check.mjs analysed   is there a Dart file that analysis_options.yaml does not exclude?
 */

import { run } from '../shared/answer.mjs';
import { analysed } from './exclusions.mjs';

run({ analysed });
