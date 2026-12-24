export const commands = ({ about, settings, onSettings, project, recovery }) => ({
  'app.state': async () => ({ ...about, settings: settings.get(), project: project.describe(), restarted: recovery.takeNews() }),
  'settings.change': async (change) => {
    const next = await settings.change(change);
    onSettings(next);
    return next;
  },
});
