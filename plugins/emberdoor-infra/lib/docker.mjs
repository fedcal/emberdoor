// Which container ports are open to the outside, from `docker ps` and from compose files. A port that
// is not bound to the host itself is open to every network the host is on (docs.docker.com, port
// publishing and the compose workload specification, read on 2026-12-24).
import { NotMeasured } from './export.mjs';

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const bare = (host) => host.replace(/^\[|\]$/g, '');
/** The address a port is bound to, or null when that is every address. */
const oneAddress = (host) => (host === null || ['', '0.0.0.0', '::'].includes(bare(host)) ? null : bare(host));
const isLocal = (host) => bare(host) === '::1' || /^127(\.\d{1,3}){3}$/.test(host);

/** Lines of `docker ps --format '{{.Names}}|{{.Ports}}'`. */
export function runningPorts(lines) {
  const found = new Map();
  for (const line of lines) {
    const cut = line.indexOf('|');
    if (cut < 1) throw new NotMeasured('docker-ports.txt has a line that is not "name|ports"');
    const name = line.slice(0, cut);
    for (const part of line.slice(cut + 1).split(',').map((p) => p.trim()).filter(Boolean)) {
      if (!part.includes('->')) {
        if (!/^\d+(-\d+)?\/\w+$/.test(part)) throw new NotMeasured(`docker-ports.txt: the ports of ${name} cannot be read`);
        continue; // the image declares this port and nothing publishes it
      }
      const m = /^(.*):(\d+(?:-\d+)?)->/.exec(part);
      if (!m) throw new NotMeasured(`docker-ports.txt: the ports of ${name} cannot be read`);
      if (!isLocal(m[1])) found.set(`${name} ${m[2]}`, { where: `container ${name}`, name, port: m[2], address: oneAddress(m[1]) });
    }
  }
  return [...found.values()];
}

/** One entry of "ports": { host, port } where host null means every address. */
function published(entry, at) {
  if (isObject(entry)) {
    if (typeof entry.host_ip === 'string' && entry.host_ip.includes('$')) throw new NotMeasured(`${at} takes its address from a variable`);
    return { host: entry.host_ip ? String(entry.host_ip) : null, port: String(entry.published ?? 'a random port') };
  }
  if (typeof entry !== 'string' && typeof entry !== 'number') throw new NotMeasured(`${at} has a port entry that cannot be read`);
  const text = String(entry).replace(/\/(tcp|udp)$/, '');
  const known = /^(\[[^\]]+\]|\d{1,3}(?:\.\d{1,3}){3}):(.*)$/.exec(text);
  if (known) return { host: known[1], port: known[2].split(':')[0] || 'a random port' };
  if (text.includes('$')) throw new NotMeasured(`${at} takes its address or its port from a variable`);
  const parts = text.split(':');
  if (parts.length > 2 || !parts.every((p) => /^\d+(-\d+)?$/.test(p))) throw new NotMeasured(`${at} has a port entry that cannot be read`);
  return { host: null, port: parts.length === 2 ? parts[0] : 'a random port' };
}

export function composePorts({ name, value }) {
  if (!isObject(value) || !isObject(value.services)) throw new NotMeasured(`${name} has no services`);
  if (value.include !== undefined) throw new NotMeasured(`${name} includes other files, which were not read`);
  return Object.entries(value.services).flatMap(([service, spec]) => {
    const at = `${name}, service ${service}`;
    if (!isObject(spec)) throw new NotMeasured(`${at} cannot be read`);
    if (spec.extends !== undefined) throw new NotMeasured(`${at} extends another one, which was not read`);
    if (spec.ports === undefined || spec.ports === null) return [];
    if (!Array.isArray(spec.ports)) throw new NotMeasured(`${at} has ports that are not a list`);
    return spec.ports.map((p) => published(p, at)).filter((p) => p.host === null || !isLocal(p.host)).map((p) => ({ where: at, name: service, port: p.port, address: oneAddress(p.host) }));
  });
}
