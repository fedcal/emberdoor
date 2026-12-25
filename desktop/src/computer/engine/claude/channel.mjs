/**
 * The way from the question tool of one run to the app: a socket in a folder that only this person can open, or a named pipe
 * on Windows. It is no port: nothing on a network can reach it. Questions come in, and only the answer to each goes out,
 * so whoever else connects can ask and never answer.
 *
 * The mark is for one run and for one connection. A second one with it, or one with another mark, is closed and noted.
 */
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createLines } from './lines.mjs';

/** A question has what the tool was given, and that can be a whole file. */
const LONGEST = 16 * 1024 * 1024;
/** Who connects says its mark at once. */
const HELLO_MS = 5_000;

const isSame = (one, other) => { const [a, b] = [Buffer.from(one), Buffer.from(typeof other === 'string' ? other : '')]; return a.length === b.length && timingSafeEqual(a, b); };

/** One connection. `isMine(mark)` says 'known', once, or why it is refused. */
function serve(socket, { onAsk, note, isMine }) {
  /** The questions that wait, by the id that the tool gave them. */
  const open = new Map();
  let isKnown = false;
  const hello = setTimeout(() => { if (!isKnown) socket.destroy(); }, HELLO_MS);
  function greet(message) {
    const answer = isMine(message?.mark);
    if (answer === 'known') isKnown = true; else { note(answer); socket.destroy(); }
  }
  function hear(message) {
    if (socket.destroyed) return;
    if (!isKnown) { greet(message); return; }
    const { id, asked, isOver } = message ?? {};
    if (id === undefined || (isOver !== true && open.has(id))) { socket.destroy(); return; }
    if (isOver === true) { open.get(id)?.(); open.delete(id); return; }
    const reply = (decision) => {
      if (!open.delete(id) || socket.destroyed) return false;
      socket.write(`${JSON.stringify({ id, decision })}\n`);
      return true;
    };
    open.set(id, null);
    const over = onAsk(asked, reply);
    if (open.has(id)) open.set(id, over);
  }
  socket.on('data', createLines(hear, LONGEST).add);
  socket.on('error', () => {});
  socket.on('close', () => { clearTimeout(hello); for (const over of open.values()) over?.(); open.clear(); });
}

/**
 * Opens it, and gives back `{ at, mark, folder, close }`. `folder` is for what else only this run needs, and goes with it.
 *   onAsk(asked, reply)   one question. `reply(decision)` answers it, once, and says whether that could be sent. Gives back
 *                         what is called when nobody waits for the answer any more
 *   note(name)            'mark-wrong' or 'mark-used'
 */
export async function openChannel({ onAsk, note }) {
  const folder = await mkdtemp(path.join(os.tmpdir(), 'ed-'));
  const mark = randomBytes(32).toString('hex');
  const at = process.platform === 'win32' ? `\\\\.\\pipe\\emberdoor-${randomBytes(16).toString('hex')}` : path.join(folder, 's');
  const sockets = new Set();
  let isUsed = false;

  function isMine(given) {
    if (!isSame(mark, given)) return 'mark-wrong';
    if (isUsed) return 'mark-used';
    isUsed = true;
    return 'known';
  }
  const server = net.createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    serve(socket, { onAsk, note, isMine });
  });
  const close = async () => {
    const closed = new Promise((resolve) => { server.close(resolve); });
    for (const socket of sockets) socket.destroy();
    await closed;
    await rm(folder, { recursive: true, force: true, maxRetries: 3 });
  };
  try {
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen({ path: at, readableAll: false, writableAll: false }, resolve); });
  } catch (error) { await rm(folder, { recursive: true, force: true }); throw error; }
  return Object.freeze({ at, mark, folder, close });
}
