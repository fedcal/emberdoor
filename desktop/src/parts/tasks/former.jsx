import { visible } from '../../core/plain.mjs';
import { Button, Row, Section, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';

/** Asks whether a folder that is gone was this project, and says why it asks. Both buttons open a dialog: only that one answers. */
export function Former({ primary }) {
  const { t, session, state: { former } } = useInterface();
  if (!former) return null;
  const { folder, sign, count, local, own, both } = former;
  return (
    <Section id="tasks-former" calls title={t('tasks.former')}>
      <Words>{t('tasks.former.explain', { folder: visible(folder) })}</Words>
      <Words>{t(`tasks.former.${sign}`)}</Words>
      <Words>{t('tasks.former.count', { count, local })}</Words>
      {own > 0 && <Words>{t('tasks.former.own', { count: own })}</Words>}
      {both > 0 && <Words>{t('tasks.former.both', { count: both })}</Words>}
      <Row>
        <Button id="bring-tasks" primary={primary} starts="tasks.bring" onPress={session.bringTasks}>{t('tasks.former.bring')}</Button>
        <Button id="refuse-former" starts="tasks.refuse" onPress={session.refuseFormer}>{t('tasks.former.refuse')}</Button>
      </Row>
      <Words quiet small>{t('tasks.former.disconnected')}</Words>
    </Section>
  );
}
