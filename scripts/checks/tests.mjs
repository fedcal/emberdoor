/** Did every job of the tests succeed? RESULTS holds what GitHub says of each. Exit 0 yes, 1 one failed, 2 one did not finish. */
import { testsVerdict } from '../lib/kept-checks.mjs';

const { code, text } = testsVerdict(process.env.RESULTS);
console.log(text);
process.exitCode = code;
