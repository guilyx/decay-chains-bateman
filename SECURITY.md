# Security policy

## Supported versions

Only the latest version on the `master` branch (and the explorer built from it) is supported.

## Reporting a vulnerability

Please report privately, not in a public issue:

- GitHub: [report a vulnerability](https://github.com/guilyx/decay-chains-bateman/security/advisories/new) from the Security tab, or
- email erwin.lejeune15@gmail.com with "security" in the subject.

You should get a reply within 7 days. Once a fix is out, you'll be credited unless you'd rather not be.

## Scope

A local CLI that reads the chain file you give it, and a static web page with no server or
stored data (the only state is the URL hash). Relevant reports: a chain file that crashes the
CLI or corrupts memory, script injection through the URL hash, and vulnerable dependencies that
reach the shipped bundle.
