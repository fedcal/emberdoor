---
name: check-cloud-and-cryptography
description: Compare a saved infrastructure plan or a saved cloud export with the settings the owner forbids, and list every place where source or configuration names an algorithm, a key length or a protocol version. Use for a cloud posture review, before applying a plan, or when somebody asks which cryptography a project uses. It reads files only, never an account.
allowed-tools: Read Grep Glob Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *)
user-invocable: true
model: sonnet
effort: low
metadata:
  emberdoor.vertical: security
  emberdoor.io: "saved plan or export, source tree -> forbidden settings, inventory of cryptography, exit codes"
license: Apache-2.0
---

# Cloud settings and cryptography, against the owner's own rules

Neither check has rules of its own. The user decides what is forbidden and what is allowed. Suggest rows, each with its reason, and
write only those the user agrees with.

## A saved plan or export

The user saves the file: `terraform show -json <plan>`, or a list printed as JSON by the command line of the provider. Such a file can
hold secrets: it stays out of git, and you do not open it to read values aloud. Rules go in the register `cloud-policy`
(`emberdoor.mjs register example cloud-policy`). One intent often needs several rows: the same opening as IPv6 (`::/0`), as "every protocol", and as a
separate resource type such as `aws_vpc_security_group_ingress_rule`. Look in the file for the types it uses, and ask about each.

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/cloud-posture.mjs" --file <file>
```

Exit 0 means that nothing forbidden is **declared in this file**. Never say that the account is safe or that the setting is in effect. A
rule "compared with nothing" found no resource of its type: ask whether the type is spelled as the file spells it. Exit 2 also comes from
a value the plan knows only after it is applied, and from one page of a longer list. Exit 1 can carry such lines too: name them beside the findings.

## Cryptography

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/crypto-inventory.mjs"
```

Without the register `crypto-policy` it prints the inventory and exits 2 with the question which algorithms the project allows. With it, exit 1 names
the file and the line of each name that is not allowed or that nobody decided about. It finds names, also in comments: read the
line before you report it. What a library or a server chooses by itself does not show. State no date by which an algorithm must go.
