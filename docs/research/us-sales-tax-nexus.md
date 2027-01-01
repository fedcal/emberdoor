# Economic nexus for US sales tax: how to find a state's rule

Brief for the pack `plugins/emberdoor-accounting/packs/us-tax.json` (ROADMAP M22). Every page below was read on 2026-12-31 by
a software agent. This brief itself was not given to a tax professional. It is not tax advice.

**No state is covered.** One state statute was read, as an example of a change. No threshold in this brief may be copied into
a program.

## What was found

1. **No physical presence is needed.** On 2018-06-21 the US Supreme Court overruled *Quill* and *National Bellas Hess*. Nexus was
   "clearly sufficient based on both the economic and virtual contacts" of the sellers with South Dakota. Confidence: high.
2. **The case did not settle everything.** It was vacated and remanded, and other questions under the Commerce Clause were left
   open. Confidence: high.
3. **The number in the opinion is out of date.** The law in the case applied above 100,000 dollars or at 200 or more
   transactions. SDCL 10-64-2 now names only gross revenue above one hundred thousand dollars, in the previous or current
   calendar year. It was amended by SL 2023, ch 38, § 1. Confidence: high.
4. **States count differently.** Some need the amount or the count, others the amount and the count. The amount can be gross
   sales, gross revenue, retail sales or taxable sales. The chart that says so is dated January 11, 2023, with some rows updated
   later. Confidence: medium.
5. **No federal sales tax or value added tax.** The page of the IRS on business taxes lists five general types: income,
   estimated, self-employment, employment and excise. That neither tax exists is our inference from that list; no page read says
   it in a sentence. Confidence: medium.
6. **Record retention depends on the case.** The IRS page gives different periods for different cases. The pack points to the
   page and holds no period. Confidence: high.

## How to source the rule of one state

1. Open the statute on the site of the state's legislature. Read which sales count, over which period, the amount, the count, and
   whether both are needed.
2. Look at the history line under the section for the last amendment.
3. Open the page of the state's tax authority, and compare. When they differ, keep the statute and ask.
4. Write it into the register `sales-tax-nexus` in the words of the statute, with `checkedOn` and `expires`.
5. A tax professional decides what follows. Use a chart of many states only to find the statute, never as the source.

## Sources

### Tier 1: courts, statutes and tax authorities

| Source | URL | Used for |
|---|---|---|
| South Dakota v. Wayfair, Inc., 585 U.S. 162 (2018), preliminary print | https://www.supremecourt.gov/opinions/17pdf/585us1r58_pok0.pdf | 1, 2, 3 |
| South Dakota Codified Law 10-64-2 | https://sdlegislature.gov/Statutes/10-64-2 | 3 |
| IRS, Business taxes (updated 30-Nov-2026) | https://www.irs.gov/businesses/small-businesses-self-employed/business-taxes | 5 |
| IRS, How long should I keep records? (updated 30-Jun-2026) | https://www.irs.gov/businesses/small-businesses-self-employed/how-long-should-i-keep-records | 6 |

The page of the South Dakota statute loads its text with a script. The text was read from the address the page itself uses,
https://sdlegislature.gov/api/Statutes/10-64-2.html.

### Tier 2: bodies set up by several states

| Source | URL | Used for |
|---|---|---|
| Streamlined Sales Tax, Remote Seller State Guidance | https://www.streamlinedsalestax.org/for-businesses/remote-seller-faqs/remote-seller-state-guidance | 4 |

The page says it is general guidance and not legal advice, and that nothing in the chart overrides a state's laws.

### Not opened, or not read

- The Congressional Research Service report R44350 answered 403.
- The South Dakota Department of Revenue page of questions for remote sellers answered 404.
- The statute of every other state, the rules for marketplaces, and local sales taxes.
- **ASC 606** (revenue recognition): not yet researched.
