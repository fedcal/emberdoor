/**
 * The checks of the Dart and Flutter pack that must answer before the analyzer is started. Node standard library only.
 *
 *   check.mjs analysed   is there a Dart file that analysis_options.yaml does not exclude?
 *   check.mjs plugins    does it name an analyzer plugin, which is a program?
 */

import { run } from '../shared/answer.mjs';
import { analysed, plugins } from './exclusions.mjs';

run({ analysed, plugins });
