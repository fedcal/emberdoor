# Getting support

Emberdoor is a personal open source project. There is no support contract and no on-call.

## Where to ask

| You want to | Go to |
|---|---|
| Ask how to use Emberdoor, or float an idea | [GitHub Discussions](https://github.com/fedcal/emberdoor/discussions) |
| Report something that behaves differently from the documentation | [Open a bug](https://github.com/fedcal/emberdoor/issues/new?template=bug.yml) |
| Report a wrong or missing documentation page | [Documentation is wrong](https://github.com/fedcal/emberdoor/issues/new?template=docs-wrong.yml) or [Documentation is missing](https://github.com/fedcal/emberdoor/issues/new?template=docs-missing.yml) |
| Report a vulnerability | [`SECURITY.md`](./SECURITY.md); never a public issue |
| Report a Code of Conduct problem | [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md) |

Search the [documentation site](https://emberdoor.federicocalo.dev/) first, in particular
[Troubleshoot an Emberdoor error](https://emberdoor.federicocalo.dev/en/how-to/troubleshooting/) and
[Limits](https://emberdoor.federicocalo.dev/en/start/limits/).

## What to include

Run `emberdoor doctor` and paste the whole output. There is no bare `emberdoor` command. Inside a Claude
Code session, ask Claude to run `emberdoor.mjs doctor`: the plugin's `bin/` directory is on the `PATH`
of its Bash tool only. In a checkout of this repository, run
`node plugins/emberdoor-core/bin/emberdoor.mjs doctor`. Add:

- the output of `node --version` and `claude --version`;
- your operating system;
- the exact command or prompt, and the exact output or message;
- the Emberdoor plugin version.

Redact secrets, private repository names and private paths before you paste.

## What to expect

Only the latest release is supported. A security report gets a first response within 7 days
([`SECURITY.md`](./SECURITY.md)). Everything else is answered on a best-effort basis by one
maintainer, with no response-time commitment.
