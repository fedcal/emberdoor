// The few facts read from project.godot: the Godot version the project was saved with, its main scene.
import fs from 'node:fs';
import path from 'node:path';

export function readProject(root) {
  let text;
  try {
    text = fs.readFileSync(path.join(root, 'project.godot'), 'utf8');
  } catch {
    return null;
  }
  const features = /^config\/features\s*=\s*PackedStringArray\(([^)]*)\)/m.exec(text)?.[1] ?? '';
  const major = /"(\d+)\.\d+"/.exec(features)?.[1];
  const mainScene = /^run\/main_scene\s*=\s*"([^"]+)"/m.exec(text)?.[1];
  return { major: major ? Number(major) : null, mainScene: mainScene ?? null };
}
