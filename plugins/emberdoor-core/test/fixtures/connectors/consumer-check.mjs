// A consumer check as section 4.13 asks for one: no connector, a dated export, or nothing.
import { runTierZeroCheck } from '../../../lib/consumer-check.mjs';

process.exitCode = runTierZeroCheck(process.argv.slice(2), (data) => (data.errors > 0 ? [`${data.errors} errors`] : []));
