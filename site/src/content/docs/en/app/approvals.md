---
title: "Try the approvals demo"
description: "Read a promotion, note a decision and see the tasks. Everything on this page is invented data."
sidebar:
  order: 4
last_reviewed: "2026-12-24"
---

:::caution[Demo data]
In this preview, everything on the Approvals page is invented: versions, tasks, people and test results. A decision here deploys nothing and stops nothing.
:::

Use this page to see how a decision is asked and shown.

## Read a waiting promotion

A promotion moves a version from one environment to the next. Its card shows:

- the version, and the two environments;
- the badge **Demo**, and whether a platform enforces the decision;
- the tasks, who asked, and the named approvers;
- the test evidence: unit, end-to-end and functional tests, each Passed, Failed or Missing.

The app does not check who the named approvers are.

## Note a decision

1. On a card under **Waiting for a decision**, press **Approve…** or **Reject…**.
2. Read the dialog of your system.
3. Press **Cancel**, or the button that notes your decision. Cancel is the default.

You cannot approve while some test evidence failed or is missing. You can still reject.

The decision appears under **Decided**, with the name of your account on this computer. The app cannot verify who is using it. The mark **Not enforced** means that no platform holds the release.

A decision noted here is not kept. The demo starts again when you restart the app.

## A release held by a platform

A card marked **Enforced by** a platform has one button, **Decide on** that platform. It opens a page in your browser. The app cannot decide for the platform. In the demo, the page is an example address on `example.com`.

## See the tasks in the cycle

Below the promotions, **Tasks in the cycle** lists each task, who has it and its stage: Development, Review or Acceptance. You cannot change them here.
