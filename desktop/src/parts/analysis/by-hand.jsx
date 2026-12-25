/** The ways from the panel of the analysis to the page where it is written by hand (E-40 and E-44). */
import { when } from '../../core/when.mjs';
import { Badge, Button, Facts, Heading, Row, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';

/** Opens the page. It stays closed when words of another task are only in this window: the status says so. */
export function WriteButton({ id, tab, children }) {
  const { session } = useInterface();
  return <Button id={id} onPress={async () => { if (await session.writeAnalysis(tab)) await session.show('analysisWrite'); }}>{children}</Button>;
}

/** There is none yet: how to begin one, or how far the one of this person is. */
export function ByHand({ draft: { at, progress } }) {
  const { t, state: { settings: { language } } } = useInterface();
  if (!progress) return <Stack space="tight"><Words>{t('analysis.write.what')}</Words><Words quiet small>{t('analysis.write.first')}</Words><Row><WriteButton id="write-analysis">{t('analysis.write')}</WriteButton></Row></Stack>;
  const { written, parts, conditions, unknown, areas } = progress;
  return (
    <Stack>
      <Badge tone="info">{t('analysis.write.draft')}</Badge>
      <Heading level={3} id="analysis-own-draft">{t('analysis.write.draft.title')}</Heading>
      <Facts pairs={[
        [t('analysis.write.draft.yours'), t('analysis.write.draft.at', { at: when(at, language, 'exact') })], [t('analysis.write.draft.parts'), t('analysis.write.draft.parts.count', { written, count: parts })],
        [t('analysis.write.draft.conditions'), String(conditions)], [t('analysis.write.draft.touches'), t('analysis.write.draft.touches.count', { unknown, count: areas })],
      ]} />
      <Row><WriteButton id="write-analysis">{t('analysis.write.go-on')}</WriteButton></Row>
    </Stack>
  );
}

const OF_TEXT = /^(?:section|section-twice|left-open):(?!proofs)/;
/** A way to each tab where something lacks. */
export function Complete({ missing, open }) {
  const { t } = useInterface();
  const isInText = missing.some((gap) => OF_TEXT.test(gap)) || open.length > 0;
  const isInConditions = missing.some((gap) => !OF_TEXT.test(gap) && !gap.startsWith('shown-otherwise:'));
  return (
    <Row>
      {isInText && <WriteButton id="complete-text" tab="text">{t('analysis.write.complete.text')}</WriteButton>}
      {isInConditions && <WriteButton id="complete-conditions" tab="conditions">{t('analysis.write.complete.conditions')}</WriteButton>}
    </Row>
  );
}
