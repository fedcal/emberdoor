/** Reads again what the open project says of its delivery, for every page that shows it: another program may have changed the file. */
import { UNREAD } from './delivery-file.mjs';

/** `here()` is false when another project was opened meanwhile. The time is kept, so a person knows how old the facts are. */
export async function readDeliveryAgain(kit, here) {
  const reply = await kit.request('delivery.read');
  if (here()) kit.change({ delivery: reply.ok ? reply.data : UNREAD, deliveryReadAt: new Date().toISOString() });
}

/** The same, when a page is shown. */
export async function readDeliveryOnShow(kit) {
  const { project } = kit.get();
  if (project) await readDeliveryAgain(kit, () => kit.get().project === project);
}
