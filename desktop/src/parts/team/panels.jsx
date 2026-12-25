/** The two things that are confirmed before they are written: taking somebody off, and who writes code without a specialist. */
import { useState } from 'react';
import { Button, Choice, Row, Section, Stack, Words } from '../../ui/kit.jsx';
import { jobOf } from '../../core/engine/jobs.mjs';
import { useSay } from './rows.jsx';

/** What is lost is read before anything is taken off, and nothing is written before the second press. */
export function Removing({ row, onDone, onClose }) {
  const { t, say, session } = useSay();
  return (
    <Section id="team-panel" title={t('team.remove.title', { job: jobOf(t, row.id) })} focusable calls>
      <Words quiet small>{row.id}</Words>
      {row.loses && <Words>{say(`team.rule.${row.loses.rule}.loses`, row.loses.text)}</Words>}
      <Words>{t('team.remove.record')}</Words>
      <Row>
        <Button id="team-remove-yes" starts="team.change" onPress={() => { onDone(); return session.changeTeam({ act: 'remove', agent: row.id }); }}>{t('team.remove.yes')}</Button>
        <Button id="team-remove-no" onPress={onClose}>{t('team.keep')}</Button>
      </Row>
    </Section>
  );
}

/** Nobody is chosen or suggested beforehand. `isChosen` when somebody stands in already. */
export function Standing({ kind, isChosen, candidates, onDone, onClose }) {
  const { t, session } = useSay();
  const [agent, setAgent] = useState('');
  const options = [{ value: '', text: t('team.pick.none') }, ...candidates.map(({ id }) => ({ value: id, text: `${jobOf(t, id)} · ${id}` }))];
  const write = (change) => { onDone(); return session.changeTeam({ ...change, kind }); };
  return (
    <Section id="team-panel" title={t('team.pick.title')} focusable calls>
      <Words>{t('team.pick.body', { kind: kind ?? t('team.kind.unknown') })}</Words>
      <Choice name="team-pick" label={t('team.pick')} value={agent} options={options} onChange={setAgent} />
      <Stack space="tight">
        <Words quiet small>{t('team.pick.record')}</Words>
        <Words quiet small>{t('team.pick.cannot-check')}</Words>
      </Stack>
      <Row>
        <Button id="team-pick-yes" disabled={!agent} starts="team.change" onPress={() => write({ act: 'stand-in', agent })}>{t('team.pick.yes')}</Button>
        {isChosen && <Button id="team-pick-undo" starts="team.change" onPress={() => write({ act: 'no-stand-in' })}>{t('team.pick.undo')}</Button>}
        <Button id="team-pick-no" onPress={onClose}>{t(isChosen ? 'team.pick.keep' : 'team.pick.undo')}</Button>
      </Row>
    </Section>
  );
}
