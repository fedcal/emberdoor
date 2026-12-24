/**
 * The kernel functions `foundry` passes to this plugin (foundry-core/lib/plugin-commands.mjs), for the
 * tests that call the plugin in the same process. Tests run in a checkout only, so the relative path
 * is right here; the shipped code never imports the kernel by path.
 */
import { validate, loadSchema } from '../../../foundry-core/lib/foundry.mjs';
import { findSecret } from '../../../foundry-core/lib/write-rules.mjs';
import { REFUSED, checkWritable, readInside, readPlain } from '../../../foundry-core/lib/safe-write.mjs';
import { planSpawn } from '../../../foundry-core/scripts/win-spawn.mjs';

export const kernel = { validate, loadSchema, findSecret, planSpawn, checkWritable, readInside, readPlain, REFUSED };
