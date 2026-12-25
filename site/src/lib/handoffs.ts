import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import pairs from '../data/handoffs.json';

export interface Handoff {
  from: string;
  to: string;
  writer: string;
  reader: string;
  contract: string;
}

const CONTRACT = /`([a-z][a-z-]*\.v\d+)(?:\[\])?`/g;

/** The contracts named in the first paragraph of an agent's "Input contract" or "Output contract" section. */
function declared(plugin: string, agent: string, side: 'Input' | 'Output'): string[] {
  const file = resolve(process.cwd(), '..', 'plugins', `emberdoor-${plugin}`, 'agents', `${agent}.md`);
  const text = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const section = text.match(new RegExp(`^##[^\\n]*${side} contract[^\\n]*\\n+([\\s\\S]*?)(?=\\n\\n|\\n## )`, 'im'))?.[1] ?? '';
  return [...section.matchAll(CONTRACT)].map((m) => m[1]);
}

/**
 * The pairs of src/data/handoffs.json, each with the contract that one agent says it writes and the other
 * says it reads. The build stops when the two files no longer name a contract in common.
 */
export function handoffs(): Handoff[] {
  return pairs.map((p) => {
    const reads = declared(p.to, p.reader, 'Input');
    const contract = declared(p.from, p.writer, 'Output').find((c) => reads.includes(c));
    if (!contract) throw new Error(`handoffs.json: ${p.from}/${p.writer} writes nothing that ${p.to}/${p.reader} reads first`);
    return { ...p, contract };
  });
}
