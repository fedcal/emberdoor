import { Badge, Mark, Row, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';

/** What the page above was made from. Nothing is said while no project is open. */
export default function WhatWasRead() {
  const { t, state: { project, example, delivery, deliveryReadAt, settings: { language } } } = useInterface();
  if (example) return <Badge tone="demo">{t('delivery.foot.example')}</Badge>;
  if (!project || !delivery) return null;
  const time = new Intl.DateTimeFormat(language, { hour: '2-digit', minute: '2-digit' }).format(new Date(deliveryReadAt));
  const found = delivery.state === 'found';
  return <Row><Mark tone={found ? 'success' : 'unmeasured'} /><Words small>{t(found ? 'delivery.foot.read' : 'delivery.foot.not-read', { time })}</Words></Row>;
}
