#!/usr/bin/env node
/**
 * The script behind `emberdoor impact check`, also run by the kernel check runner.
 *
 *   node scripts/check-change-impact.mjs <manifest> [--base <branch or commit>] [--on YYYY-MM-DD]
 *
 * Run it from the project. Exit 0: every file the change-impact.v1 manifest lists changed on this branch
 * or carries a waiver. Exit 1: one did not. Exit 2: could not measure (lib/change-impact.mjs). It writes nothing.
 */
import { impactCheckCommand } from '../lib/change-impact.mjs';

process.exitCode = impactCheckCommand(process.argv.slice(2));
