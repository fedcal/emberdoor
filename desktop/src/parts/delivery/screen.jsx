import { when } from '../../core/when.mjs';
import { Badge, Mark, Row, Words } from '../../ui/kit.jsx';
import { useInterface } from '../../ui/platform.mjs';

/** A file that nobody wrote yet is a fact; only one that could not be read leaves a doubt. */
const SEEN = { found: ['success', 'delivery.foot.read'], absent: ['info', 'delivery.foot.absent'] };
const NOT_READ = ['unmeasured', 'delivery.foot.not-read'];

/** What the page above was made from. Nothing is said while no project is open. */
export default function WhatWasRead() {
  const { t, state: { project, example, delivery, deliveryReadAt, settings: { language } } } = useInterface();
  if (example) return <Badge tone="demo">{t('delivery.foot.example')}</Badge>;
  if (!project) return null;
  const name = <Words small strong>{project.name}</Words>;
  if (!delivery) return <Row>{name}</Row>;
  const time = when(deliveryReadAt, language, 'hour');
  const [tone, said] = SEEN[delivery.state] ?? NOT_READ;
  return <Row>{name}<Mark tone={tone} /><Words small>{t(said, { time })}</Words></Row>;
}
