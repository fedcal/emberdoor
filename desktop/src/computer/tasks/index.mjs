/**
 * What the services of the tasks need from this computer. Each is `(given) => adapter`, with `given` as the parts have it.
 * The services find it under the name of this list. A slice replaces its own file, and nothing here changes. What only one
 * part uses needs no place here: its computer.mjs imports it, except approval-files.mjs, which only this file may.
 */
import { createAnalysisBranch } from './analysis-branch.mjs';
import { createApprovalFiles } from './approval-files.mjs';
import { createDeliveryProgram } from './delivery-program.mjs';
import { createDeliveryRecord } from './delivery-record.mjs';
import { createDigest } from './digest.mjs';
import { createGitObjects } from './git-objects.mjs';
import { createGithubDeploy } from './github-deploy.mjs';
import { createGithubMerge } from './github-merge.mjs';
import { createGithubProduction } from './github-production.mjs';
import { createGithubRead } from './github-read.mjs';
import { createGithubWrite } from './github-write.mjs';
import { createJiraProgram } from './jira-program.mjs';
import { createJiraSeen } from './jira-seen.mjs';
import { createMainBranchFile } from './main-branch-file.mjs';
import { createProjectFileWriter } from './project-file-writer.mjs';
import { createRecordBranch } from './record-branch.mjs';

/** The record is read with the delivery file of the main branch, so it gets the reader of those files. */
const recordOf = (given) => createDeliveryRecord({ ...given, mainBranchFile: createMainBranchFile(given) });

export const createAdapters = (given, jiraSeen = createJiraSeen(given)) => Object.freeze({
  digest: createDigest(given),
  githubRead: createGithubRead(given),
  jiraSeen,
  jiraProgram: createJiraProgram({ ...given, jiraSeen }),
  gitObjects: createGitObjects(given),
  githubWrite: createGithubWrite(given),
  githubMerge: createGithubMerge(given),
  githubDeploy: createGithubDeploy(given),
  githubProduction: createGithubProduction(given),
  analysisBranch: createAnalysisBranch(given),
  approvalFiles: createApprovalFiles(given),
  recordBranch: createRecordBranch(given),
  deliveryProgram: createDeliveryProgram(given),
  deliveryRecord: recordOf(given),
  mainBranchFile: createMainBranchFile(given),
  projectFileWriter: createProjectFileWriter(given),
});
