---
title: "Describe your project in Configuration"
description: "Set the tenant, environments, approvers and tools, and say where each credential is kept."
sidebar:
  order: 6
last_reviewed: "2026-12-24"
---

Use the **Configuration** page to record how your project is organised. You need a project open.

The app keeps this on your computer, outside the project folder. It is linked to the folder's path: if you move the folder, the app shows an empty configuration for the new path. Saving contacts nobody, and no platform reads it.

## Fill in and save

1. Under **Tenant**, write a **Name**, for example the customer or product, and an **Identifier** in lower-case letters, digits and hyphens.
2. Under **Environments**, keep, rename, add or remove the environments. Their order is the order a version goes through them.
3. For each environment, choose whether a person approves first.
4. Under **Approvers**, add each person with a name and an email address or account name.
5. Under **Tools**, fill in only what you use.
6. Press **Save**.

The app answers **Saved.** A new configuration starts with three environments, named `development`, `acceptance` and `production`. The last one needs approval.

An environment that needs an approval and has an address needs at least one approver.

If something is wrong, the app saves nothing and lists each problem. Press a problem to go to its field.

## Say where a credential is kept

There is no field for a password or a token. You record the place and the name.

1. In **where it is kept**, choose a place: the system's credential store, an environment variable, 1Password, HashiCorp Vault, AWS Secrets Manager, Azure Key Vault or Google Cloud Secret Manager.
2. In **its name there**, write the name in the form shown below the field.

The app does not open any of these places. Every field refuses text that looks like a secret. That check is a help, not a guarantee: do not type one.

## Teams

The Microsoft Teams fields are only kept for later. Foundry has no Teams integration.

## See what each platform enforces

Below the form, **What each platform enforces** lists protections that exist only on some plans of GitHub, GitLab and Azure DevOps. Each entry opens the provider's page. Plans change, so the provider's page is right.
