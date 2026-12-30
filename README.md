# open-susty-scans

Issue-driven sustainability scanning for the Web Sustainability Guidelines (WSG), using:
- Lighthouse (performance and best-practices categories)
- CO2.js for per-page and aggregate emissions estimates
- The Green Web Foundation API for green hosting checks
- WSG guideline mapping for actionable remediation
- Sustainable Web Design rating comparisons for budget guidance

## What This Project Does

Given a list of public URLs, this project generates:
- A machine-readable JSON report
- A human-focused Markdown report
- An accessible HTML report with copy buttons for issue-ready remediation text

It is designed to support WSG SC 3.1:
- Set goals based on performance and energy impact
- https://www.w3.org/TR/web-sustainability-guidelines/#set-goals-based-on-performance-and-energy-impact

### Assessor Categories
The tool evaluates guidelines across three categories, rendered as colored badges in output reports:
- `[SCRIPT]`: Evaluated deterministically by code via Puppeteer/Lighthouse heuristics.
- `[HUMAN]`: A manual investigation hint. These flags guide maintainers toward subjective tests (like UX journey efficiency) that require human evaluation.
- `[AI]`: An automated heuristic hint. **Note: This tool does not execute an LLM or connect to any AI APIs by default.** The AI badge simply indicates that a specific guideline (e.g., evaluating semantic content conciseness) is best suited for an LLM to review.


## Prerequisites

- Node.js 24+
- npm 10+
- Linux dependencies needed for headless Chromium (already installed in many CI/dev containers)

## Intake Workflow

Use GitHub Issues as the URL intake queue.

1. Create an issue using the Sustainability Scan Request template.
2. Add URLs in the URLs field (one per line).
3. Save the issue body markdown to a local file (for now, local CLI run).
4. Run the scanner with --issue-file.

The parser follows the same style used in open-scans: it extracts URLs from a # URLs section when present.

Issue template path:
- .github/ISSUE_TEMPLATE/sustainability-scan.yml

## Install

```bash
npm install
```

Install the Chrome build used by Puppeteer:

```bash
npx puppeteer browsers install chrome
```

## Run

From a plain URL list file:

```bash
npm run scan -- --urls-file ./urls.txt --title "SCAN: My Sustainability Batch"
```

From an issue body markdown file:

```bash
npm run scan -- --issue-file ./issue-body.md --title "SCAN: Government Services"
```

Directly from a GitHub issue URL:

```bash
npm run scan -- --issue-url https://github.com/mgifford/open-susty-scans/issues/1 --title "SCAN: Spain"
```

**Auto-discovery mode** — when a GitHub issue title contains a site URL but no explicit URLs
are listed in the body, the scanner automatically discovers HTML pages to scan:

1. Checks `robots.txt` for `Sitemap:` directives, then tries `sitemap.xml`.
2. Randomly samples up to 100 pages from the sitemap (or all pages if fewer are found).
3. Falls back to a lightweight BFS crawler when the sitemap has fewer pages than the target count.
4. Only HTML pages are included — PDFs, Word docs, XML feeds, images, and other non-HTML
   assets are filtered out.

Add `Pages: N` on its own line in the issue Notes field to change the target page count
(default: 100).

Optional output directory:

```bash
npm run scan -- --issue-file ./issue-body.md --output ./reports/issue-42
```

Show CLI help:

```bash
npm run scan -- --help
```

## Outputs

Each run writes:
- report.json: machine-readable structured results
- report.md: human-focused summary and prioritized recommendations
- report.html: accessible, actionable report with copy buttons for issue snippets

Automated publishing is available through GitHub Actions:
- Each scan run can publish the report to GitHub Pages under `reports/issue-<number>/<run-id>/`
- A stable latest link is kept at `reports/issue-<number>/latest/`
- A repository-wide index page is published at both `reports.html` and `reports/index.html` (similar to open-scans style listing)
- The source issue gets an updated bot comment with report links (HTML, Markdown, JSON, and index)

## Impact Framework Integration

