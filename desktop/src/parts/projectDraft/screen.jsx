/** Two fields that the delivery file does not have. What they hold stays on this computer, outside the project. */
import { IDEA_MAX, NAME_MAX, PEOPLE_MAX } from '../../core/project-draft.mjs';
import { Button, Field, Section, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';

export default function ProjectDraft() {
  const { t, session, state: { projectDraft } } = useInterface();
  if (!projectDraft) return null;
  const limits = { idea: IDEA_MAX, people: PEOPLE_MAX, name: NAME_MAX };
  const field = (name, lines) => {
    const wrong = projectDraft.problems.find((one) => one.field === name);
    return (
      <Field name={`draft-${name}`} label={t(`projectDraft.${name}`)} hint={t(`projectDraft.${name}.hint`, limits)} lines={lines}
        problem={wrong && t(`projectDraft.${name}.${wrong.code}`, limits)} value={projectDraft[name]} onChange={(text) => session.typeDraft(name, text)} />
    );
  };
  return (
    <Section id="project-draft" title={t('projectDraft.title')}>
      <Words quiet>{t('projectDraft.explain')}</Words>
      {field('idea', 3)}
      {field('people', 3)}
      <Button id="save-draft" starts="projectDraft.save" onPress={session.saveDraft}>{t('projectDraft.save')}</Button>
    </Section>
  );
}
