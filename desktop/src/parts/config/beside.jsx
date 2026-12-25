import { checkSummary } from '../../core/delivery-check.mjs';
import { FORM } from '../../core/delivery-fields.mjs';
import { placeOf, platformsIn, standing } from '../../core/form-places.mjs';
import { plansOf } from '../../core/guides.mjs';
import { Badge, Button, Link, List, Message, Section, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';

/** The form looks at how a value is written, and at nothing behind it. This says so before somebody counts on it. */
export function NotChecked() {
  const { t } = useInterface();
  return (
    <Section id="not-checked" title={t('form.not-checked.title')} badge={<Badge tone="unmeasured">{t('form.not-checked')}</Badge>}>
      <Words>{t('form.not-checked.explain')}</Words>
    </Section>
  );
}

export function ReadAgain({ primary }) {
  const { t, session, state: { form: { unsaved } } } = useInterface();
  return <Button id="load-form" primary={primary} starts="config.open" onPress={session.loadForm}>{t(unsaved ? 'form.again.loses' : 'form.again')}</Button>;
}

const CHECK_TONE = { ready: 'success', findings: 'warning', 'not-checked': 'unmeasured' };

/** What the command line says of the file on the disk. It is asked for here, and after a write it comes by itself. */
export function Check() {
  const { t, session, state: { form: { state, check, changed } } } = useInterface();
  if (state !== 'found') return null;
  return (
    <Section id="check" title={t('form.check.title')} badge={check?.verdict === 'not-checked' ? <Badge tone="unmeasured">{t('form.not-checked')}</Badge> : undefined}>
      {check && <Message tone={CHECK_TONE[check.verdict]} data={{ check: check.verdict }}>{t(...checkSummary(check))}</Message>}
      <Words quiet>{t('form.check.explain')}</Words>
      <Button id="check-form" starts="config.check" onPress={session.checkForm}>{t('form.check')}</Button>
      {/* When the file has changed, the button to read it stands with that message. */}
      {!changed && <ReadAgain />}
    </Section>
  );
}

/** The parts of a long form, with how many things are to put right in each. Only where it stands beside the form. */
export function Contents() {
  const { t, session, state: { form }, widthClass } = useInterface();
  if (widthClass !== 'wide' && widthClass !== 'widest') return null;
  const item = ({ id }) => {
    // A list inside an item counts for the part that the item is in.
    const partOf = (place) => (place?.owners[0] ?? place)?.group.id;
    const wrong = standing(form.errors, form.draft).filter(({ field }) => partOf(placeOf(field)) === id).length;
    return { key: id, content: <><Link onPress={() => session.moveTo(`group-${id}`)}>{t(`form.group.${id}`)}</Link>{wrong > 0 && <Words tone="danger" small>{t('form.errors', { count: wrong })}</Words>}</> };
  };
  return <Section id="contents" title={t('form.contents')}><List items={FORM.map(item)} /></Section>;
}

/** What needs a paid plan of the platforms that the form names, from the shared guides. No prices: the provider's page has them. */
export function Plans() {
  const { t, session, state: { guides, form, settings: { language } } } = useInterface();
  const chosen = platformsIn(form.draft);
  const plans = plansOf(guides).filter(({ guide }) => chosen.includes(guide));
  if (plans.length === 0) return null;
  const item = ({ id, name, text, without, links }) => ({
    key: id, data: { plan: id },
    content: (
      <>
        <Words strong>{name[language]}</Words><Words>{text[language]}</Words><Words quiet>{without[language]}</Words>
        {links.map((page) => <Link key={page.id} id={`plan-${id}-${page.id}`} name={t('connect.source.name', { title: page.title })} onPress={() => session.openGuidePage(page.id)}>{page.title}</Link>)}
      </>
    ),
  });
  return <Section id="plans" title={t('connect.part.paid')}><List kind="lines" items={plans.map(item)} /></Section>;
}
