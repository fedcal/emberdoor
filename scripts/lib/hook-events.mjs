/**
 * The hook events Claude Code accepts, as `validate-assets` checks them.
 *
 * 35 events in Claude Code 2.1.352, checked 2026-12-17 two ways: the hooks reference
 * (https://code.claude.com/docs/en/hooks.md) lists these 35, and `claude plugin validate` 2.1.352 reported
 * an unknown event for a made-up name and for none of these. `Interrupt` is the one added since 2.1.332
 * (2.1.335 or later, docs). AUTHORING.md §1.5 lists the same set; test/platform-surface.test.mjs compares them.
 */
export const HOOK_EVENTS = Object.freeze([
  'SessionStart', 'Setup', 'UserPromptSubmit', 'UserPromptExpansion', 'PreSkillShellCommand', 'PreToolUse',
  'PermissionRequest', 'PermissionDenied', 'PostToolUse', 'PostToolUseFailure', 'PostToolBatch', 'Notification',
  'MessageDisplay', 'SubagentStart', 'SubagentStop', 'TaskCreated', 'TaskCompleted', 'Stop', 'StopFailure',
  'Interrupt', 'TeammateIdle', 'InstructionsLoaded', 'ConfigChange', 'CwdChanged', 'DirectoryAdded', 'FileChanged',
  'WorktreeCreate', 'WorktreeRemove', 'PreCompact', 'PostCompact', 'PreModelSwitch', 'PostModelSwitch',
  'Elicitation', 'ElicitationResult', 'SessionEnd',
]);
