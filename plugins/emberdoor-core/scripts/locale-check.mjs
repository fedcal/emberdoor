#!/usr/bin/env node
/**
 * The script behind `emberdoor locales check`, for the kernel check runner:
 *   node scripts/locale-check.mjs <folder> --source <language> [--target <a,b>] [--form NFC]
 * Exit 0 the languages match, 1 they differ, 2 could not measure. It writes nothing.
 */
import { localeReport } from '../lib/locales/cli.mjs';

const { code, text } = localeReport(process.argv.slice(2));
console.log(text);
process.exitCode = code;
