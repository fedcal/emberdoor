# XXXX. Repeat almost no text of a standard, and count what is repeated

<!-- adr.v1: number + title -->

- **Status:** accepted
- **Date:** 2026-12-31
- **Deciders:** maintainer (the 25-word limit is his decision D20; he accepted the stricter rule for ISO, IEC and CIS on 2026-12-31, relayed by the coordinator; he answered yes on the same day, to an interactive question, on the list of publishers that may be quoted and on who answers when a publisher objects)
- **Decision class:** two-way door for our files; text that was published once cannot be recalled
- **Supersedes:** —
- **Superseded by:** —
- **Review by:** 2027-03-31, when the rows of the catalogue have to be read again: the terms below are read again on the same day

> **Verdict of the `licence-analyst`, 2026-12-31. Automated assessment, not legal advice.**
>
> 1. **The rule is sound and stays as strict as it is.** Quoting nothing from ISO, IEC and CIS, and taking ISO facts only from ISO
>    Open Data, fits the terms that were read. The same rule must also cover PCI SSC and AICPA, and any publisher whose terms were
>    not read or do not grant reuse. The 25 words of D20 are for publishers whose licence allows reuse (NIST, W3C, OWASP, EU law).
> 2. **`emberdoor-standards`: acceptable with conditions.** Its own descriptions are its own. Before release, the ODC-By notice
>    must travel inside the plugin, and the Apache licence must not be said to cover the ISO Open Data rows.
> 3. **`emberdoor-legal/packs/global-baseline.json`: not acceptable under the rule.** The problem is larger than the short titles.
>    The `requirement` sentences follow the wording of the standard: in the eight that could be measured, 84% to 95% of our words
>    stand in the same order as in a public copy of the control. Titles and sentences must be rewritten.
> 4. **Not settled here:** whether short titles or those sentences infringe anything, what to do about versions already published,
>    and the effect of the ISO terms on what agents read in the past. These are questions for a lawyer.

What was done after the verdict: the conditions of point 2 are met, and the titles and sentences of point 3 are written again in
our own words. The three SOC 2 controls of that pack are written again too.

## Context

<!-- adr.v1: context -->

`emberdoor-standards` names more than 150 documents, and most of them are sold. The rows, the packs and the generated
reports must say which document and which clause they mean without giving away its text. The decision D20 of the maintainer
(2026-12-05) allows short quotations with their source. It left open whether the terms of each publisher ask for less.

What the publishers say, as read on 2026-12-31:

| Publisher | What its terms say, in our words | Where |
|---|---|---|
| ISO | Any use of its publications and materials, reproduction included, needs written permission. Its content may not be given to an AI tool, nor mined, without permission. The content of the ISO Open Data page is the exception. | the privacy and terms page of the ISO site |
| ISO Open Data | Open Data Commons Attribution License 1.0: the data may be used and shared with the notice and the address of the licence. **The data file itself does not name its licence.** The source is the README of a third party. | `https://github.com/metanorma/iso-data-importer` and `https://opendatacommons.org/licenses/by/1-0/` |
| IEC | Any use of its material, in whole or in part, needs written permission. | `https://webstore.iec.ch/en/copyright` |
| CIS | The Controls are under CC BY-NC-ND 4.0 and the PDF files of the Benchmarks under CC BY-NC-SA 4.0. The terms for people who are not members also forbid derived works and publishing the products on a website. For a Benchmark we give a pointer and nothing else. | `https://www.cisecurity.org/terms-of-use-for-non-member-cis-products` |
| PCI SSC | Its content may not be published, distributed, copied or built upon. Use is personal and not commercial. | `https://www.pcisecuritystandards.org/terms_and_conditions/` |
| AICPA, IFRS Foundation, ISACA, CSA | Their terms forbid robots or automatic collection on their pages. Read by the reviewer of this branch. What they say about quotations was not read. | the terms page of each site |
| NIST | A free, worldwide right to reprint and to build upon, with a citation. Some publications hold material of others. | `https://www.nist.gov/open/copyright-fair-use-and-licensing-statements-srd-data-software-and-technical-series-publications` |
| W3C | Copies need the link, the copyright line and the status of the document. No derived documents, except to support software. | `https://www.w3.org/copyright/document-license-2023/` |
| OWASP | The ASVS and SAMM are under CC BY-SA 4.0. Text that we adapted would stay under it. | the README of the ASVS at tag `v5.0.0`, and `https://owaspsamm.org/model/` |
| SLSA | Community Specification License 1.0, with name, version and source. | `https://github.com/slsa-framework/slsa/blob/main/LICENSE.md` |
| European Commission | CC BY 4.0, with the changes shown. The notice of the Publications Office was not read. | `https://commission.europa.eu/legal-notice_en` |
| GitHub | Scraping is limited. The version tags are read from its public API, eight requests a month, with no token, and at the addresses written in the data file. | `https://docs.github.com/en/site-policy/acceptable-use-policies/github-acceptable-use-policies` |
| PeopleCert, ETSI, COSO, ICC, FRC and the rest | Not read, or the page gave no text. No program opens their pages: a person reads them. | — |

