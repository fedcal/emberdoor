export const commands = ({ about, settings, onSettings, project, recovery, ending }) => ({
  'app.state': async () => ({ ...about, settings: settings.get(), project: project.describe(), restarted: recovery.takeNews(), endedBadly: ending?.takeNews() ?? false }),
  'settings.change': async (change) => {
    const next = await settings.change(change);
    onSettings(next);
    return next;
  },
});
