/**
 * The person at the terminal, when there is one. Node standard library only.
 *
 *   atTerminal() -> { interactive, ask(question) -> Promise<answer> }
 *
 * `interactive` needs a terminal on both sides: a pipe can feed an answer that nobody gave. The question goes to
 * the error output, so that it is seen also when the output is kept.
 */
import readline from 'node:readline/promises';

export function atTerminal({ input = process.stdin, output = process.stderr, env = process.env } = {}) {
  return {
    interactive: Boolean(input.isTTY && output.isTTY && !env.CI),
    async ask(question) {
      const lines = readline.createInterface({ input, output });
      try { return await lines.question(question); } finally { lines.close(); }
    },
  };
}
