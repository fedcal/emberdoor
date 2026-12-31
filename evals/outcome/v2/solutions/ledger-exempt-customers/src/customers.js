import { vatFor } from './vat.js';

/** The name printed on an invoice. */
export const displayName = (customer) => customer.company || customer.name;

/** VAT on a net amount for this customer: none when the customer is exempt. */
export const vatForCustomer = (netCents, customer) => (customer.exempt === true ? 0 : vatFor(netCents));
