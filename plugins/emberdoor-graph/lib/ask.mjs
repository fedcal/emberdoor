/**
 * One question to a person. It needs a terminal on both ends: with none (an agent's shell, a pipe, CI) the
 * answer is no. The answer is the whole word `yes`. This is not a sandbox: a program that opens a terminal of its
 * own can type the word.
 */
import readline from 'node:readline/promises';

/** Is a person at both ends of this process? */
export const atTerminal = ({ input = process.stdin, output = process.stdout } = {}) => Boolean(input.isTTY && output.isTTY);

export async function askPerson(question, { input = process.stdin, output = process.stdout } = {}) {
  if (!atTerminal({ input, output })) return { yes: false, why: 'nobody could be asked: run it yourself in a terminal' };
  const rl = readline.createInterface({ input, output });
  try {
    const answer = await Promise.race([rl.question(`${question} Type yes to go on: `), new Promise((done) => { rl.once('close', () => done('')); })]);
    return answer.trim().toLowerCase() === 'yes' ? { yes: true } : { yes: false, why: 'you did not type yes' };
  } finally { rl.close(); }
}
