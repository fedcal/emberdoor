/**
 * The notice after a model switch (ROADMAP M69, 4.12 question 8): one sentence when the switch gives
 * up a prompt cache, else null. Whether a switch does that is a recorded fact, kept as data in
 * data/models.json (`claudeCode.modelSwitchStartsFreshCache`) with the fact id and the page it is
 * from; any answer but `true` means no notice. The model names of the payload are not repeated.
 */
import fs from 'node:fs';

function recordedAnswer() {
  try {
    return JSON.parse(fs.readFileSync(new URL('../data/models.json', import.meta.url), 'utf8')).claudeCode.modelSwitchStartsFreshCache;
  } catch { return null; }
}

/** `input` is a PostModelSwitch payload. A payload that does not say how warm the cache was counts as warm. */
export function modelSwitchNotice(input, answer = recordedAnswer()) {
  if (answer?.value !== true) return null;
  const { from_model: from, to_model: to, prompt_cache_warm: warm } = input ?? {};
  if (typeof from !== 'string' || typeof to !== 'string' || !from || !to || from === to || warm === false) return null;
  return 'The model changed. Each model has its own prompt cache, so the next request sends the whole conversation again without it.';
}
