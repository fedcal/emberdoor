// Fixture check for the pack loader tests: exits 0 when the directory named by argv[2] exists
// under the working directory, 2 when it does not (could not measure). Standard library only.
import fs from 'node:fs';

const dir = process.argv[2] ?? '';
if (!dir || !fs.existsSync(dir)) {
  process.stderr.write(`fx-check: ${dir || '(none)'} does not exist\n`);
  process.exit(2);
}
process.stdout.write(`fx-check: ${dir} present\n`);
