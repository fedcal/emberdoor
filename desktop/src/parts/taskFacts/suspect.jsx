/** What is suspect in the texts of a task, quoted where the person reads them. Without a finding nothing is drawn, and nothing is said. */
import { plain } from '../../core/plain.mjs';
import { when } from '../../core/when.mjs';
import { Badge, List, Message, Stack, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';

/** The kinds of character that are named. A text can have hundreds of them. */
const NAMED = 6;

function Characters({ found: { hidden, turns, written } }) {
  const { t } = useInterface();
  const names = [...hidden.slice(0, NAMED).map(({ name, count }) => (count > 1 ? `${name} ×${count}` : name)), ...(hidden.length > NAMED ? [t('taskFacts.suspect.others')] : [])].join(', ');
  return (
    <>
      {hidden.length > 0 && <Words>{t(turns ? 'taskFacts.suspect.turns' : 'taskFacts.suspect.hidden', { names })}</Words>}
      {written && <><Words>{t('taskFacts.suspect.written')}</Words><Words strong>{t('taskFacts.suspect.quote', { sentence: plain(written) })}</Words></>}
    </>
  );
}

function Finding({ place, index, by, at, found }) {
  const { t, state: { settings: { language } } } = useInterface();
  const { orders, more } = found;
  return (
    <Stack space="close">
      <Words quiet small>{t(`taskFacts.suspect.in.${place}`, { number: index + 1, author: plain(by ?? ''), time: at ? when(at, language) : '' })}</Words>
      {orders.map(({ rule, sentence }) => <Stack key={sentence} space="hair"><Words>{t(`taskFacts.suspect.${rule}`)}</Words><Words strong>{t('taskFacts.suspect.quote', { sentence })}</Words></Stack>)}
      {more > 0 && <Words>{t('taskFacts.suspect.more', { count: more })}</Words>}
      <Characters found={found} />
    </Stack>
  );
}

export function SuspectMark() {
  const { t } = useInterface();
  return <Badge tone="warning">{t('taskFacts.suspect.mark')}</Badge>;
}

/** `places` are those of `placesIn` that this piece of the page has. The first piece that has some also says what a mark means, once for the page. */
export function Suspect({ id, places, all }) {
  const { t } = useInterface();
  if (places.length === 0) return null;
  const items = places.map((one) => ({ key: `${one.place}-${one.index}-${one.found.shown.length}`, content: <Finding {...one} /> }));
  return <Message id={`suspect-${id}`} tone="warning" body={<><Words strong>{t('taskFacts.suspect')}</Words><List items={items} />{places[0] === all[0] && <Words quiet small>{t('taskFacts.suspect.explain')}</Words>}</>} />;
}