The repository also includes a dedicated GitHub Actions workflow at `.github/workflows/impact-framework-scan.yml` for Green Software Foundation Impact Framework runs.

- Trigger: issues opened with `SCAN:` titles, or issues relabeled with `scan-me`
- Extraction: the first public HTTP/HTTPS URL in the issue body is used as the target
- Engine: `@grnsft/if` with `@tngtech/if-webpage-plugins`
- Output: committed reproducibility artifacts under `reports/impact-framework/issue-<number>/<run-id>/`
- Feed: normalized IF summaries in `reports/impact-framework/data.json`

Local helper commands:

```bash
npm run if:cli -- write-manifest --url https://example.gov --output ./manifest.yml
if-run --manifest ./manifest.yml --output ./result.yaml
npm run if:cli -- parse-result --result ./result.yaml --feed ./reports/impact-framework/data.json --summary-out ./summary.json
npm run impact:build -- --feed ./reports/impact-framework/data.json --output ./reports/impact-framework/index.html --repo mgifford/open-susty-scans
```

The IF integration keeps two measurements separate:

- **Modeled carbon estimate** — operational carbon per page load, falling back to estimated carbon when operational carbon is absent. `modeledEstimateMethod` and `modeledEstimateMethodLabel` record the method. Embodied carbon is treated as `0`. This is an estimate, not an SCI result.
- **Source-reported SCI** — only a finite, non-negative `sci` number supplied by the IF output. `sciSource` records `if-output`, `sciRequiresValidation` is `true`, and the displayed value says "needs validation". A source-reported zero is kept and flagged, not treated as a conformant zero: SCI 1.1.0 requires operational and embodied terms, scope and a functional unit. When `sci` is absent, `sciStatus` is `not-calculated` and the display says "Not calculated", not `0`. Invalid values keep their raw value in `sciRawValue` and are marked `invalid`.

The feed carries these fields so the HTML dashboard can show the method and validation state. Legacy feed rows without `sciStatus` still render, labelled as unclassified legacy values whose source was not recorded. Run `npm test` for the regression and security test suite.

The reasoning and remaining limits are recorded in [docs/REFLECTION-2026-12-26.md](docs/REFLECTION-2026-12-26.md).

Reports now separate guidance into:
- Site-wide guidance grouped by origin (shared recommendations that can often be fixed once at template/platform level)
- Page-specific guidance (exceptions and page-level follow-up items)

Reports also include a budgetGuidance section aligned with WSG SC 3.1:
- Average transfer bytes per page
- Average CO2 grams per page
- Suggested budget target (rating B) and stretch target (rating A)
- Required reduction percentage to meet target budgets
- Comparison against Sustainable Web Design Digital Carbon Ratings

Reports also include redundancy analysis aligned with WSG SC 3.2:
- Per-page redundancy score (0 to 100)
- Per-page urgency (low, medium, high)
- Estimated redundant bytes per page
- Top redundancy recommendations based on Lighthouse waste audits

Reports also include modularization analysis aligned with WSG guidance for bandwidth-heavy components:
- Per-page modularization score (0 to 100)
- Per-page urgency (low, medium, high)
- Heavy initial-load request counts and bytes
- On-demand modularization candidates for scripts, images, styles, fonts, and media
- Strategies such as lazy loading, route-level code splitting, and deferred initialization

Reports also include third-party JavaScript assessment aligned with WSG guidance:
- WSG reference: https://www.w3.org/TR/web-sustainability-guidelines/#give-third-parties-the-same-priority-as-first-parties-during-assessment
- Per-page third-party JS risk score and urgency
- Cross-scan view of third-party script providers by pages affected, request count, and transfer size
- Provider hosting status via the Green Web Foundation dataset to support sustainability-aware vendor review
- Dedicated cross-page summary of recurring non-green (and unknown) external providers to highlight highest hosting risk dependencies

Reports also include green hosting checks using the Green Web Foundation dataset:
- Whether each submitted URL host is identified as powered by green energy
- Whether external stylesheet and JavaScript origins are identified as powered by green energy
- Provider names where available
- Aggregate counts for green, not confirmed green, and unknown hosts

