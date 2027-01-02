/**
 * Is this address inside a machine or a private network? The blocks are those the registries of IANA mark as not reachable from
 * everywhere (https://www.iana.org/assignments/iana-ipv4-special-registry and iana-ipv6-special-registry), with multicast. The
 * blocks kept for documentation are left out: nothing answers there.
 *
 *   isInternal(address)      true, false, or true when it cannot be read: what is not known to be public is not asked
 *   addressesOf(host)        every address the name has now
 */
import dns from 'node:dns/promises';
import net from 'node:net';

const list = new net.BlockList();
for (const [address, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]]) list.addSubnet(address, bits, 'ipv4');
// ::/96 holds the machine itself; the others are translation and Teredo (an IPv4 address inside), unique local, link-local, the old site-local and multicast.
for (const [address, bits] of [['::', 96], ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['2002::', 16], ['fc00::', 7], ['fe80::', 10], ['fec0::', 10], ['2001::', 32], ['ff00::', 8]]) list.addSubnet(address, bits, 'ipv6');

export function isInternal(address) {
  const kind = net.isIP(address);
  return kind === 0 || address.includes('%') || list.check(address, kind === 6 ? 'ipv6' : 'ipv4');
}

export async function addressesOf(host) {
  const bare = host.replace(/^\[|\]$/g, '');
  return net.isIP(bare) ? [bare] : (await dns.lookup(bare, { all: true })).map((a) => a.address);
}
