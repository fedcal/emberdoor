/** The parts that the switch `tasks` holds (src/core/switches.mjs): one import and one name for each folder. */
import analysis from './analysis/part.mjs';
import analysisApproval from './analysisApproval/part.mjs';
import analysisWrite from './analysisWrite/part.mjs';
import documents from './documents/part.mjs';
import jira from './jira/part.mjs';
import production from './production/part.mjs';
import result from './result/part.mjs';
import task from './task/part.mjs';
import taskApprovers from './taskApprovers/part.mjs';
import taskBack from './taskBack/part.mjs';
import taskCopy from './taskCopy/part.mjs';
import taskCreate from './taskCreate/part.mjs';
import taskFacts from './taskFacts/part.mjs';
import taskHistory from './taskHistory/part.mjs';
import taskImport from './taskImport/part.mjs';
import taskMerge from './taskMerge/part.mjs';
import taskPublish from './taskPublish/part.mjs';
import taskRules from './taskRules/part.mjs';
import tasks from './tasks/part.mjs';
import taskStates from './taskStates/part.mjs';
import taskSync from './taskSync/part.mjs';
import taskTake from './taskTake/part.mjs';
import trial from './trial/part.mjs';

/** In the order of the navigation, for those that are a page. */
export default Object.freeze([
  tasks, task, taskImport, taskStates, taskFacts, documents, analysis, analysisWrite, analysisApproval, taskTake, taskCreate, taskSync, taskRules, taskApprovers, jira,
  result, taskMerge, taskPublish, trial, production, taskHistory, taskBack, taskCopy,
]);