Reports also include dead-code analysis aligned with WSG guidance:
- WSG reference: https://www.w3.org/TR/web-sustainability-guidelines/#remove-unnecessary-code
- Per-page dead-code score and urgency
- Recommendations covering unused CSS, unused/duplicated JavaScript, and excessive HTML complexity

Reports also include non-critical resource defer-loading analysis aligned with WSG guidance:
- WSG reference: https://www.w3.org/TR/web-sustainability-guidelines/#defer-the-loading-of-non-critical-resources
- Per-page non-critical resource score and urgency
- Candidate resources to defer (offscreen media, non-critical scripts/styles, render-blocking assets, and heavy likely-deferrable requests)

Reports also include metadata machine-readability analysis aligned with WSG guidance:
- WSG reference: https://www.w3.org/TR/web-sustainability-guidelines/#structure-metadata-for-machine-readability
- Per-page metadata score and urgency
- Checks for html lang, meta description, canonical URL, Open Graph tags, Twitter card tags, and JSON-LD validity
- Cross-page summary of recurring metadata gaps to prioritize shared template fixes

Reports also include multi-device layout support analysis aligned with WSG guidance:
- WSG reference: https://www.w3.org/TR/web-sustainability-guidelines/#ensure-layouts-work-for-different-devices-and-requirements
- Per-page layout adaptation score and urgency for mobile and tablet viewports
- Detects horizontal overflow, fixed-width components, undersized tap targets, oversized media, and overflowing CSS Grid containers
- Cross-page totals to prioritize responsive template and component fixes

Reports also include a lightweight security review aligned with WSG guidance:
- WSG reference: https://www.w3.org/TR/web-sustainability-guidelines/#ensure-that-your-code-is-secure
- Per-page lightweight security score and urgency
- Flags common, easy-to-find issues such as vulnerable JavaScript library findings, missing security headers (CSP, HSTS, etc.), and external scripts without SRI
- Scope is non-invasive and does not perform penetration testing

Reports also include dependency maintenance review aligned with WSG guidance:
- WSG reference: https://www.w3.org/TR/web-sustainability-guidelines/#use-dependencies-appropriately-and-ensure-maintenance
- Per-page dependency maintenance score and urgency
- Highlights vulnerable JavaScript library findings by page and recurring vulnerable dependencies across the scan set
- Includes dependency integrity hygiene signal (external scripts without SRI)

Reports also include expected and beneficial files review aligned with WSG guidance:
- WSG reference: https://www.w3.org/TR/web-sustainability-guidelines/#include-expected-and-beneficial-files
- Per-page expected-files score and urgency
- Checks for common root-level files such as robots.txt, sitemap.xml, .well-known/security.txt, manifest.webmanifest, and favicon.ico
- Cross-page summary of recurring missing files to prioritize platform-level fixes

Reports also include optimization opportunities aligned with WSG guidance:
- WSG reference: https://www.w3.org/TR/web-sustainability-guidelines/#use-the-most-efficient-solution-for-your-service
- Per-page optimization score and urgency
- Highlights easy bloat-removal opportunities such as oversized images, missing text compression, unused CSS/JS, non-minified assets, and render-blocking resources
- Cross-page recurring optimization patterns and aggregate potential savings (bytes and render-blocking time)

Reports also include dedicated compression opportunities aligned with WSG guidance:
- WSG reference: https://www.w3.org/TR/web-sustainability-guidelines/#reduce-data-transfer-with-compression
- Per-page compression score and urgency
- Highlights text compression (Brotli/gzip), modern image formats, image re-encoding, and compression-friendly minification opportunities
- Cross-page recurring compression patterns and aggregate potential byte savings

Reports also include latest stable language version guidance aligned with WSG guidance:
- WSG reference: https://www.w3.org/TR/web-sustainability-guidelines/#use-the-latest-stable-language-version
- Per-page language/runtime version score and urgency
- Detects externally visible runtime or language version signals from response headers (for example Node.js or PHP) and flags likely outdated baselines
- Summarizes recurring outdated runtime/language signatures across pages and origins to support platform-level upgrades
- Includes guidance to pair dependency upgrades with runtime/language baseline updates

