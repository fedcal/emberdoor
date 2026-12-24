# From intent to merged change

```text
shape-change ──► write-plan ──► test-first ──► request-review ──► receive-review ──► finish-branch
  design.v1        plan.v2       red, green       review.v2         dispositions        READY / NOT READY
                                     ▲
                        debug-root-cause (debug.v1), whenever something fails unexpectedly
```

A small change may go from `shape-change` straight to `test-first` when the project's scale is
`solo` (`scale` in `.emberdoor/config.json`; unset means `solo`). "Small" is a judgement, not a setting: the whole change fits in one message,
it adds no interface that other code calls, changes no stored data, and touches no
authentication, money or secrets. Say which of these you checked.

`write-plan` splits by outcome and runs `size-check.mjs` over the plan. Give each task to its own
agent; a new outcome gets a new agent. The join task runs the closing checks on the joined result.

All of this is advice the skills give. None of these skills blocks a tool call.

Artifacts go to `.emberdoor/blackboard/<wave>/<skill-or-agent>.json` through `blackboard_write`,
which validates them. The wave is the branch name with `/` replaced by `-`. Each review round has a wave of
its own, `<branch>-<head, 7 characters>-r<digits>`, printed by `review-package.mjs`, so that no
round overwrites another. A review says who judged (`author.kind`): only a reviewer reviews
commits, a self review needs a person beside it, and a person alone adds findings. The blackboard is not
committed: if the project keeps design notes or plans in the repository, write them there too, in
the format it already uses. With no `blackboard_write` tool, show the JSON in the reply and say it
was not validated.
