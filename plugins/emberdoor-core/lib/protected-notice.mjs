/**
 * What a session is told at its start about real personal data (ROADMAP M132, REQ-CONS-IND-011). Node standard library only.
 *
 *   protectedNotice(root)   the text, or null: the question on the fact while nobody answered it, a warning when the fact
 *                           is true and no folder is protected, and a word on a configuration that cannot be read whole
 *
 * Only for a project that chose a pack which asks about it. It never throws: a session starts without it.
 */
import { config, configState } from './emberdoor.mjs';
import { chosenPacks, factValue, readFacts, the } from './industry.mjs';
import { packsById } from './industry-packs.mjs';
import { protectedSets } from './protected-data.mjs';
import { stateName } from './state-folders.mjs';

const FACT = 'data.real-patient';

export function protectedNotice(root) {
  try {
    const paths = protectedSets({ chain: [root] }).flatMap((s) => s.paths.map((p) => p.declared));
    const file = `${stateName(root)}/config.json`;
    if (configState(root) === 'unreadable') {
      return `Emberdoor: ${file} is not valid JSON, so its settings are ignored. ${paths.length ? `The folders of real personal data were taken from its text (${paths.length}), and the list may be longer than that.` : 'If it named folders of real personal data, they are not protected now.'}\nWhat to do: a person repairs the file before anything is read.`;
    }
    const chosen = chosenPacks(config(root));
    if (!chosen.length) return null;
    const question = packsById(chosen).packs.flatMap((p) => p.doc.questions).find((q) => q.fact === FACT);
    const value = question && factValue(readFacts(root), FACT);
    if (value === true && !paths.length) return `Emberdoor: this project says that it holds records of real people (${FACT}), and industry.protectedDataPaths in ${file} is empty, so no path is protected from being read into the conversation.\nWhat to do: a person names the folders there.`;
    if (value === 'unknown') return `Emberdoor: nobody has answered a question of the industry pack this project chose. ${question.question} For ${the(question.whoAnswers)}.${paths.length ? '' : ' No path is protected from being read into the conversation.'}\nWhat to do: a person writes the answer (\`emberdoor industry profile --apply\` makes the form)${paths.length ? '' : ' and names the folders in industry.protectedDataPaths'}.`;
    return null;
  } catch { return null; }
}