Reports also include offline access and caching support guidance aligned with WSG guidance:
- WSG reference: https://www.w3.org/TR/web-sustainability-guidelines/#optimize-caching-and-support-offline-access
- Per-page offline support score and urgency
- Uses Lighthouse signals for service worker availability, offline behavior, installable manifest/start URL support, and long cache TTL effectiveness
- Provides recurring cross-page and site-level offline/caching opportunities for platform-level fixes

Reports also include media sustainability hints aligned with WSG guidance (inspired by [Web Sustainability Index](https://websustainabilityindex.com/about)):
- WSG reference: https://www.w3.org/TR/web-sustainability-guidelines/#optimize-media-to-reduce-resource-use
- Per-page media hints score and urgency
- Checks for unmuted autoplay video/audio (unnecessary bandwidth consumption)
- Detects missing dark mode support via `prefers-color-scheme: dark` media query or `color-scheme` signal
- Flags likely partial dark mode support when signals exist but robust dark-mode style overrides appear limited
- Reports image lazy loading adoption (proportion of images with `loading="lazy"`)
- Cross-page summary of pages with autoplay, dark mode gaps (missing + likely partial), and lazy loading gaps

## Actionable Triage Flow

1. Open report.html.
2. Review high-impact findings at the top of each page result.
3. Use "Copy issue text" to copy ready-to-paste issue content.
4. Paste into your GitHub issue queue and assign owners.
5. Re-run after fixes and compare key metrics (transfer size, CO2, performance score).

## Energy Measurement

### Overview

This project measures energy in two distinct ways using
[Eco CI](https://github.com/marketplace/actions/eco-ci-energy-estimation) by
[Green Coding Solutions](https://www.green-coding.io/):

1. **CI pipeline energy** — every scan workflow (`scan-and-publish.yml` and
   `scan-issue-queue.yml`) instruments its own compute steps and shows a live
   energy summary in the Actions step summary. This tells you how much energy
   each scan run consumes on the GitHub-hosted runner, covering dependency
   install, Lighthouse execution, and pages build.

2. **Website visit energy** — the dedicated `energy.yml` workflow runs a
   Playwright browser session against target URLs and measures the energy cost
   of a realistic "visit-and-scroll" simulation. This is the per-page user-side
   energy perspective.

### CI pipeline energy (scan and publish workflows)

Both `scan-and-publish.yml` and `scan-issue-queue.yml` include Eco CI steps
that record energy usage for each major phase:

| Phase | Label |
|---|---|
| `npm ci` (dependency install) | `Install dependencies` |
| Lighthouse scan execution | `Sustainability scan` |
| Issue queue processing | `Scan and process issues` |

After each workflow run, the **Actions step summary** displays a breakdown of
joules and estimated CO₂ per phase, and a total for the full job. No data is
sent to external services by default (`send-data: false`).

To view CI energy data:
1. Go to the **Actions** tab in the repository.
2. Open any completed `Scan And Publish Reports` or `Scan Issue Queue` run.
3. Scroll to the **Display CI energy results** step at the bottom of the job.

All Eco CI steps use `continue-on-error: true` so a measurement failure never
blocks the main scan workflow.

### Energy audit workflow (`energy.yml`)

Workflow path:
- `.github/workflows/energy.yml`

Trigger:
- `workflow_dispatch` only — run on demand from the Actions tab

Inputs:

| Input | Description | Default |
|---|---|---|
| `url` | Single URL to scan | `https://green-coding.io` |
| `urls_file` | Repo-relative path to a newline-separated URL list (overrides `url`) | — |
| `send_data` | Send energy data to metrics.green-coding.io (enables public badge) | `false` |

What it does:
1. Installs dependencies and Playwright Chromium (≥ 1.55.1)
2. Starts an Eco CI energy measurement window
3. Runs `scripts/scan-site.js` (visit → wait for network idle → scroll through → idle pause → scroll back)
4. Captures an Eco CI lap measurement labelled `Playwright visit-and-scroll`
5. Displays the final energy summary in the workflow step summary
6. Runs `scripts/build-energy-report.js` to produce `reports/energy/latest/index.html` and `reports/energy/latest/report.json`
7. Compares against `reports/energy/baseline.json` and fails the step if energy regresses by more than 20 %
8. Updates the baseline file for the next run
9. Commits the report and baseline back to `main` so GitHub Pages serves it
10. Uploads raw JSON as a 7-day build artifact

Energy report published URL:
- `https://mgifford.github.io/open-susty-scans/reports/energy/latest/`

### Playwright visit-and-scroll simulation (`scripts/scan-site.js`)

The script simulates realistic user behaviour to capture rendering and
scripting energy beyond a bare network transfer:

1. **Navigate** to the URL and wait for `networkidle`
2. **Collect navigation timing** (TTFB, DOMContentLoaded, load)
3. **Incremental scroll** — 300 px steps with 250 ms pauses (reading cadence)
   to trigger lazy-loaded images and deferred scripts
4. **Idle pause** — 2 s at the bottom to capture deferred/async CPU cost
5. **Scroll back to top** — simulates the user returning focus

Accepts `--url <url>` or `--urls-file <path>` and writes a JSON metrics file
when `--output <path>` is given.

### Regression testing

On each run, `scripts/build-energy-report.js`:

- Reads the Eco CI energy total from `/tmp/eco-ci/total-data.json`
- Compares against `reports/energy/baseline.json` (committed to `main`)
- Marks the step as failed if the total joules increased by more than **20 %**
- Updates the baseline file so the next run compares against the latest good values

This lets you detect when a new feature, a heavy JavaScript library, or a
third-party tracking script causes a measurable energy spike.

### Green badge

When `send_data` is set to `true`, Eco CI sends the energy measurement to
[metrics.green-coding.io](https://metrics.green-coding.io/ci-index.html). Once
data has been sent, add this badge to your README:

```markdown
[![Energy badge](https://api.green-coding.io/v1/ci/badge/get?repo=mgifford/open-susty-scans&branch=main)](https://metrics.green-coding.io/ci-index.html)
```

The badge displays the most recent total energy value and updates automatically
on each workflow run.

### Deeper accuracy with the Green Metrics Tool

For lab-grade accuracy using controlled, isolated infrastructure consider:

- **[website-tester](https://github.com/green-coding-solutions/website-tester)**
  — reference Playwright scripts for measuring real browser rendering energy
- **[Green Metrics Tool (GMT)](https://docs.green-coding.io/)** — open-source
  tool for measuring software energy with a `usage_scenario.yml` file that
  defines exact user flows (e.g. "Load homepage", "Wait 5 s", "Click Login")
- **[website-tester.green-coding.io](https://website-tester.green-coding.io)**
  — the managed GMT service; submit a URL and get a detailed breakdown of energy
  per rendering phase, without needing self-hosted infrastructure

A `usage_scenario.yml` gives much more granular results than CI-runner
estimation because:
- Each step (navigation, interaction, idle) is timed and measured separately
- The browser runs in a controlled container with known power characteristics
- You can A/B test specific changes in isolation

## GitHub Automation

### On-demand scan (`scan-and-publish.yml`)

Workflow path:
- `.github/workflows/scan-and-publish.yml`

Triggers:
- `issues` events (`opened`, `edited`, `reopened`) **when the title starts with `SCAN:`**
- `workflow_dispatch` with an optional `issue_url` input (accepts a full GitHub issue URL or a plain issue number such as `42`) — no issue number input is required

What it does:
- Derives the issue number automatically from the issue URL
- Runs the scanner using the GitHub issue URL intake
- Commits published report pages back to `main` so GitHub Pages (configured to main) can serve them
- Generates/updates `reports.html` index on GitHub Pages
- Upserts a single report comment on the issue with direct links
- Closes the issue after a successful scan and comment so it is not re-scanned by the queue

### Queue scan (`scan-issue-queue.yml`)

Workflow path:
- `.github/workflows/scan-issue-queue.yml`

Triggers:
- Scheduled daily at midnight UTC
- `workflow_dispatch` (no inputs required)

What it does:
- Fetches **all open issues** whose title starts with `SCAN:`
- Processes each issue in sequence using the same scan pipeline as the on-demand workflow
- Posts a report comment and closes each successfully scanned issue so it is not re-scanned on the next run

GitHub Pages URL pattern:
- `https://<owner>.github.io/<repo>/reports/`
- `https://<owner>.github.io/<repo>/reports.html`

For this repository, expected URL:
- `https://mgifford.github.io/open-susty-scans/reports.html`

## Security

- Every scan target (including discovered pages) is checked before scanning: only
  `http`/`https` URLs without embedded credentials are accepted, and hostnames
  must resolve exclusively to globally routable addresses. Loopback, private,
  link-local, multicast and reserved ranges are rejected. Explicit URL lists are
  capped at 500 entries.
- Sitemap discovery only fetches sitemap URLs on the original origin, including
  sitemap index children.
- Reports redact Google API key-shaped strings and values of sensitive query
  parameters (`key`, `token`, `access_token`, `secret`, and similar) before JSON,
  Markdown and HTML output is written. URLs remain useful for provenance, but
  credential values are replaced with `REDACTED` or
  `REDACTED_GOOGLE_API_KEY`.
- `workflow_dispatch` issue URLs are validated and normalized by
  `scripts/resolve-issue-input.js`, then passed to shell steps through `env`
  variables rather than interpolated into scripts.

The 2026-12-30 security and workflow repair is recorded in
[docs/REFLECTION-2026-12-30-security-workflow-repair.md](docs/REFLECTION-2026-12-30-security-workflow-repair.md).

## Scope

This project intentionally avoids accessibility-engine output and starts with performance/sustainability indicators, as requested.

## Budget Benchmarks

For page-level budget guidance, this project compares scan averages against:
- WSG: Set goals based on performance and energy impact
- Sustainable Web Design Digital Carbon Ratings:
  - https://sustainablewebdesign.org/digital-carbon-ratings/

Current benchmark thresholds used by the report (from Sustainable Web Design):

| Rating | Transfer Size Per Page | CO2 Per Page |
|---|---:|---:|
| A+ | 272.51 KB | 0.040 g |
| A | 531.15 KB | 0.079 g |
| B | 975.85 KB | 0.145 g |
| C | 1410.39 KB | 0.209 g |
| D | 1875.01 KB | 0.278 g |
| E | 2419.56 KB | 0.359 g |
| F | >= 2419.57 KB | >= 0.360 g |

Default recommendation:
- Team budget target: Rating B or better
- Stretch target: Rating A or better

## Redundancy Scoring (WSG SC 3.2)

WSG reference:
- https://www.w3.org/TR/web-sustainability-guidelines/#remove-unnecessary-or-redundant-information

This project estimates redundancy using Lighthouse indicators such as:
- Unused CSS and JavaScript
- Duplicated JavaScript modules
- DOM size pressure
- Text compression and minification signals

Scoring model:
- 0 to 100 scale where higher means more redundant bytes or structure
- Urgency bands:
  - High: score >= 60 or estimated redundant transfer >= 512 KB
  - Medium: score >= 30 or estimated redundant transfer >= 128 KB
  - Low: below medium thresholds

  ## Modularization Analysis

  WSG reference:
  - https://www.w3.org/TR/web-sustainability-guidelines/#modularize-bandwidth-heavy-components

  This project looks for opportunities to break heavier applications into modules that are only loaded when needed. It does this by examining:
  - Heavy initial-load requests from Lighthouse network data
  - Offscreen images that should be lazy-loaded
  - Unused JavaScript that should be code-split
  - Render-blocking resources that should be deferred
  - Heavy assets grouped by type and origin

  Typical recommendations include:
  - Lazy-load offscreen media and gallery assets
  - Split JavaScript by route or interaction
  - Defer non-critical UI modules until after first render
  - Move large media, fonts, or styles behind explicit user actions or route boundaries

## AI Disclosure

Transparency about AI usage is a core value of this project.

### Used to build this project

All features, bug fixes, documentation, and workflow changes in this repository have been implemented with the assistance of **GitHub Copilot** (powered by Claude, an LLM developed by Anthropic), operating as a GitHub Copilot Coding Agent. Every pull request since the initial commit was authored by the Copilot agent in response to issue-based prompts from the project maintainer.

| AI / LLM | Role | Context |
|---|---|---|
| GitHub Copilot Coding Agent (Claude / Anthropic) | Code authoring, refactoring, documentation, CI workflow design | Development only — used interactively via GitHub Copilot to implement all feature PRs and fixes |
| GitHub Copilot Task Agent (OpenAI GPT-5) | Code authoring and repository-scoped maintenance updates | Development only — used interactively via GitHub Copilot Task sessions for targeted implementation tasks |
| GitHub Copilot Task Agent (Claude Sonnet / Anthropic) | Grid-aware websites detection feature — added `buildGridAwareAssessment`, report integration, FEATURES.md update; home page UX improvements (label, validation, placeholder, help-text updates) | Development only — used via GitHub Copilot Task session |
| Codex (OpenAI GPT-5) | Code review remediation for issue-comment pagination and contributor documentation accuracy | Development only — used interactively in the local workspace to implement and verify fixes |
| Codex (OpenAI GPT-5) | Impact Framework integration planning, helper scripts, workflow automation, and documentation updates | Development only — used interactively in the local workspace to implement and verify IF issue-ops support |
| Antigravity (Gemini 2.0 Pro) | WSG Success Criteria automation, premium HTML reporting, and best practice education modules | Development only — used interactively to implement custom WSG audits and educational reporting features |
| GitHub Copilot Task Agent (Claude Sonnet / Anthropic) | CI workflow fixes: upgraded `actions/github-script` from v7 to v9 (Node.js 24) and guarded eco-ci display step to prevent false exit-code-1 errors | Development only — used via GitHub Copilot Task session |
| GitHub Copilot Coding Agent (Claude / Anthropic) | Efficiency improvements: added `AbortSignal.timeout` to WSG guidelines fetch, cross-URL Green Web hostname cache, origin-level expected-files cache, and parallelized file availability checks | Development only — used via GitHub Copilot Coding Agent session |
| DeepSeek Harness (deepseek-flash) | SCI reporting correction for issue #63: separated source-reported SCI from modeled carbon estimates, added validation states and tests, and updated the report wording | Development only — used interactively to implement and verify the change |
| DeepSeek Harness (deepseek-flash) | Security hardening: fixed CodeQL XSS and hostname checks, added server-side public URL validation, hardened workflow inputs, redacted secrets from reports, and updated the vulnerable `ws` dependency | Development only — used interactively to implement and verify the security fixes |

### Used at runtime

**No AI or LLM is invoked when the program runs.**

The scanner pipeline relies entirely on deterministic, open-source tools:
- [Lighthouse](https://developer.chrome.com/docs/lighthouse) — performance and best-practice audits
- [CO2.js](https://developers.thegreenwebfoundation.org/co2js/overview/) — carbon emissions estimates
- [Green Web Foundation API](https://www.thegreenwebfoundation.org/green-web-datasets/) — green hosting checks

### Browser-based AI

**No browser-based AI features are enabled.**

The generated HTML reports (report.html, reports.html index) use no client-side AI APIs, no on-device model inference, and no calls to AI-as-a-service endpoints. All analysis is pre-computed server-side during the scan run.

## Notes

- Ratings are based on average page values from the scanned URL set.
- For governance, set pass/fail policy gates in CI around the recommended budget.
- For portfolio-level reporting, scan representative templates and key user journeys.
