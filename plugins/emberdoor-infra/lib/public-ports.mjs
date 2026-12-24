// The container ports a person accepted as public, from the project's register public-ports. The shared
// register engine judges the rows. Only a row it finds nothing wrong with accepts a port, so an ended
// or incomplete row accepts nothing.
import fs from 'node:fs';
import { NotMeasured } from './export.mjs';

const DESCRIPTION = JSON.parse(fs.readFileSync(new URL('../registers/public-ports.json', import.meta.url), 'utf8'));

/** Rows as [{ row, problems }], or [] when the project keeps no such register. */
export function readPublicPorts({ root, on, engine }) {
  const place = engine.rowsFile(root, DESCRIPTION.id);
  if (place.missing) return [];
  const read = place.error ? place : engine.readRows(place.file, DESCRIPTION);
  if (read.error) throw new NotMeasured(`the recorded exceptions (register ${DESCRIPTION.id}) cannot be used: ${read.error}`);
  const { agents, agentProblems = [] } = engine.loadDescriptions({ root, enabled: null });
  const { findings, unmeasured } = engine.checkRows(DESCRIPTION, read.rows, { root, on, agents, lines: read.lines, emptyBecause: read.emptyBecause });
  // A name can only be told from an agent's when the names of the agents were all read.
  const unread = [...agentProblems.map((p) => `the names of the agents: ${p.message}`), ...unmeasured];
  if (unread.length) throw new NotMeasured(`the recorded exceptions (register ${DESCRIPTION.id}) cannot be judged: ${unread.join('; ')}`);
  return read.rows.map((row, i) => ({
    row,
    problems: findings.filter((f) => f.row === i + 1).map((f) => `${f.field} ${f.message}`),
  }));
}

/** What the rows say about one open port of this host: { accepted } or { refused: [{ row, problems }] }. */
export function exceptionFor(entries, hostName, { name, port }) {
  const about = hostName === null ? [] : entries.filter(({ row }) => row.host === hostName && row.port === port && [].concat(row.containers ?? []).includes(name));
  const accepted = about.find((e) => !e.problems.length)?.row ?? null;
  return { accepted, refused: accepted ? [] : about };
}
