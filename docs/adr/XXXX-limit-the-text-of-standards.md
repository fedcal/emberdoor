# XXXX. Repeat almost no text of a standard, and count what is repeated

<!-- adr.v1: number + title -->

- **Status:** accepted
- **Date:** 2026-12-31
- **Deciders:** maintainer (the 25-word limit is his decision D20; he accepted the stricter rule for ISO, IEC and CIS on 2026-12-31, relayed by the coordinator)
- **Decision class:** two-way door for our files; text that was published once cannot be recalled
- **Supersedes:** —
- **Superseded by:** —
- **Review by:** the verdict of the `licence-analyst`, which milestone M71 asks for, and before the first release with the catalogue

**The verdict of the `licence-analyst` is not in this record.** The decision of the maintainer does not replace it: the box of
M71 asks for both and stays open until the verdict is written here. Nothing here is legal advice.

## Context

<!-- adr.v1: context -->

`emberdoor-standards` names more than 150 documents, and most of them are sold. The rows, the packs and the generated
reports must say which document and which clause they mean without giving away its text. The decision D20 of the maintainer
(2026-12-05) allows short quotations with their source. It left open whether the terms of each publisher ask for less.

What the publishers say, as read on 2026-12-31:

| Publisher | What its terms say, in our words | Where |
|---|---|---|
| ISO | Any use of its publications and materials, reproduction included, needs written permission. Its content may not be given to an AI tool, nor mined, without permission. The content of the ISO Open Data page is the exception. | `https://committee.iso.org/privacy.html` |
| ISO Open Data | Open Data Commons Attribution licence: number, title, edition, stage, dates and scope of each document may be used with attribution. | the header of the file the catalogue cites |
| CIS | The terms for people who are not members forbid works derived from its products and publishing them on a website. | `https://www.cisecurity.org/terms-of-use-for-non-member-cis-products` |
| OWASP | The ASVS is under Creative Commons Attribution-ShareAlike 4.0. | the README of the ASVS at tag `v5.0.0` |
| AICPA, IFRS Foundation, ISACA, CSA | Their terms forbid robots or automatic collection on their pages. Read by the reviewer of this branch. | the terms page of each site |
| GitHub | Scraping is limited. The version tags are read with git itself, eight requests a month. | `https://docs.github.com/en/site-policy/acceptable-use-policies/github-acceptable-use-policies` |
| IEC, PCI SSC, PeopleCert, ETSI, COSO, ICC, FRC, NIST, W3C and the rest | Not read, or the page gave no text. No program opens their pages: a person reads them. | — |

The ISO line has a second effect. Agents of this project had read pages of the ISO site before anybody read these terms, and
the roadmap itself points them to `committee.iso.org`.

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

Option B, accepted on 2026-12-31. The text of ISO, IEC and CIS standards is never copied: only identifiers and our own
descriptions. ISO facts come only from ISO Open Data. The ceiling of D20 holds for every other publisher. The shipped files hold
no quotation, no row of the catalogue has a page of the ISO site as its source, and the packs for
ISO/IEC 27001, secure development and SOC 2 describe each clause, control or criterion of ISO, CIS and AICPA in our own words
instead of its title.

The rules that `catalogue-lint.mjs` checks:

1. a quotation has at most 25 words and stands between double quotation marks;
2. a row, a control or a heading holds at most one;
3. a file holds at most ten from one standard;
4. each one is followed by its source: designation, edition, and clause or control, as in `(PCI DSS v4.0.1, 6.3.2)`;
5. none comes from ISO, IEC or CIS, however short.

Rules that no program can check, and that a reviewer looks at: never a whole clause, a table, a figure, a list or a full
definition; never the text of the CIS Benchmarks; never text taken from anything but a licensed copy.

## Consequences

<!-- adr.v1: consequences -->

- Good: the plugin can be published without a licence for the documents it names.
- Good: the edition watch of M81 reads ISO Open Data, which is meant to be read by programs.
- Bad: precision is given up. Whoever needs the exact words must buy the standard.
- Bad: the lint sees quotation marks, not copied sentences. A copied sentence without marks passes.
- Bad: a program sees a new edition for 105 of 165 rows only. The others have a day, an address, and need a person.
- Good: `data/standards.json` holds no link to the ISO site any more. Its ISO entries name ISO Open Data as their source.

## Fitness function

```bash
node plugins/emberdoor-standards/scripts/catalogue-lint.mjs
```

It ends with 0 on this tree, with 1 when a file goes over the limit, and with 2 when a file cannot be read.

## Related

- `ROADMAP.md` 4.14.1 (the limit), D20 (the decision), R19 (the risk), M71 (the milestone).
- `plugins/emberdoor-standards/lib/quotation.mjs`, `plugins/emberdoor-standards/test/catalogue.test.mjs`.