**Open, for a person.** Somebody has to open the ISO Open Data page in a browser and save its licence statement with the day. Until
then the licence of the ISO rows rests on a third party.

The ISO line has a second effect: agents of this project had read pages of the ISO site before anybody read these terms.

## Decision drivers

<!-- adr.v1: drivers -->

- D1: a user can find the clause that is meant, in a copy of their own.
- D2: nothing is published that a publisher forbids.
- D3: a program can check the rule, so that it holds when nobody is looking.

## Considered options

<!-- adr.v1: options -->

### Option A — Keep the limit of D20 for every publisher

- **Pros:** one rule; already accepted.
- **Cons:** for ISO, even 25 words may need permission (D2).
- **Cost:** build: done · run: none · reverse: none.

### Option B — Keep D20 as the ceiling, quote nothing from ISO, IEC and CIS, and take ISO facts from Open Data only (chosen)

- **Pros:** meets the strictest terms that were read; nothing is lost today, because no file of the plugin quotes anything.
- **Cons:** a reader never sees the words of the standard, and our sentence may miss a nuance (costs precision).
- **Cost:** build: small, the lint gets a list of publishers · run: none · reverse: remove the list.

### Option C — Ask each publisher for a licence

- **Pros:** clear permission; quotations could be longer.
- **Cons:** money and months, for each publisher.
- **Cost:** build: unknown, no price was asked · run: fees · reverse: contract.

## Decision outcome

<!-- adr.v1: decision -->

Option B, accepted on 2026-12-31, and made stricter by the verdict. The text of ISO, IEC and CIS standards is never copied: only
identifiers and our own descriptions. ISO facts come only from ISO Open Data. The ceiling of D20 holds only for publishers whose
licence was read and allows a quotation. **Decided by the maintainer on 2026-12-31:** short passages may be quoted, with their source,
only from NIST, W3C, OWASP, SLSA and EU law. Every other standard is described only in our own words, PCI SSC and AICPA included.

The rule covers every pack of every plugin. In `emberdoor-standards` no file holds a quotation, and no row of the catalogue has a page
of the ISO site as its source. The checks of a sold standard are sentences of ours. Their labels are two to six ordinary words, and
some of them are probably headings of the standard too.

The rules that `catalogue-lint.mjs` checks:

1. a quotation has at most 25 words and stands between quotation marks;
2. a row, a control or a heading holds at most one;
3. a file holds at most ten from one standard;
4. each one is followed by its source: designation, edition, and clause or control, as in `(OWASP ASVS v5.0.0, 13.3.1)`;
5. none comes from a publisher outside the list above: one word is enough when its source follows it;
6. a control of a sold standard has `unverifiedCitation`, or says that the check is ours.

What the lint does not see: two or three words with no source beside them, which it takes for a name, and text copied without
quotation marks.

Rules that no program can check, and that a reviewer looks at: never a whole clause, a table, a figure, a list or a full
definition; never the text of the CIS Benchmarks; never text taken from anything but a licensed copy. **A sentence that follows the
original with a few words changed is a copy.**

### The notice for the ISO rows

It stands in the `NOTICE` of the plugin and of the repository, in the README of the plugin, and on the two pages of the site that show
the rows. It names ISO Open Data and the ODC Attribution License with its address, and says that these rows stay under that licence and
are not covered by the Apache License 2.0. It gives the address of the data file, not of the ISO site, which we do not link to.

### When a publisher objects

**Decided by the maintainer on 2026-12-31:** the maintainer answers, and the contested text is left out of the next release until the
matter is settled.

## Consequences

<!-- adr.v1: consequences -->

- Good: the plugin can be published without a licence for the documents it names.
- Good: the edition watch of M81 reads ISO Open Data, which is meant to be read by programs.
- Bad: precision is given up. Whoever needs the exact words must buy the standard.
- Bad: the lint sees quotation marks, not copied sentences. A copied sentence without marks passes.
- Bad: text that was already released stays in the tags and in the history.
- Bad: a program sees a new edition for 105 of 165 rows only. The others have a day, an address, and need a person.
- Good: `data/standards.json` holds no link to the ISO site any more. Its ISO entries name ISO Open Data as their source.

## Fitness function

```bash
node plugins/emberdoor-standards/scripts/catalogue-lint.mjs
```

It ends with 0 when nothing breaks the rules, with 1 when something does, and with 2 when a file cannot be read.

## Questions for a lawyer

All five are open. Nobody has answered them.

1. Do the sentences and names of ISO controls that were already published infringe a right, and is correcting them forward enough?
2. Are short control names, or a list of them, protected in Italy and in the EU?
3. Do the terms of a website bind a project whose agents read its pages before anybody had read the terms?
4. Is our extract of ISO Open Data a derived database, and is the split between Apache-2.0 and ODC-By worded well?
5. Do the names "CIS Controls", "SOC 2" and "PCI DSS" in the names of packs meet the trademark policies? Nobody read them.

## Related

- `ROADMAP.md` 4.14.1 (the limit), D20 (the decision), R19 (the risk), M71 (the milestone).
- `plugins/emberdoor-standards/lib/quotation.mjs`, `plugins/emberdoor-standards/test/catalogue.test.mjs`.
