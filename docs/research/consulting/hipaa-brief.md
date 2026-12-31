# US healthcare rules (HIPAA): a research brief

**Status on 2026-12-31: every statement read a second time at its source.** Software took the 51 statements
from the official text. Then the agent `evidence-verifier`, which had not written them, read each one at the source and
confirmed all 51, on the GovInfo text of the eCFR of 2026-12-30 and on the Federal Register (ROADMAP M133, decision D85).
Its remarks are worked in: six statements were made more exact, and one of them, H38, now cites the guidance that
replaced the first one. No person and no practitioner of US health law has read this brief. Until a US pack exists,
Emberdoor does not cover US healthcare rules. This brief is not legal advice.

## What was read

| Source | Text | Read |
|---|---|---|
| eCFR, 45 CFR Parts 160, 162 and 164, and 45 CFR 102.3 | as of 2026-12-28 for the first reading; as of 2026-12-30 for the second, from [GovInfo, title 45](https://www.govinfo.gov/bulkdata/ECFR/title-45/ECFR-title45.xml) | 2026-12-31 |
| HHS documents in the Federal Register: 91 FR 74848, 90 FR 898, 84 FR 18151, 74 FR 42740 | full text from federalregister.gov and GovInfo, read in the parts cited | 2026-12-31 |
| The judgment *Purl v. HHS*, N.D. Tex., No. 2:24-cv-00228-Z, document 110 of 2025-06-18, pages 1, 63 and 64 | from [GovInfo, court opinions](https://www.govinfo.gov/content/pkg/USCOURTS-txnd-2_24-cv-00228/pdf/USCOURTS-txnd-2_24-cv-00228-2.pdf) | 2026-12-31 |

Not read:

- **The pages of hhs.gov.** Both that were tried,
  [HIPAA for professionals](https://www.hhs.gov/hipaa/for-professionals/index.html) and
  [the Security Rule](https://www.hhs.gov/hipaa/for-professionals/security/index.html), answered HTTP 403
  on 2026-12-08 and again on 2026-12-31. HHS guidance and questions and answers published only there are
  missing from this brief.
- The statutes (HIPAA, the HITECH Act), any State law, 42 CFR Part 2 on substance use records, and any
  other court decision. Later appeals were not looked for beyond the Federal Register.
- The NIST publications that HHS names.
- Part 162 beyond its applicability: the transaction standards and code sets are not described here.

The links go to the current eCFR text, for a person. The site closes its full-text address to software in its
`robots.txt`, so a check by software uses the GovInfo file above, which has the same text.

## Statements

The wording is ours. The place says where the official text is.

### Who the rules reach

| Id | Statement | Place | Source | Read | Second reading |
|---|---|---|---|---|---|
| H01 | The rules apply to health plans, to health care clearinghouses, and to health care providers that send health information electronically in connection with a transaction the rules cover. The rules call them covered entities. | 45 CFR 160.102(a), 160.103 | [eCFR 160.102](https://www.ecfr.gov/current/title-45/section-160.102), [eCFR 160.103](https://www.ecfr.gov/current/title-45/section-160.103) | 2026-12-31 | confirmed |
| H02 | Where a provision says so, the rules also apply to business associates. | 45 CFR 160.102(b), 164.104(b) | [eCFR 160.102](https://www.ecfr.gov/current/title-45/section-160.102), [eCFR 164.104](https://www.ecfr.gov/current/title-45/section-164.104) | 2026-12-31 | confirmed |
| H03 | A business associate creates, receives, maintains or transmits protected health information for a covered entity, or provides it with certain services that involve such information. A subcontractor that does this for a business associate is one too. | 45 CFR 160.103, "Business associate", (1) and (3)(iii) | [eCFR 160.103](https://www.ecfr.gov/current/title-45/section-160.103) | 2026-12-31 | confirmed |
| H04 | A person that offers a personal health record to individuals on behalf of a covered entity is a business associate. | 45 CFR 160.103, "Business associate", (3)(ii) | [eCFR 160.103](https://www.ecfr.gov/current/title-45/section-160.103) | 2026-12-31 | confirmed |
| H05 | Protected health information is individually identifiable health information in any medium. It leaves out certain education records, employment records a covered entity holds as an employer, and records of a person deceased for more than 50 years. | 45 CFR 160.103, "Protected health information" | [eCFR 160.103](https://www.ecfr.gov/current/title-45/section-160.103) | 2026-12-31 | confirmed |
| H06 | A State law that is contrary to the rules is preempted, with exceptions. One is a State privacy law more stringent than the Privacy Rule. | 45 CFR 160.203 | [eCFR 160.203](https://www.ecfr.gov/current/title-45/section-160.203) | 2026-12-31 | confirmed |

### Security Rule (Part 164, Subpart C)

| Id | Statement | Place | Source | Read | Second reading |
|---|---|---|---|---|---|
| H07 | A covered entity or business associate ensures the confidentiality, integrity and availability of all the electronic protected health information it creates, receives, maintains or transmits. | 45 CFR 164.306(a)(1) | [eCFR 164.306](https://www.ecfr.gov/current/title-45/section-164.306) | 2026-12-31 | confirmed |
| H08 | An implementation specification is either required or addressable. An addressable one is assessed. If it is not reasonable and appropriate, the reason is documented, and an equivalent measure is put in place where that is reasonable and appropriate. | 45 CFR 164.306(d) | [eCFR 164.306](https://www.ecfr.gov/current/title-45/section-164.306) | 2026-12-31 | confirmed |
| H09 | Required among the administrative safeguards: a risk analysis, risk management, a sanction policy and a review of system activity. | 45 CFR 164.308(a)(1)(ii) | [eCFR 164.308](https://www.ecfr.gov/current/title-45/section-164.308) | 2026-12-31 | confirmed |
| H10 | One security official is identified. | 45 CFR 164.308(a)(2) | [eCFR 164.308](https://www.ecfr.gov/current/title-45/section-164.308) | 2026-12-31 | confirmed |
| H11 | Security incidents are answered and documented (required). | 45 CFR 164.308(a)(6)(ii) | [eCFR 164.308](https://www.ecfr.gov/current/title-45/section-164.308) | 2026-12-31 | confirmed |
| H12 | A data backup plan, a disaster recovery plan and an emergency mode operation plan are required. Testing the plans is addressable. | 45 CFR 164.308(a)(7)(ii) | [eCFR 164.308](https://www.ecfr.gov/current/title-45/section-164.308) | 2026-12-31 | confirmed |
| H13 | The safeguards are evaluated periodically, and after environmental or operational changes that affect security. | 45 CFR 164.308(a)(8) | [eCFR 164.308](https://www.ecfr.gov/current/title-45/section-164.308) | 2026-12-31 | confirmed |
| H14 | Unique user identification and an emergency access procedure are required. Automatic logoff and the encryption and decryption  are addressable. | 45 CFR 164.312(a)(2) | [eCFR 164.312](https://www.ecfr.gov/current/title-45/section-164.312) | 2026-12-31 | confirmed |
| H15 | Systems that contain or use the information have mechanisms that record and examine activity. | 45 CFR 164.312(b) | [eCFR 164.312](https://www.ecfr.gov/current/title-45/section-164.312) | 2026-12-31 | confirmed |
| H16 | The person or entity that asks for access is authenticated. | 45 CFR 164.312(d) | [eCFR 164.312](https://www.ecfr.gov/current/title-45/section-164.312) | 2026-12-31 | confirmed |
| H17 | Transmission security is a standard. Its two specifications, integrity controls and encryption, are addressable. | 45 CFR 164.312(e) | [eCFR 164.312](https://www.ecfr.gov/current/title-45/section-164.312) | 2026-12-31 | confirmed |
| H18 | Disposal of the information and its removal from media before re-use are required. | 45 CFR 164.310(d)(2)(i) and (ii) | [eCFR 164.310](https://www.ecfr.gov/current/title-45/section-164.310) | 2026-12-31 | confirmed |
| H19 | The contract with a business associate says that it complies with the Security Rule, binds its subcontractors in the same way, and reports security incidents, breaches included. | 45 CFR 164.314(a)(2)(i) | [eCFR 164.314](https://www.ecfr.gov/current/title-45/section-164.314) | 2026-12-31 | confirmed |
| H20 | The documentation is kept for 6 years from its creation or from the last day it was in effect, whichever is later. | 45 CFR 164.316(b)(2)(i) | [eCFR 164.316](https://www.ecfr.gov/current/title-45/section-164.316) | 2026-12-31 | confirmed |

### Privacy Rule (Part 164, Subpart E), as in force on 2026-12-28

| Id | Statement | Place | Source | Read | Second reading |
|---|---|---|---|---|---|
| H21 | Protected health information is used or disclosed only as the rule permits or requires. | 45 CFR 164.502(a) | [eCFR 164.502](https://www.ecfr.gov/current/title-45/section-164.502) | 2026-12-31 | confirmed |
| H22 | Reasonable efforts limit a use, disclosure or request to the minimum necessary. Six cases are left out, among them disclosures to a provider for treatment and disclosures to the individual. | 45 CFR 164.502(b) | [eCFR 164.502](https://www.ecfr.gov/current/title-45/section-164.502) | 2026-12-31 | confirmed |
| H23 | A covered entity may let a business associate handle the information once it has satisfactory assurance, documented in a written contract or other arrangement. The same holds between a business associate and its subcontractor. | 45 CFR 164.502(e) | [eCFR 164.502](https://www.ecfr.gov/current/title-45/section-164.502) | 2026-12-31 | confirmed |
| H24 | The contract fixes the permitted uses, and has the business associate, among other things, use safeguards, report what the contract does not allow, support access, amendment and accounting, and return or destroy the information at the end where feasible. | 45 CFR 164.504(e)(2) | [eCFR 164.504](https://www.ecfr.gov/current/title-45/section-164.504) | 2026-12-31 | confirmed |
| H25 | Information counts as de-identified in one of two ways: a determination by a qualified expert, or the removal of a list of identifiers together with no actual knowledge that the person could still be identified. | 45 CFR 164.514(b) | [eCFR 164.514](https://www.ecfr.gov/current/title-45/section-164.514) | 2026-12-31 | confirmed |
| H26 | A person has a right of access to the information in a designated record set. The covered entity acts within 30 days of the request and may extend once, by no more than 30 days. | 45 CFR 164.524(a), (b)(2) | [eCFR 164.524](https://www.ecfr.gov/current/title-45/section-164.524) | 2026-12-31 | confirmed |
| H27 | A person may ask for an amendment. The covered entity acts within 60 days and may extend once, by no more than 30 days. | 45 CFR 164.526(b)(2) | [eCFR 164.526](https://www.ecfr.gov/current/title-45/section-164.526) | 2026-12-31 | confirmed |
| H28 | A person may ask for an accounting of disclosures in the six years before the request, with exceptions that include treatment, payment and health care operations. | 45 CFR 164.528(a) | [eCFR 164.528](https://www.ecfr.gov/current/title-45/section-164.528) | 2026-12-31 | confirmed |
| H29 | A covered entity designates a privacy official and a contact, trains its workforce and documents the training. | 45 CFR 164.530(a), (b) | [eCFR 164.530](https://www.ecfr.gov/current/title-45/section-164.530) | 2026-12-31 | confirmed |
| H30 | Privacy documentation is kept for six years from its creation or from the last day it was in effect, whichever is later. | 45 CFR 164.530(j)(2) | [eCFR 164.530](https://www.ecfr.gov/current/title-45/section-164.530) | 2026-12-31 | confirmed |

### Breach Notification Rule (Part 164, Subpart D)

| Id | Statement | Place | Source | Read | Second reading |
|---|---|---|---|---|---|
| H31 | An acquisition, access, use or disclosure the Privacy Rule does not permit is presumed to be a breach, unless a risk assessment of at least four named factors shows a low probability that the information was compromised. Three exclusions apply. | 45 CFR 164.402, "Breach" | [eCFR 164.402](https://www.ecfr.gov/current/title-45/section-164.402) | 2026-12-31 | confirmed, wording corrected after it |
| H32 | The affected persons are told without unreasonable delay and at most 60 calendar days after discovery. If a law enforcement official states that a notice would impede a criminal investigation or damage national security, it waits: for the time a written statement gives, or at most 30 days after an oral one, which is documented. | 45 CFR 164.404(b), 164.412 | [eCFR 164.404](https://www.ecfr.gov/current/title-45/section-164.404) | 2026-12-31 | confirmed, wording corrected after it |
| H33 | A breach counts as discovered on the first day it is known, or would have been known with reasonable diligence. | 45 CFR 164.404(a)(2) | [eCFR 164.404](https://www.ecfr.gov/current/title-45/section-164.404) | 2026-12-31 | confirmed |
| H34 | Prominent media are told when more than 500 residents of a State or jurisdiction are involved, within the same limit and with the same exception. | 45 CFR 164.406, 164.412 | [eCFR 164.406](https://www.ecfr.gov/current/title-45/section-164.406) | 2026-12-31 | confirmed, wording corrected after it |
| H35 | The Secretary is told at the same time as the persons when 500 or more individuals are involved. Smaller breaches are logged and reported within 60 days after the end of the calendar year. | 45 CFR 164.408 | [eCFR 164.408](https://www.ecfr.gov/current/title-45/section-164.408) | 2026-12-31 | confirmed |
| H36 | A business associate tells the covered entity without unreasonable delay and at most 60 calendar days after discovery, with the same exception. | 45 CFR 164.410, 164.412 | [eCFR 164.410](https://www.ecfr.gov/current/title-45/section-164.410) | 2026-12-31 | confirmed, wording corrected after it |
| H37 | The burden of showing that every notification was made, or that there was no breach, lies with the covered entity or business associate. | 45 CFR 164.414(b) | [eCFR 164.414](https://www.ecfr.gov/current/title-45/section-164.414) | 2026-12-31 | confirmed |
| H38 | The duty to notify concerns unsecured information. HHS guidance, as reissued in August 2009, names encryption and destruction as the two ways to secure it. It points to NIST SP 800-111 for data at rest; to NIST SP 800-52, 800-77 or 800-113, or others validated under FIPS 140-2, for data in motion; and to NIST SP 800-88 for clearing media. The tools that decrypt are kept apart from the data. Redaction does not count as destruction. | 45 CFR 164.402; 74 FR 42740, at 42742 and 42743 | [eCFR 164.402](https://www.ecfr.gov/current/title-45/section-164.402), [74 FR 42740](https://www.govinfo.gov/content/pkg/FR-2009-08-24/html/E9-20169.htm) | 2026-12-31 | confirmed, wording corrected after it |

### Enforcement

| Id | Statement | Place | Source | Read | Second reading |
|---|---|---|---|---|---|
| H39 | The amounts in 45 CFR 160.404 are not the current ones. They are adjusted every year and published in 45 CFR Part 102. | 45 CFR 160.404(a) | [eCFR 160.404](https://www.ecfr.gov/current/title-45/section-160.404) | 2026-12-31 | confirmed |
| H40 | In the table last amended on 2026-01-28, the four levels run from a minimum of 145 dollars per violation (no knowledge) to a minimum of 73,011 dollars (willful neglect, not corrected). The calendar-year cap printed for each level is 2,190,294 dollars. | 45 CFR 102.3, Table 1, rows for 160.404(b)(2); 91 FR 3666 | [eCFR 102.3](https://www.ecfr.gov/current/title-45/section-102.3) | 2026-12-31 | confirmed |
| H41 | Since 2019 HHS has said that it applies lower yearly caps at three of the four levels, until further notice. Before inflation they are 25,000, 100,000 and 250,000 dollars, with 1,500,000 for the fourth. The notice creates no legal rights. | 84 FR 18151, at 18153 | [84 FR 18151](https://www.federalregister.gov/documents/2019/04/30/2019-08530/notification-of-enforcement-discretion-regarding-hipaa-civil-money-penalties) | 2026-12-31 | confirmed |
| H42 | The Secretary may start an action for a penalty within 6 years of the violation. | 45 CFR 160.414 | [eCFR 160.414](https://www.ecfr.gov/current/title-45/section-160.414) | 2026-12-31 | confirmed |

### What is changing

| Id | Statement | Place | Source | Read | Second reading |
|---|---|---|---|---|---|
| H43 | HHS published a final rule on 2026-11-19 that changes the Privacy Rule. It takes effect on 2027-01-19, and compliance is due by 2027-07-19. | 91 FR 74848, "Dates" | [91 FR 74848](https://www.federalregister.gov/documents/2026/11/19/2026-23429/hipaa-privacy-rule-changes-to-support-coordinated-care-and-individual-engagement-and-reduce) | 2026-12-31 | confirmed |
| H44 | It shortens the time to act on a request for access from 30 days to 15 calendar days. The single extension of at most 30 calendar days stays. | 91 FR 74848, new 45 CFR 164.524(b)(2) | [91 FR 74848](https://www.federalregister.gov/documents/2026/11/19/2026-23429/hipaa-privacy-rule-changes-to-support-coordinated-care-and-individual-engagement-and-reduce) | 2026-12-31 | confirmed |
| H45 | It limits the right to have a copy sent to another person to electronic copies in an electronic health record. | 91 FR 74848, new 45 CFR 164.524(d) | [91 FR 74848](https://www.federalregister.gov/documents/2026/11/19/2026-23429/hipaa-privacy-rule-changes-to-support-coordinated-care-and-individual-engagement-and-reduce) | 2026-12-31 | confirmed |
| H46 | It forbids a fee when a person inspects the information, or gets at electronic information by an internet-based method such as a personal health application. | 91 FR 74848, new 45 CFR 164.524(c)(4)(ii) | [91 FR 74848](https://www.federalregister.gov/documents/2026/11/19/2026-23429/hipaa-privacy-rule-changes-to-support-coordinated-care-and-individual-engagement-and-reduce) | 2026-12-31 | confirmed |
| H47 | A covered entity that charges for copies posts a fee schedule on its website, if it has one. | 91 FR 74848, new 45 CFR 164.525 | [91 FR 74848](https://www.federalregister.gov/documents/2026/11/19/2026-23429/hipaa-privacy-rule-changes-to-support-coordinated-care-and-individual-engagement-and-reduce) | 2026-12-31 | confirmed |
| H48 | It forbids unreasonable measures to verify the identity of a person who exercises a right. | 91 FR 74848, new 45 CFR 164.514(h)(2)(v) | [91 FR 74848](https://www.federalregister.gov/documents/2026/11/19/2026-23429/hipaa-privacy-rule-changes-to-support-coordinated-care-and-individual-engagement-and-reduce) | 2026-12-31 | confirmed |
| H49 | A business associate contract in place before 2026-11-19 that complied on that date is deemed compliant until 2028-01-18 at the latest, if it is not renewed or modified from 2027-01-19 until 2027-07-19. | 91 FR 74848, new 45 CFR 164.532(e) | [91 FR 74848](https://www.federalregister.gov/documents/2026/11/19/2026-23429/hipaa-privacy-rule-changes-to-support-coordinated-care-and-individual-engagement-and-reduce) | 2026-12-31 | confirmed |
| H50 | Most of the 2024 rule on reproductive health care was vacated by a federal court on 2025-06-18, and HHS says that it is not enforcing the vacated provisions. The changes to the notice of privacy practices in 164.520 stand, except (b)(1)(ii)(F), (G) and (H). The eCFR still printed 45 CFR 164.509 on 2026-12-30. | 91 FR 74848, at 74860 and 74861, notes 145 and 146; *Purl v. HHS*, document 110, pages 63 and 64; 45 CFR 164.509 | [judgment](https://www.govinfo.gov/content/pkg/USCOURTS-txnd-2_24-cv-00228/pdf/USCOURTS-txnd-2_24-cv-00228-2.pdf), [eCFR 164.509](https://www.ecfr.gov/current/title-45/section-164.509), [91 FR 74848](https://www.federalregister.gov/documents/2026/11/19/2026-23429/hipaa-privacy-rule-changes-to-support-coordinated-care-and-individual-engagement-and-reduce) | 2026-12-31 | confirmed, wording corrected after it |
| H51 | HHS proposed on 2025-01-06 to change the Security Rule. Among other things the proposal removes the distinction between required and addressable. The Federal Register listed no final rule for it on 2026-12-31. | 90 FR 898, preamble on proposed 45 CFR 164.306(c); Federal Register search on 45 CFR Part 164 | [90 FR 898](https://www.federalregister.gov/documents/2025/01/06/2024-30983/hipaa-security-rule-to-strengthen-the-cybersecurity-of-electronic-protected-health-information) | 2026-12-31 | confirmed |

## What this means for the three controls that exist

`plugins/emberdoor-legal/packs/north-america.json` has `na-hipaa-security-rule`, `na-hipaa-privacy-baa` and
`na-hipaa-breach-notification`. Compared with the statements above:

1. **They reach too many projects.** They apply when the market is the US and the project has health data or
   is in the health sector. The rules reach covered entities and business associates (H01 to H03). A
   wellness application that works for neither gets the three controls all the same. The profile has no
   fact for "covered entity" or "business associate".
2. **Their texts agree with what was read.** The limits in the evidence hints of the breach control match
   H32, H34 and H35. No difference was found in the other two, which state no time limit.
3. **The time to answer a request for access changes in 2027** (H43 and H44). A pack has to hold both limits
   with their dates, or name none.
4. **Encryption is addressable today, not required** (H14 and H17). The hint of the security control already
   asks for the documented decision where it is not applied, which is right under the present text.

## Vacated text that the eCFR still prints

From the judgment and the amending instructions (89 FR 33062 to 33066). A pack must not use these, and for the
changed wordings the text before 2024 is the one to use. That text was not read here.

| Section | Vacated |
|---|---|
| 160.103 | the 2024 wording of "Person"; the definitions of "Public health" and "Reproductive health care" |
| 164.502 | the 2024 wording of (a)(1)(vi) and (g)(5); (a)(5)(iii) |
| 164.509 | the whole section |
| 164.512 | the 2024 wording of the introduction, of the heading of (c) and of (f)(1)(ii)(C); (c)(3) |
| 164.520 | (b)(1)(ii)(F), (G) and (H) only |
| 164.535 | the whole section |

## Questions a practitioner has to answer

- Which facts tell a covered entity from a business associate, in words a project team can answer?
- Which State laws are more stringent and matter first (H06)?
- Does HHS still apply the lower yearly caps of its 2019 notice (H41)? No later document was looked for.

## Next step

A person who practises US health law answers the questions above. Then the statements can become data in a pack,
with both limits of H26 and H44 and their dates. The value of a statement is read again on that day.
