import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

/** The files below `directory` that hold `text`, as UTF-8 or as the UTF-16 that Chromium also writes. */
export async function filesHolding(directory, text) {
  const shapes = [Buffer.from(text, 'utf8'), Buffer.from(text, 'utf16le')];
  const entries = await readdir(directory, { recursive: true, withFileTypes: true });
  const files = entries.filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name));
  const held = await Promise.all(files.map(async (file) => { const bytes = await readFile(file); return shapes.some((s) => bytes.includes(s)); }));
  return { searched: files.length, holding: files.filter((_, i) => held[i]) };
}
