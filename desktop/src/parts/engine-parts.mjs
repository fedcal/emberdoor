/** The parts that the switch `engine` holds (src/core/switches.mjs): one import and one name for each folder. */
import analysisRemarks from './analysisRemarks/part.mjs';
import analysisRun from './analysisRun/part.mjs';
import departments from './departments/part.mjs';
import devChanges from './devChanges/part.mjs';
import devRun from './devRun/part.mjs';
import devStart from './devStart/part.mjs';
import engineCheck from './engineCheck/part.mjs';
import handoffs from './handoffs/part.mjs';
import runHeld from './runHeld/part.mjs';
import talk from './talk/part.mjs';
import taskDraft from './taskDraft/part.mjs';
import team from './team/part.mjs';
import trace from './trace/part.mjs';
import worker from './worker/part.mjs';
import workspace from './workspace/part.mjs';

/** In the order of the navigation, for those that are a page. */
export default Object.freeze([workspace, engineCheck, runHeld, analysisRun, analysisRemarks, devStart, devRun, devChanges, taskDraft, worker, handoffs, team, departments, talk, trace]);
