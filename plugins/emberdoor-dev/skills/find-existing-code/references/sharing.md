# Sharing code: the interface, and how far to take it

Emberdoor's own rules. They are advice from practice and no standard sets them.

## The interface of a shared component

Fill this in before writing the component. If a line cannot be filled, the component is not ready to be
shared. Use the words of the product and not those of one framework.

| Line | What to write |
|---|---|
| Purpose | one sentence, without "and" |
| Required inputs | name, type, meaning |
| Optional inputs | name, type, and the value when it is absent |
| Events | name, when it happens, what it carries |
| Content it accepts | which parts the caller fills, and with what |
| States | loading, empty, error, disabled, and how the caller selects each |
| Accessibility | role, name, keys, where the focus goes |
| What it refuses | what it will never do, and what to use instead |

Write inputs and events as `name (type): meaning`, several of them separated by a semicolon, and `none` where there is none.
Then `scripts/check-interface.mjs interface.md --component <file>` says which line is empty, which word belongs to one
framework, and which input or event a component does not have.

- Two yes/no inputs that cannot both be true become one input with named values: `primary` and `danger`
  become `tone: neutral | primary | danger`.
- An input that only one caller uses belongs to that caller.
- It does not fetch, navigate or store unless that is its purpose.

## From a folder to a published package

Move one step at a time, and only when the step you are on has failed at something you can name.

| Step | Move here when | Versions | Owner | Changelog | Removing something |
|---|---|---|---|---|---|
| **Same module** | one place uses it | none | the module's | none | delete it |
| **Shared folder** | a second place in the same deployable | none: all callers change together | a named person or team | the commit message | change every caller in the same change |
| **Internal package** in the same repository | a second deployable uses it | the repository's own, or one number that moves with each change | named in the package | a line for each change that callers notice | mark it, move the callers, remove it in the same release |
| **Published package** | a second repository uses it | semantic versions: breaking changes only in a major one | a team with time set aside for it | required, with how to move over | announce, keep both for a stated time, then remove in a major version |

The cost to say out loud before the last step: after it, a fix reaches a user only when each consumer
upgrades. For the deprecation of an HTTP API use the skill `api-deprecation`.
