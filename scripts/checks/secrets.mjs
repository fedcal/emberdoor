/** Is there a credential in a tracked file? Exit 0 none, 1 found (the place, never the value), 2 not measured. */
import { secretVerdict } from '../lib/kept-checks.mjs';

const { code, text } = secretVerdict(process.cwd());
console.log(text);
process.exitCode = code;
