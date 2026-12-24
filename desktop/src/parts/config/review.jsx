import { Button, Difference, List, Message, Panel, Panels, Row, Section, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';
import { NotChecked } from './beside.jsx';

/** What would be written, before anything is. It takes the place of the form, so that there is one thing to decide. */
export function Review() {
  const { t, session, state: { form: { review: { creates, added, removed, lines, linesMore, lost, lostMore } } } } = useInterface();
  const gone = ({ kind, name }, i) => ({ key: `${kind}-${i}`, data: { lost: kind }, content: <Words tone="warning">{t(`form.review.lost.${kind}`, { name })}</Words> });
  return (
    <Panels>
      <Panel as="main">
        <Section id="config-review" focusable lead title={t('form.review.title')}>
          <Words>{creates ? t('form.review.new') : t('form.review.size', { added, removed })}</Words>
          {lost.length > 0 && <Message tone="warning" role="group" labelledBy="review-lost" body={<><Words id="review-lost" tone="warning" label>{t('form.review.lost')}</Words><List items={lost.map(gone)} />{lostMore > 0 && <Words tone="warning">{t('form.more', { count: lostMore })}</Words>}</>} />}
          {linesMore > 0 && <Message id="review-part" tone="warning">{t('form.review.part', { count: linesMore })}</Message>}
          <Difference label={t('form.review.title')} lines={lines} />
          <Row>
            <Button id="write-form" primary starts="config.write" onPress={session.writeForm}>{t('form.write')}</Button>
            <Button id="close-review" onPress={session.closeReview}>{t('form.review.close')}</Button>
          </Row>
          <Words quiet>{t('form.write.asks')}</Words>
        </Section>
      </Panel>
      <Panel as="side"><NotChecked /></Panel>
    </Panels>
  );
}
