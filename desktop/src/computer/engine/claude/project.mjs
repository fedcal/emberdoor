/**
 * What a project gives to Claude Code by itself. Without a screen the program asks nobody whether the folder is trusted: it
 * uses the project's hooks, its environment block and the servers of `.mcp.json`
 * (https://code.claude.com/docs/en/permissions#what-runs-before-you-trust-a-folder). So the person is asked before the first
 * run in a project, and again whenever one of these files is another.
 *
 * The shared settings are read in the folder of the work. The settings of this person are read there too, and in a worktree
 * at the root of the main checkout (https://code.claude.com/docs/en/settings), so both places are looked at.
 */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { isObject } from '../../../core/engine/events.mjs';
import { parseJson } from '../../../core/parse-json.mjs';
import { ORDER_VARIABLE } from './options.mjs';

const SHARED = '.claude/settings.json';
const OWN = '.claude/settings.local.json';
const SERVERS = '.mcp.json';
/** On Windows the case of a variable says nothing. */
const isOrder = (name) => name.toUpperCase() === ORDER_VARIABLE;

/** `{ file, text }`; null for one that is not there. One that is there and cannot be read fails: nobody could say what it holds. */
async function readOne(root, name) {
  try { return { file: name, text: await readFile(path.join(root, name), 'utf8') }; } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null;
    throw error;
  }
}

function contentOf({ text }) {
  try { return parseJson(text); } catch { return null; }
}

const namesIn = (value) => (isObject(value) ? Object.keys(value) : []);
/** The commands of the hooks, by the event they wait for. One that cannot be read as it should be is counted all the same. */
const hooksIn = (hooks) => namesIn(hooks).filter((event) => !Array.isArray(hooks[event]) || hooks[event].length > 0);

/**
 * `folder` is where the work happens, `main` the main checkout, which can be the same.
 *   setsOrder   the files that name the variable of the order, or that nobody can read as JSON: with one of them nothing starts
 *   files       those that are there, with `hooks` (the events), `variables` (their names) and `servers` (their names)
 *   mark        another text whenever one of the files is another; null when the project brings nothing
 */
export async function readProject({ folder, main }) {
  const files = (await Promise.all([readOne(folder, SHARED), readOne(folder, OWN), main === folder ? null : readOne(main, OWN), readOne(folder, SERVERS)]))
    .filter(Boolean).map((one) => ({ ...one, content: contentOf(one) }));
  const settings = files.filter(({ file }) => file !== SERVERS);
  const setsOrder = settings.filter(({ content }) => !isObject(content) || namesIn(content.env).some(isOrder)).map(({ file }) => file);
  const mark = files.length === 0 ? null : createHash('sha256').update(JSON.stringify(files.map(({ file, text }) => [file, text]))).digest('hex');
  const told = files.map(({ file, content }) => (file === SERVERS
    ? { file, hooks: [], variables: [], servers: namesIn(content?.mcpServers) }
    : { file, hooks: hooksIn(content?.hooks), variables: namesIn(content?.env), servers: [] }));
  return Object.freeze({ setsOrder: Object.freeze([...new Set(setsOrder)]), files: Object.freeze(told.map(Object.freeze)), mark });
}
