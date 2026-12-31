/**
 * The single-file corpus of the configuration oracle (ROADMAP M95, ADR-0006 K11): what a project's
 * one `.emberdoor/config.json` can hold today. `fixtures/config-oracle.json` is what the reader of
 * commit 4cf4dcd (before any layer was read) made of each case; test/config-oracle.test.mjs holds
 * the layered reader to it. A case is `[name, content]`; null means the file does not exist.
 *
 * The frozen file is never regenerated: a case that must change is a behaviour change for every
 * existing project, and is argued in the commit that edits it.
 */
export const CORPUS = [
  ['absent', null],
  ['empty object', '{}'],
  ['enforcement gate', '{"enforcement":"gate"}'],
  ['enforcement warn', '{"enforcement":"warn"}'],
  ['enforcement off', '{"enforcement":"off"}'],
  ['invalid json', '{nope'],
  ['an array', '[]'],
  ['a string', '"gate"'],
  ['wrong types', '{"enforcement":null,"protectedPaths":"**/*.lock","secretScan":"no","indexTokenBudget":-1,"verifyOnStop":0}'],
  ['unknown and comment keys', '{"protectedPath":["x"],"_comment":"c","growth":{"claimGuard":false},"business":{"actionLedger":true}}'],
  ['a list', '{"protectedPaths":["a/**","b.lock"]}'],
  ['an empty list', '{"protectedPaths":[]}'],
  ['booleans off', '{"secretScan":false,"readBeforeWrite":false,"verifyOnStop":false}'],
  ['memoryRetrieval', '{"memoryRetrieval":{"maxFacts":12,"minScore":0,"promptMinScore":2,"extra":1}}'],
  ['memoryRetrieval of the wrong type', '{"memoryRetrieval":7}'],
  ['memoryRetrieval with a bad sub-key', '{"memoryRetrieval":{"maxFacts":-3,"minScore":"x"}}'],
  ['tokenBudgets', '{"tokenBudgets":{"session":{"tokens":1000,"mode":"warn"}}}'],
  ['tokenBudgets with mode stop', '{"tokenBudgets":{"session":{"tokens":1000,"mode":"stop"}}}'],
  ['tokenBudgets of the wrong type', '{"tokenBudgets":[1]}'],
  ['scale', '{"scale":"enterprise"}'],
  ['scale of the wrong shape', '{"scale":"Big One"}'],
  ['lateral', '{"lateral":{"enabled":true},"lateralStrike":"warn"}'],
  ['lateral with an unknown sub-key', '{"lateral":{"enabled":true,"x":1},"lateralStrike":"loud"}'],
  ['connectors', '{"connectors":{"gate":false,"toolClasses":{"read":["^mcp__x__get"],"outward":["^mcp__x__send"]}}}'],
  ['connectors of the wrong type', '{"connectors":{"gate":"yes"}}'],
  ['runtime block', '{"runtime":{"unsupported":"block"}}'],
  ['runtime with an unknown sub-key', '{"runtime":{"unsupported":"block","x":1}}'],
  ['budgets', '{"indexTokenBudget":9000,"handoffSummaryTokenBudget":120}'],
  ['everything a profile writes', '{"enforcement":"warn","protectedPaths":["x/**"],"readBeforeWrite":true,"secretScan":true,"verifyOnStop":false,"indexTokenBudget":3000,"handoffSummaryTokenBudget":200,"memoryRetrieval":{"maxFacts":8,"minScore":1},"lateral":{"enabled":false},"lateralStrike":"off"}'],
];

/** Two governing directories, outer then inner: what gatePolicy joins (fact-0026). */
export const NESTED = [
  ['outer gate, inner off', '{"enforcement":"gate"}', '{"enforcement":"off","secretScan":false,"protectedPaths":["inner/**"]}'],
  ['outer off, inner absent', '{"enforcement":"off","readBeforeWrite":false}', null],
  ['both off, lists and connectors', '{"enforcement":"off","protectedPaths":["a"],"connectors":{"gate":false,"toolClasses":{"read":["^r"],"outward":["^o1"]}}}', '{"enforcement":"off","protectedPaths":["b"],"connectors":{"gate":false,"toolClasses":{"read":["^r","^r2"],"outward":["^o2"]}}}'],
  ['two scales', '{"scale":"solo"}', '{"scale":"enterprise","runtime":{"unsupported":"block"}}'],
];
