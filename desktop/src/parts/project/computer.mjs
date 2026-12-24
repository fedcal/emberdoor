export const commands = ({ project, workbench, openClaude }) => ({
  'project.choose': async () => project.choose(),
  'project.inspect': async () => workbench.inspect(project.need()),
  'project.doctor': async () => workbench.doctor(project.need()),
  'project.startClaude': async () => openClaude(project.need()),
});
