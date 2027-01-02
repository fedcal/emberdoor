/** Claude Code does not preload a skill that only a person can start, and says nothing about it (#430). */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const PLUGINS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const front = (file) => /^---\r?\n([\s\S]*?)\r?\n---/.exec(fs.readFileSync(file, 'utf8'))?.[1] ?? '';
const listed = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir) : []);

test('no agent lists a skill that only a person can start', () => {
  const personOnly = new Set();
  for (const plugin of listed(PLUGINS)) {
    for (const skill of listed(path.join(PLUGINS, plugin, 'skills'))) {
      const file = path.join(PLUGINS, plugin, 'skills', skill, 'SKILL.md');
      if (fs.existsSync(file) && /^disable-model-invocation:\s*true/m.test(front(file))) personOnly.add(`${plugin}:${skill}`);
    }
  }
  assert.ok(personOnly.size, 'the skills a person starts were not found');
  const wrong = [];
  for (const plugin of listed(PLUGINS)) {
    for (const agent of listed(path.join(PLUGINS, plugin, 'agents')).filter((f) => f.endsWith('.md'))) {
      const head = front(path.join(PLUGINS, plugin, 'agents', agent));
      const value = /^skills:[ \t]*(.*(?:\r?\n[ \t]*-.*)*)/m.exec(head)?.[1] ?? '';
      for (const name of value.split(/[\s,[\]'"]+|(?<=^|\n)\s*-\s+/).filter((n) => n && n !== '-')) {
        if (personOnly.has(name.includes(':') ? name : `${plugin}:${name}`)) wrong.push(`${plugin}:${agent} lists ${name}`);
      }
    }
  }
  assert.deepEqual(wrong, []);
});
