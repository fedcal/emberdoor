# US healthcare rules (HIPAA): a research brief

**Status on 2026-12-31: draft, not verified.** Every one of the 51 statements below was taken from the
official text by software. No statement may become data in a pack until `evidence-verifier` has read it
at its source (ROADMAP M133, decision D85). Until a US pack exists, Emberdoor does not cover US
healthcare rules. This brief is not legal advice.

## What was read

| Source | Text | Read |
|---|---|---|
| eCFR, 45 CFR Parts 160, 162 and 164, and 45 CFR 102.3 | as of 2026-12-28, from the versioner of ecfr.gov, for example [Part 164](https://www.ecfr.gov/api/versioner/v1/full/2026-12-28/title-45.xml?part=164) | 2026-12-31 |
| HHS documents in the Federal Register: 91 FR 74848, 90 FR 898, 84 FR 18151, 74 FR 19006 | full text from federalregister.gov, read in the parts cited | 2026-12-31 |

Not read:

- **The pages of hhs.gov.** Both that were tried,
  [HIPAA for professionals](https://www.hhs.gov/hipaa/for-professionals/index.html) and
  [the Security Rule](https://www.hhs.gov/hipaa/for-professionals/security/index.html), answered HTTP 403
  on 2026-12-08 and again on 2026-12-31. HHS guidance and questions and answers published only there are
  missing from this brief.
- The statutes (HIPAA, the HITECH Act), any State law, 42 CFR Part 2 on substance use records, and any
  court decision. A decision is mentioned only as HHS describes it.
- The NIST publications that HHS names, and the August 2009 rule (74 FR 42740), which may have updated the
  guidance of H38.
- Part 162 beyond its applicability: the transaction standards and code sets are not described here.

The links go to the current eCFR text, for a person. The version read is the one of 2026-12-28. The site sends
automated requests for those pages elsewhere (HTTP 302), so a check by software uses the versioner address above.

## Statements

The wording is ours. The place says where the official text is.

### Who the rules reach

| Id | Statement | Place | Source | Read | Verified |
|---|---|---|---|---|---|
| H01 | The rules apply to health plans, to health care clearinghouses, and to health care providers that send health information electronically in connection with a transaction the rules cover. The rules call them covered entities. | 45 CFR 160.102(a), 160.103 | [eCFR 160.102](https://www.ecfr.gov/current/title-45/section-160.102), [eCFR 160.103](https://www.ecfr.gov/current/title-45/section-160.103) | 2026-12-31 | not verified |
| H02 | Where a provision says so, the rules also apply to business associates. | 45 CFR 160.102(b), 164.104(b) | [eCFR 160.102](https://www.ecfr.gov/current/title-45/section-160.102), [eCFR 164.104](https://www.ecfr.gov/current/title-45/section-164.104) | 2026-12-31 | not verified |
| H03 | A business associate creates, receives, maintains or transmits protected health information for a covered entity, or provides it with certain services that involve such information. A subcontractor that does this for a business associate is one too. | 45 CFR 160.103, "Business associate", (1) and (3)(iii) | [eCFR 160.103](https://www.ecfr.gov/current/title-45/section-160.103) | 2026-12-31 | not verified |
| H04 | A person that offers a personal health record to individuals on behalf of a covered entity is a business associate. | 45 CFR 160.103, "Business associate", (3)(ii) | [eCFR 160.103](https://www.ecfr.gov/current/title-45/section-160.103) | 2026-12-31 | not verified |
| H05 | Protected health information is individually identifiable health information in any medium. It leaves out certain education records, employment records a covered entity holds as an employer, and records of a person deceased for more than 50 years. | 45 CFR 160.103, "Protected health information" | [eCFR 160.103](https://www.ecfr.gov/current/title-45/section-160.103) | 2026-12-31 | not verified |
| H06 | A State law that is contrary to the rules is preempted, with exceptions. One is a State privacy law more stringent than the Privacy Rule. | 45 CFR 160.203 | [eCFR 160.203](https://www.ecfr.gov/current/title-45/section-160.203) | 2026-12-31 | not verified |

### Security Rule (Part 164, Subpart C)

| Id | Statement | Place | Source | Read | Verified |
|---|---|---|---|---|---|
| H07 | A covered entity or business associate ensures the confidentiality, integrity and availability of all the electronic protected health information it creates, receives, maintains or transmits. | 45 CFR 164.306(a)(1) | [eCFR 164.306](https://www.ecfr.gov/current/title-45/section-164.306) | 2026-12-31 | not verified |
| H08 | An implementation specification is either required or addressable. An addressable one is assessed. If it is not reasonable and appropriate, the reason is documented, and an equivalent measure is put in place where that is reasonable and appropriate. | 45 CFR 164.306(d) | [eCFR 164.306](https://www.ecfr.gov/current/title-45/section-164.306) | 2026-12-31 | not verified |
| H09 | Required among the administrative safeguards: a risk analysis, risk management, a sanction policy and a review of system activity. | 45 CFR 164.308(a)(1)(ii) | [eCFR 164.308](https://www.ecfr.gov/current/title-45/section-164.308) | 2026-12-31 | not verified |
| H10 | One security official is identified. | 45 CFR 164.308(a)(2) | [eCFR 164.308](https://www.ecfr.gov/current/title-45/section-164.308) | 2026-12-31 | not verified |
| H11 | Security incidents are answered and documented (required). | 45 CFR 164.308(a)(6)(ii) | [eCFR 164.308](https://www.ecfr.gov/current/title-45/section-164.308) | 2026-12-31 | not verified |
| H12 | A data backup plan, a disaster recovery plan and an emergency mode operation plan are required. Testing the plans is addressable. | 45 CFR 164.308(a)(7)(ii) | [eCFR 164.308](https://www.ecfr.gov/current/title-45/section-164.308) | 2026-12-31 | not verified |
| H13 | The safeguards are evaluated periodically, and after environmental or operational changes that affect security. | 45 CFR 164.308(a)(8) | [eCFR 164.308](https://www.ecfr.gov/current/title-45/section-164.308) | 2026-12-31 | not verified |
| H14 | Unique user identification and an emergency access procedure are required. Automatic logoff and the encryption and decryption  are addressable. | 45 CFR 164.312(a)(2) | [eCFR 164.312](https://www.ecfr.gov/current/title-45/section-164.312) | 2026-12-31 | not verified |
| H15 | Systems that contain or use the information have mechanisms that record and examine activity. | 45 CFR 164.312(b) | [eCFR 164.312](https://www.ecfr.gov/current/title-45/section-164.312) | 2026-12-31 | not verified |
| H16 | The person or entity that asks for access is authenticated. | 45 CFR 164.312(d) | [eCFR 164.312](https://www.ecfr.gov/current/title-45/section-164.312) | 2026-12-31 | not verified |
| H17 | Transmission security is a standard. Its two specifications, integrity controls and encryption, are addressable. | 45 CFR 164.312(e) | [eCFR 164.312](https://www.ecfr.gov/current/title-45/section-164.312) | 2026-12-31 | not verified |
| H18 | Disposal of the information and its removal from media before re-use are required. | 45 CFR 164.310(d)(2)(i) and (ii) | [eCFR 164.310](https://www.ecfr.gov/current/title-45/section-164.310) | 2026-12-31 | not verified |
| H19 | The contract with a business associate says that it complies with the Security Rule, binds its subcontractors in the same way, and reports security incidents, breaches included. | 45 CFR 164.314(a)(2)(i) | [eCFR 164.314](https://www.ecfr.gov/current/title-45/section-164.314) | 2026-12-31 | not verified |
| H20 | The documentation is kept for 6 years from its creation or from the last day it was in effect, whichever is later. | 45 CFR 164.316(b)(2)(i) | [eCFR 164.316](https://www.ecfr.gov/current/title-45/section-164.316) | 2026-12-31 | not verified |

### Privacy Rule (Part 164, Subpart E), as in force on 2026-12-28

| Id | Statement | Place | Source | Read | Verified |
|---|---|---|---|---|---|
| H21 | Protected health information is used or disclosed only as the rule permits or requires. | 45 CFR 164.502(a) | [eCFR 164.502](https://www.ecfr.gov/current/title-45/section-164.502) | 2026-12-31 | not verified |
| H22 | Reasonable efforts limit a use, disclosure or request to the minimum necessary. Six cases are left out, among them disclosures to a provider for treatment and disclosures to the individual. | 45 CFR 164.502(b) | [eCFR 164.502](https://www.ecfr.gov/current/title-45/section-164.502) | 2026-12-31 | not verified |
| H23 | A covered entity may let a business associate handle the information once it has satisfactory assurance, documented in a written contract or other arrangement. The same holds between a business associate and its subcontractor. | 45 CFR 164.502(e) | [eCFR 164.502](https://www.ecfr.gov/current/title-45/section-164.502) | 2026-12-31 | not verified |
| H24 | The contract fixes the permitted uses, and has the business associate, among other things, use safeguards, report what the contract does not allow, support access, amendment and accounting, and return or destroy the information at the end where feasible. | 45 CFR 164.504(e)(2) | [eCFR 164.504](https://www.ecfr.gov/current/title-45/section-164.504) | 2026-12-31 | not verified |
| H25 | Information counts as de-identified in one of two ways: a determination by a qualified expert, or the removal of a list of identifiers together with no actual knowledge that the person could still be identified. | 45 CFR 164.514(b) | [eCFR 164.514](https://www.ecfr.gov/current/title-45/section-164.514) | 2026-12-31 | not verified |
| H26 | A person has a right of access to the information in a designated record set. The covered entity acts within 30 days of the request and may extend once, by no more than 30 days. | 45 CFR 164.524(a), (b)(2) | [eCFR 164.524](https://www.ecfr.gov/current/title-45/section-164.524) | 2026-12-31 | not verified |
| H27 | A person may ask for an amendment. The covered entity acts within 60 days and may extend once, by no more than 30 days. | 45 CFR 164.526(b)(2) | [eCFR 164.526](https://www.ecfr.gov/current/title-45/section-164.526) | 2026-12-31 | not verified |
| H28 | A person may ask for an accounting of disclosures in the six years before the request, with exceptions that include treatment, payment and health care operations. | 45 CFR 164.528(a) | [eCFR 164.528](https://www.ecfr.gov/current/title-45/section-164.528) | 2026-12-31 | not verified |
| H29 | A covered entity designates a privacy official and a contact, trains its workforce and documents the training. | 45 CFR 164.530(a), (b) | [eCFR 164.530](https://www.ecfr.gov/current/title-45/section-164.530) | 2026-12-31 | not verified |
| H30 | Privacy documentation is kept for six years from its creation or from the last day it was in effect, whichever is later. | 45 CFR 164.530(j)(2) | [eCFR 164.530](https://www.ecfr.gov/current/title-45/section-164.530) | 2026-12-31 | not verified |

### Breach Notification Rule (Part 164, Subpart D)

| Id | Statement | Place | Source | Read | Verified |
|---|---|---|---|---|---|
| H31 | A use or disclosure the Privacy Rule does not permit is presumed to be a breach, unless a risk assessment of at least four named factors shows a low probability that the information was compromised. Three exclusions apply. | 45 CFR 164.402, "Breach" | [eCFR 164.402](https://www.ecfr.gov/current/title-45/section-164.402) | 2026-12-31 | not verified |
| H32 | The affected persons are told without unreasonable delay and at most 60 calendar days after discovery. | 45 CFR 164.404(b) | [eCFR 164.404](https://www.ecfr.gov/current/title-45/section-164.404) | 2026-12-31 | not verified |
| H33 | A breach counts as discovered on the first day it is known, or would have been known with reasonable diligence. | 45 CFR 164.404(a)(2) | [eCFR 164.404](https://www.ecfr.gov/current/title-45/section-164.404) | 2026-12-31 | not verified |
| H34 | Prominent media are told when more than 500 residents of a State or jurisdiction are involved, within the same limit. | 45 CFR 164.406 | [eCFR 164.406](https://www.ecfr.gov/current/title-45/section-164.406) | 2026-12-31 | not verified |
| H35 | The Secretary is told at the same time as the persons when 500 or more individuals are involved. Smaller breaches are logged and reported within 60 days after the end of the calendar year. | 45 CFR 164.408 | [eCFR 164.408](https://www.ecfr.gov/current/title-45/section-164.408) | 2026-12-31 | not verified |
| H36 | A business associate tells the covered entity without unreasonable delay and at most 60 calendar days after discovery. | 45 CFR 164.410 | [eCFR 164.410](https://www.ecfr.gov/current/title-45/section-164.410) | 2026-12-31 | not verified |
| H37 | The burden of showing that every notification was made, or that there was no breach, lies with the covered entity or business associate. | 45 CFR 164.414(b) | [eCFR 164.414](https://www.ecfr.gov/current/title-45/section-164.414) | 2026-12-31 | not verified |
| H38 | The duty to notify concerns unsecured information. HHS guidance of 2009 names encryption and destruction as the two ways to secure it, and points to NIST SP 800-111 for data at rest, FIPS 140-2 for data in motion and NIST SP 800-88 for clearing media. | 45 CFR 164.402; 74 FR 19006, at 19009 and 19010 | [eCFR 164.402](https://www.ecfr.gov/current/title-45/section-164.402), [74 FR 19006](https://www.federalregister.gov/documents/2009/04/27/E9-9512/guidance-specifying-the-technologies-and-methodologies-that-render-protected-health-information) | 2026-12-31 | not verified |

### Enforcement

| Id | Statement | Place | Source | Read | Verified |
|---|---|---|---|---|---|
| H39 | The amounts in 45 CFR 160.404 are not the current ones. They are adjusted every year and published in 45 CFR Part 102. | 45 CFR 160.404(a) | [eCFR 160.404](https://www.ecfr.gov/current/title-45/section-160.404) | 2026-12-31 | not verified |
| H40 | In the table last amended on 2026-01-28, the four levels run from a minimum of 145 dollars per violation (no knowledge) to a minimum of 73,011 dollars (willful neglect, not corrected). The calendar-year cap printed for each level is 2,190,294 dollars. | 45 CFR 102.3, Table 1, rows for 160.404(b)(2); 91 FR 3666 | [eCFR 102.3](https://www.ecfr.gov/current/title-45/section-102.3) | 2026-12-31 | not verified |
| H41 | Since 2019 HHS has said that it applies lower yearly caps at three of the four levels, until further notice. Before inflation they are 25,000, 100,000 and 250,000 dollars, with 1,500,000 for the fourth. The notice creates no legal rights. | 84 FR 18151, at 18153 | [84 FR 18151](https://www.federalregister.gov/documents/2019/04/30/2019-08530/notification-of-enforcement-discretion-regarding-hipaa-civil-money-penalties) | 2026-12-31 | not verified |
| H42 | The Secretary may start an action for a penalty within 6 years of the violation. | 45 CFR 160.414 | [eCFR 160.414](https://www.ecfr.gov/current/title-45/section-160.414) | 2026-12-31 | not verified |

### What is changing

| Id | Statement | Place | Source | Read | Verified |
|---|---|---|---|---|---|
| H43 | HHS published a final rule on 2026-11-19 that changes the Privacy Rule. It takes effect on 2027-01-19, and compliance is due by 2027-07-19. | 91 FR 74848, "Dates" | [91 FR 74848](https://www.federalregister.gov/documents/2026/11/19/2026-23429/hipaa-privacy-rule-changes-to-support-coordinated-care-and-individual-engagement-and-reduce) | 2026-12-31 | not verified |
| H44 | It shortens the time to act on a request for access from 30 days to 15 calendar days. The single extension of at most 30 calendar days stays. | 91 FR 74848, new 45 CFR 164.524(b)(2) | [91 FR 74848](https://www.federalregister.gov/documents/2026/11/19/2026-23429/hipaa-privacy-rule-changes-to-support-coordinated-care-and-individual-engagement-and-reduce) | 2026-12-31 | not verified |
| H45 | It limits the right to have a copy sent to another person to electronic copies in an electronic health record. | 91 FR 74848, new 45 CFR 164.524(d) | [91 FR 74848](https://www.federalregister.gov/documents/2026/11/19/2026-23429/hipaa-privacy-rule-changes-to-support-coordinated-care-and-individual-engagement-and-reduce) | 2026-12-31 | not verified |
| H46 | It forbids a fee when a person inspects the information, or gets at electronic information by an internet-based method such as a personal health application. | 91 FR 74848, new 45 CFR 164.524(c)(4)(ii) | [91 FR 74848](https://www.federalregister.gov/documents/2026/11/19/2026-23429/hipaa-privacy-rule-changes-to-support-coordinated-care-and-individual-engagement-and-reduce) | 2026-12-31 | not verified |
| H47 | A covered entity that charges for copies posts a fee schedule on its website, if it has one. | 91 FR 74848, new 45 CFR 164.525 | [91 FR 74848](https://www.federalregister.gov/documents/2026/11/19/2026-23429/hipaa-privacy-rule-changes-to-support-coordinated-care-and-individual-engagement-and-reduce) | 2026-12-31 | not verified |
| H48 | It forbids unreasonable measures to verify the identity of a person who exercises a right. | 91 FR 74848, new 45 CFR 164.514(h)(2)(v) | [91 FR 74848](https://www.federalregister.gov/documents/2026/11/19/2026-23429/hipaa-privacy-rule-changes-to-support-coordinated-care-and-individual-engagement-and-reduce) | 2026-12-31 | not verified |
| H49 | A business associate contract in place before 2026-11-19 that complied on that date is deemed compliant until 2028-01-18 at the latest, if it is not renewed or modified from 2027-01-19 until 2027-07-19. | 91 FR 74848, new 45 CFR 164.532(e) | [91 FR 74848](https://www.federalregister.gov/documents/2026/11/19/2026-23429/hipaa-privacy-rule-changes-to-support-coordinated-care-and-individual-engagement-and-reduce) | 2026-12-31 | not verified |
| H50 | Most of the 2024 rule on reproductive health care was vacated by a federal court on 2025-06-18, and HHS says that it is not enforcing the vacated provisions. The eCFR still printed 45 CFR 164.509 on 2026-12-28. | 91 FR 74848, at 74860 and 74861, notes 145 and 146; 45 CFR 164.509 | [eCFR 164.509](https://www.ecfr.gov/current/title-45/section-164.509), [91 FR 74848](https://www.federalregister.gov/documents/2026/11/19/2026-23429/hipaa-privacy-rule-changes-to-support-coordinated-care-and-individual-engagement-and-reduce) | 2026-12-31 | not verified |
| H51 | HHS proposed on 2025-01-06 to change the Security Rule. Among other things the proposal removes the distinction between required and addressable. The Federal Register listed no final rule for it on 2026-12-31. | 90 FR 898, preamble on proposed 45 CFR 164.306(c); Federal Register search on 45 CFR Part 164 | [90 FR 898](https://www.federalregister.gov/documents/2025/01/06/2024-30983/hipaa-security-rule-to-strengthen-the-cybersecurity-of-electronic-protected-health-information) | 2026-12-31 | not verified |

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

## Questions a practitioner has to answer

- Which facts tell a covered entity from a business associate, in words a project team can answer?
- Which State laws are more stringent and matter first (H06)?
- Does HHS still apply the lower yearly caps of its 2019 notice (H41)? No later document was looked for.
- Which provisions printed in the eCFR are among those vacated in 2025 (H50)?

## Next step

`evidence-verifier` reads the statements at the source and records an answer for each. Only then does a
statement change its last column, and only then can a US pack be written.
