#!/usr/bin/env node
/**
 * UserPromptSubmit — targeted retrieval. Pulls only the facts that match what the
 * user just asked, and flags a runbook when the prompt matches its trigger.
 * Budget: 30s timeout, so this stays keyword-based and offline.
 */
import { readHookInput, projectRoot, config, addContext, noOpinion, emberdoorInitialised } from '../lib/emberdoor.mjs';
import { extractCorrections, recordCorrections } from '../lib/corrections.mjs';
import { MIN_PROMPT_CHARS, recallText } from '../lib/prompt-recall.mjs';

const input = await readHookInput();
// UserPromptSubmit delivers the text as `prompt`; `user_prompt` was never populated,
// which silently disabled prompt-level recall entirely.
const prompt = String(input.prompt ?? input.user_prompt ?? '');
if (prompt.length < MIN_PROMPT_CHARS) noOpinion();

const root = projectRoot(input.cwd);
// Correction candidates: store only the matched sentence in gitignored scratch, never a fact.
// Only `memory-curator` may promote one (M09). Failure here must never block the prompt.
if (emberdoorInitialised(root)) {
  try { recordCorrections(root, extractCorrections(prompt)); } catch { /* best effort */ }
}
const cfg = config(root);
const text = recallText(root, prompt, cfg);
if (!text) noOpinion();
addContext('UserPromptSubmit', text);
