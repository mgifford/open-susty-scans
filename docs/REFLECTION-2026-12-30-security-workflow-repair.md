# Reflection: security alerts and a broken scan workflow

**Date:** 2026-12-30
**Context:** the GitHub security page for
`mgifford/open-susty-scans` and the failed
[Scan And Publish run 52718687108](https://github.com/mgifford/open-susty-scans/actions/runs/52718687108)
for issue #67 (`SCAN: https://civicactions.com`).

## The alert list was only the visible part

GitHub showed one Dependabot alert, two code-scanning alerts and five secret
scanning alerts. Fixing those exposed two related failures:

- the scanner could not start because `puppeteer.executablePath()` returned a
  Promise in Puppeteer 25;
- the Impact Framework workflow failed at several layers once the scanner was
  fixed: plugin resolution, a missing browser, Chrome's sandbox, and a result
  filename that did not match what `if-run` actually writes.

Treat the security dashboard, the workflow logs and a real CLI run as separate
evidence. A green workflow step is not proof that its artifact exists.

## Generated reports are a publication boundary

The secret scanning alerts were Google API keys captured in Lighthouse network
request URLs from scanned websites. They were not repository credentials, but
the committed reports republished third-party client-side keys. Report
generation now runs `redactSecretsDeep` before writing JSON, Markdown or HTML:
Google key-shaped values become `REDACTED_GOOGLE_API_KEY`, and credential-like
query parameter values become `REDACTED`.

The scan also found other credential-shaped fields worth removing: Mapbox
tokens, GTM preview auth values, CentralAuth tokens and AWS presigned URL
credentials. Redaction is pattern- and query-name-based, so it is a safety net,
not a guarantee that every secret shape is covered. Do not add raw response
headers or other secrets to reports later.

The five alerts were resolved as false positives with a comment explaining that
the keys came from public requests made by the scanned site. Old commits still
contain those third-party values; the current tree does not. Alert resolution
is a record of triage, not a history rewrite.

## URL validation belongs on the server

The browser-side form blocked some private addresses, but issue text and URL
files entered through the CLI without that check. A `SCAN:` issue could name
loopback, link-local or another private target. `src/intake/public-url.js` now
checks every target and every discovered URL before scanning:

- only HTTP(S), with no embedded credentials;
- literal addresses and DNS results must be globally routable (loopback,
  private, link-local, multicast and reserved ranges are blocked);
- lookup failures fail closed;
- explicit lists are capped at 500 URLs;
- sitemap fetches and sitemap-index children must stay on the original origin.

The Impact Framework CLI applies the same checks. This is point-in-time URL
validation, not a full network sandbox: Chrome can still follow redirects or
load subresources, and DNS can change after validation. Runner egress policy is
the stronger control if the threat model needs it.

## Small code patterns were security findings

Two CodeQL findings were real:

- building the submit-page success message with `innerHTML` while interpolating
  the user-typed scan title — fixed by creating text nodes with `textContent`;
- `hostname.endsWith("electricitymaps.com")`, which also matches
  `evilelectricitymaps.com` — fixed with an exact host or `.electricitymaps.com`
  check.

Both now have small regression tests. The general rule is to use text nodes
for DOM text and parsed host equality (or a dot-prefixed suffix) for domains.

## Workflows must prove their runtime

The failed run exposed assumptions that local tests could not:

- **Browser binaries need an explicit step.** On the Ubuntu runner, npm warned
  that Puppeteer's install script was not covered by `allowScripts`, so Chrome
  was absent. The scan workflows now run
  `npx puppeteer browsers install chrome`.
- **ESM resolution is relative to the importing module.** `if-run` was installed
  globally while its plugins were installed locally, so ESM could not resolve
  them. Install the CLI and plugins in the same global tree.
- **The plugin's Chrome is a different pinned build.** Install it through the
  plugin's own Puppeteer installer, not the project Puppeteer.
- **Ubuntu 24.04 blocks Chrome's sandbox.** The IF step now sets
  `kernel.apparmor_restrict_unprivileged_userns=0` on the ephemeral runner
  instead of silently running without a sandbox.
- **`if-run` writes `.yaml` even when given `.yml`.** The workflow, README and
  dashboard links now use `result.yaml`.
- **A plugin initialization error can still exit 0.** After `if-run`, the step
  verifies that the result file is non-empty with `test -s` so the existing
  failure handler actually runs.

The successful retries were
[Scan And Publish 52723607374](https://github.com/mgifford/open-susty-scans/actions/runs/52723607374)
and
[Impact Framework 52724677466](https://github.com/mgifford/open-susty-scans/actions/runs/52724677466).
Issue #67 is closed with both reports published.

## Follow-ups

- Consider a CI job that runs `npm test` before publishing.
- Consider restricting runner egress if issue-driven scanning is exposed to
  untrusted users.
- Review reports after adding new Lighthouse fields so third-party request data
  does not reappear in committed artifacts.
- Keep `result.yaml` in sync with the Impact Framework version; verify artifact
  existence after every dependency upgrade.
