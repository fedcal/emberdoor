/**
 * The project as the commands of this plugin see it: chosen packs, facts, decisions and today. Node standard library only.
 * `kit` is the kernel's lib/industry-kit.mjs; nothing here imports the kernel by path.
 */
/** `the product owner`, whether the pack writes the article or not. */
export const the = (role) => (/^(?:the|a|an|whoever|every) /i.test(role) ? role : `the ${role}`);
export const EXIT = { clean: 0, found: 1, notMeasured: 2 };
/** Shown first in everything these commands write or print. The notices of the reserved acts follow it. */
export const STATEMENT = 'This lists records and whether they are there. It is not a statement of safety, clinical validity, conformity or clearance, and Emberdoor is not a qualified or validated tool. The people named here decide.';
const ACTS = { healthcare: ['medical-clinical', 'safety-certification'], robotics: ['safety-certification'], automotive: ['safety-certification'], aerospace: ['safety-certification'], 'energy-utilities': ['safety-certification'], 'transport-logistics': ['safety-certification'] };

export const statementFor = (kit, ids) => [STATEMENT, ...kit.noticesFor([...new Set(ids.flatMap((id) => ACTS[id] ?? []))])];

export function openProject(kit, root, ids = null) {
  const cfg = kit.config(root);
  const chosen = ids?.length ? ids : kit.chosenPacks(cfg);
  const { packs, missing } = kit.packsById(chosen);
  const { profile, facts, disagree } = kit.settledFacts(root, packs);
  const project = { root, kit, cfg, packs, missing, profile, facts, disagree, today: kit.localToday(), scale: cfg.industry?.scale ?? cfg.scale ?? 'solo' };
  return { ...project, decisions: kit.decisionsOf(root, packs, facts), lines: statementFor(kit, packs.map((p) => p.id)) };
}

/** Why nothing can be measured in this project, or null. */
export function blocked(project) {
  if (project.profile.problem) return `the profile ${project.profile.problem}: ${project.profile.file}`;
  if (project.missing.length) return `no installed plugin holds the pack ${project.missing.map((m) => `"${m}"`).join(', ')}`;
  if (!project.packs.length) return `no industry pack is chosen. Add "industry": { "packs": ["<id>"] } to ${project.kit.stateName(project.root)}/config.json. Packs: ${project.kit.industryPacks().map((p) => p.id).sort().join(', ')}`;
  return null;
}

/** The questions behind the unknown facts of the chosen packs, one for each fact. */
export function openQuestions(project) {
  const seen = new Set();
  return project.packs.flatMap(({ id, doc }) => doc.questions.map((x) => ({ pack: id, ...x })))
    .filter((x) => typeof project.facts[x.fact] !== 'boolean' && !seen.has(x.fact) && seen.add(x.fact));
}
export const decisionOf = (project, pack, id) => project.decisions.find((d) => d.pack === pack && d.id === id);
export const readText = (project, kernel, file) => kernel.readInside(project.root, `${project.root}/${file}`);
