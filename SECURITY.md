# Security Policy

## Supported versions

Only the latest commit on `main` is supported. The project is a static site; there are no servers, accounts or databases to operate.

## Reporting a vulnerability

Please do not open a public issue for security problems.

Report vulnerabilities privately through GitHub's private vulnerability reporting:

<https://github.com/M0-AR/world-data-atlas/security/advisories/new>

Include the affected URL or file, steps to reproduce, the impact you expect and any suggested fix. You will receive an acknowledgement and a response as soon as reasonably possible.

## Scope

In scope:

- Cross-site scripting or code execution in the site, interactive tour, 3D engine or scripts
- Content Security Policy bypasses or security header regressions in `public/_headers`
- Supply-chain concerns in dependencies or GitHub Actions workflows
- Accidental exposure of secrets or private data

Out of scope:

- Reports that only affect unsupported browsers
- Issues in third-party services outside this repository
- Missing hardening headers that do not change the risk for this static site
- Spam or social engineering against maintainers

The site deliberately uses no third-party scripts, trackers or remote data fetches at runtime. Please preserve that property when proposing fixes.
