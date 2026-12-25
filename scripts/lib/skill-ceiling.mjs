/**
 * A byte ceiling for the discipline skills, so that no rule sits past the point where a compacted
 * session cuts a skill (ROADMAP M93). The validator prints the ceiling and refuses a larger file.
 */
import fs from 'node:fs';
import path from 'node:path';

export const SKILL_BYTE_CEILING = 4000;
export const DISCIPLINE_PLUGIN = 'emberdoor-workflow';

/** `root` is the repository. Line endings are counted as one byte on every system. */
export function checkSkillCeiling(root, ceiling = SKILL_BYTE_CEILING) {
  const dir = path.join(root, 'plugins', DISCIPLINE_PLUGIN, 'skills');
  if (!fs.existsSync(dir)) return { ceiling, checked: 0, errors: [] };
  const errors = [];
  const names = fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  for (const name of names) {
    const rel = `plugins/${DISCIPLINE_PLUGIN}/skills/${name}/SKILL.md`;
    let text;
    try { text = fs.readFileSync(path.join(dir, name, 'SKILL.md'), 'utf8'); } catch (e) { errors.push(`${rel}: could not measure: ${e.code ?? e.message}`); continue; }
    const bytes = Buffer.byteLength(text.replaceAll('\r\n', '\n'));
    if (bytes > ceiling) errors.push(`${rel}: ${bytes} bytes, over the ceiling of ${ceiling}`);
  }
  return { ceiling, checked: names.length, errors };
}
