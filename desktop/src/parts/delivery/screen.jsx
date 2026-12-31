import { when } from '../../core/when.mjs';
import { Badge, Mark, Row, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';

/** What the page above was made from. Nothing is said while no project is open. */
export default function WhatWasRead() {
  const { t, state: { project, example, delivery, deliveryReadAt, settings: { language } } } = useInterface();
  if (example) return <Badge tone="demo">{t('delivery.foot.example')}</Badge>;
  if (!project) return null;
  const name = <Words small strong>{project.name}</Words>;
  if (!delivery) return <Row>{name}</Row>;
  const time = when(deliveryReadAt, language, 'hour');
  const found = delivery.state === 'found';
  return <Row>{name}<Mark tone={found ? 'success' : 'unmeasured'} /><Words small>{t(found ? 'delivery.foot.read' : 'delivery.foot.not-read', { time })}</Words></Row>;
}
