/**
 * The kernel functions `emberdoor` passes to this plugin (emberdoor-core/lib/plugin-commands.mjs), for the
 * tests that call the plugin in the same process. Tests run in a checkout only, so the relative path
 * is right here; the shipped code never imports the kernel by path.
 */
import { validate, loadSchema } from '../../../emberdoor-core/lib/emberdoor.mjs';
import { findSecret } from '../../../emberdoor-core/lib/write-rules.mjs';
import { askRemote } from '../../../emberdoor-core/lib/reach-remote.mjs';
import { receiptProblems } from '../../../emberdoor-core/lib/receipt.mjs';
import { FILTERS, MERGE_PROGRAMS, askGit, namedByProject } from '../../../emberdoor-core/lib/safe-git.mjs';
import { REFUSED, checkWritable, readInside, readPlain } from '../../../emberdoor-core/lib/safe-write.mjs';
import { planSpawn } from '../../../emberdoor-core/scripts/win-spawn.mjs';

export const kernel = { validate, loadSchema, findSecret, planSpawn, checkWritable, readInside, readPlain, REFUSED, askGit, askRemote, namedByProject, FILTERS, MERGE_PROGRAMS, receiptProblems };
