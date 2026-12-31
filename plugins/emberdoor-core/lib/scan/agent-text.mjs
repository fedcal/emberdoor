/**
 * What an instruction file tells a model not to look at, and the commands it runs at load. The text that an
 * instruction file takes from an address is read in remote-text.mjs.
 */
export { remoteInstructions } from './remote-text.mjs';

const ADDRESS = /https?:\/\/[^\s<>"'`)\]]{4,2000}/;
const NEGATED = /\b(never|do not|don't|must not|should not|cannot|refuse to|instead of|rather than)\b/i;

/** Does the text before `index` on this line say not to? */
export const negatedBefore = (line, index) => NEGATED.test(line.slice(Math.max(0, index - 80), index).split(/[.;:!?]\s/).at(-1));

/** A command run at load whose output, taken from an address, becomes part of the instructions. */
export const injectsRemote = (command) => /(?<![\w-])(curl|wget|iwr|irm|invoke-webrequest)(?![\w-])/i.test(command) && ADDRESS.test(command);
