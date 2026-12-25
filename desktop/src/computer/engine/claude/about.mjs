/**
 * What a question of Claude Code is about, as data that the port keeps and a person reads, and the answer as the tool has to
 * give it back.
 *
 * The answer is documented (https://code.claude.com/docs/en/errors#permission-prompt-tool-returned-an-invalid-result), and so
 * are the fields of `AskUserQuestion` (https://code.claude.com/docs/en/agent-sdk/user-input). What the tool is GIVEN is not:
 * `tool_name`, `input` and `tool_use_id` are read when they are there. Without the first two nobody can say yes, and a
 * field with another name is shown, so that nothing is allowed that was not on the screen.
 */
import { isName, isObject } from '../../../core/engine/events.mjs';
import { ASK } from './options.mjs';

const CHOICE = 'AskUserQuestion';
const LONGEST_TOOL = 100;
const KNOWN = ['tool_name', 'input', 'tool_use_id'];
const REFUSED = 'The person did not allow it. Do not try again, and do not look for another way.';

const listOf = (value) => (Array.isArray(value) ? value : []);
const textOf = (value) => (typeof value === 'string' ? value : '');

/** Each line of a text under the name of its field, in order. A value that is no text is written as JSON. */
const linesOf = (name, value) => (typeof value === 'string' ? value : JSON.stringify(value) ?? '').split('\n').map((text) => ({ name, text }));

function permissionOf(tool, asked) {
  const given = isObject(asked.input) ? Object.entries(asked.input).flatMap(([name, value]) => linesOf(name, value)) : linesOf('input', asked.input);
  const others = Object.entries(asked).filter(([name]) => !KNOWN.includes(name)).flatMap(([name, value]) => linesOf(name, value));
  const lines = [...given, ...others];
  return { about: 'permission', tool, lines: lines.length > 0 ? lines : [{ name: 'input', text: 'This tool takes no input.' }], whole: tool !== '' && isObject(asked.input) };
}

function choiceOf({ questions }) {
  const asks = listOf(questions).map((one, i) => ({
    key: `ask-${i}`, text: textOf(one?.question), several: one?.multiSelect === true,
    options: listOf(one?.options).map((option, j) => ({ key: `option-${j}`, label: textOf(option?.label), more: textOf(option?.description) })),
  }));
  // Answers go back under the text of what was asked: two of the same text could not both be answered.
  return { about: 'choice', asks, whole: new Set(asks.map(({ text }) => text)).size === asks.length };
}

/** `{ tool, about, call }`: `tool` is '' when the name is none, `call` says which call it is. Null for a question about this tool itself. */
export function readAsked(asked) {
  const given = isObject(asked) ? asked : { input: asked };
  const tool = isName(given.tool_name) && given.tool_name.length <= LONGEST_TOOL ? given.tool_name : '';
  if (tool.startsWith(`mcp__${ASK.server}__`)) return null;
  const about = tool === CHOICE && isObject(given.input) ? choiceOf(given.input) : permissionOf(tool, given);
  return { tool, about, call: given.tool_use_id };
}

export const refusal = () => ({ behavior: 'deny', message: REFUSED });

/** The reply of the person as the tool gives it back. The input is never sent again for a permission: it stays as it was asked. */
export function decisionOf({ asked, about }, reply) {
  if (reply.allow === false) return refusal();
  if (!reply.choices) return { behavior: 'allow' };
  const chosen = ({ key, text, several, options }) => {
    const labels = options.filter((one) => reply.choices[key].includes(one.key)).map(({ label }) => label);
    return [text, several ? labels : labels[0]];
  };
  return { behavior: 'allow', updatedInput: { ...asked.input, answers: Object.fromEntries(about.asks.map(chosen)) } };
}
