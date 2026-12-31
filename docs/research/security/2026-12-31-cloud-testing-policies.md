# What the cloud providers allow in a security test

Read on 2026-12-31, for the cloud phase of a security test (ROADMAP M36). The pages were read by an agent, not by a lawyer, and
each can change without notice: open it again before a test. `plugins/emberdoor-security/data/provider-testing-rules.json` holds the
same points for the program.

The owner's permission and the provider's rules are two different things. A test needs both, and neither replaces the other.

## Amazon Web Services

Source: [Penetration Testing](https://aws.amazon.com/security/penetration-testing/).

- No approval is needed for a test of the customer's own resources in the services on the page's list "Permitted Services" (among them EC2,
  RDS, CloudFront, Aurora, API Gateway, Lambda, Lightsail, Elastic Beanstalk, ECS, Fargate and OpenSearch Service). For a service not on
  the list, the customer asks AWS Support or its account representative.
- AWS's own infrastructure and services may not be tested.
- Forbidden: denial of service, real or simulated, and flooding of ports, protocols or requests; zone walking, hijacking and pharming
  through Route 53; takeover of an S3 bucket or of a subdomain. A simulation of a distributed denial of service has a policy of its own.
- A form ("Simulated Events") is needed for covert red-team exercises, for hosting command and control, and for simulated phishing, malware tests
  and iPerf. The page asks for it at least two weeks before the start.
- A defect of AWS itself is reported to AWS Security within 24 hours of the end of the test.

## Microsoft Azure and the other online services of Microsoft

Sources: [Microsoft Security Testing Rules of Engagement](https://www.microsoft.com/en-us/msrc/pentest-rules-of-engagement), the text that
decides, and [Penetration testing](https://learn.microsoft.com/en-us/azure/security/fundamentals/pen-testing), the summary for Azure.

- No approval and no notice are needed for Azure resources one owns. A third party needs the written authorisation of the owner of the resources.
- The summary says that the process without approval is for Azure only, not for the other cloud services of Microsoft. The rules themselves speak of all
  "Microsoft Online Assets", and leave out LinkedIn, GitHub and Activision Blizzard, which have rules of their own.
- Forbidden: denial of service of any kind; automated tests with excessive traffic; credentials that are not one's own, also leaked ones; storage
  accounts and tenants one does not own; phishing of Microsoft's employees, or of anybody through its services.
- **After a defect in Microsoft's services is found, the test stops.** Listing internal networks, extracting secrets, running more code and moving
  to other systems are forbidden. This limits a post-exploitation phase.
- Microsoft may interrupt a test, also a valid one. If data of somebody else are met: stop, tell MSRC, delete them.
- The first request for the rules page answered 403, a second one 200. The page shows no date.

## Google Cloud

Sources: [Cloud Security FAQ](https://support.google.com/cloud/answer/6262505) and the
[Acceptable Use Policy](https://cloud.google.com/terms/aup), last modified on 2026-10-12.

- Google need not be told about a test of one's own projects.
- The test must touch only those projects, and respect the Acceptable Use Policy and the Terms of Service.
- The policy forbids disrupting the services for others, gaining access without authorisation, and testing the services themselves to find
  their limits or defects "except as expressly permitted in the Agreement". A defect found is reported to the Vulnerability Reward Program.

## What was not examined

Other providers (Oracle, IBM, Alibaba, OVHcloud, Hetzner and the rest); the AWS policies on stress tests and on simulated denial of service; the
contract of any customer, which can say more or less than these pages. For these the check answers 2 and asks for the provider's own rules.
