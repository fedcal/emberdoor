// Preloaded into every Node process of the offline run (ROADMAP M89): opening a socket to the network
// throws, and is written to the file EMBERDOOR_SOCKET_LOG names. A local pipe or Unix socket is not the
// network. A program that is not Node is not covered, and neither is a child given an environment without
// NODE_OPTIONS.
import dgram from 'node:dgram';
import dns from 'node:dns';
import fs from 'node:fs';
import net from 'node:net';

function refuse(what) {
  if (process.env.EMBERDOOR_SOCKET_LOG) fs.appendFileSync(process.env.EMBERDOOR_SOCKET_LOG, `${what} ${process.argv[1] ?? ''}\n`);
  throw new Error(`network disabled: ${what}`);
}

/** A path names a local pipe or Unix socket; a number or `{ port }` names the network. */
const local = (first) => (typeof first === 'string' ? Number.isNaN(Number(first)) : Boolean(first?.path));

const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function guarded(...args) {
  const [first] = Array.isArray(args[0]) ? args[0] : args;
  if (!local(first)) refuse(`tcp ${first?.host ?? ''}:${first?.port ?? first}`);
  return connect.apply(this, args);
};
const listen = net.Server.prototype.listen;
net.Server.prototype.listen = function guarded(...args) {
  if (!local(args[0])) refuse(`listen ${args[0]?.port ?? args[0] ?? ''}`);
  return listen.apply(this, args);
};
for (const name of ['send', 'connect', 'bind']) dgram.Socket.prototype[name] = () => refuse(`udp ${name}`);
dns.lookup = (host) => refuse(`dns ${host}`);
dns.promises.lookup = async (host) => refuse(`dns ${host}`);
