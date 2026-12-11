# Contributing to `open-susty-scans`

Welcome! Thank you for your interest in contributing to **`mgifford/open-susty-scans`**—a project focused on automated scans for common web sustainability challenges and W3C Web Sustainability Guidelines (WSG) concepts, with generated reports and web/monitoring outputs. Whether you are improving scan checks, refining report templates or documentation, updating automation workflows, or sharing practical insights, your help is genuinely appreciated.

We especially welcome **people with disabilities** as valuable contributors. Digital sustainability and accessibility intersect closely across low-weight/efficient interfaces, assistive technology compatibility, keyboard and screen-reader ergonomics, and inclusive design. If anything in our repository, issue tracker, documentation, or contribution process creates a barrier for you, please let us know—we want to make contributing welcoming, clear, and accessible.

Inspired by [The Good Docs Project `CONTRIBUTING.md` template](https://gitlab.com/tgdp/templates/-/blob/main/CONTRIBUTING.md), this guide helps you get set up, contribute effectively, and collaborate with the community.

---

## Table of Contents

- [Ways to Contribute](#ways-to-contribute)
- [Setting Up the Development Environment](#setting-up-the-development-environment)
- [Coding Standards and Style Guidelines](#coding-standards-and-style-guidelines)
- [Testing Requirements](#testing-requirements)
- [Reporting Bugs and Requesting Features](#reporting-bugs-and-requesting-features)
- [Submitting Changes (Pull Request Process)](#submitting-changes-pull-request-process)
- [Code Review Process](#code-review-process)
- [Community Guidelines and Communication Channels](#community-guidelines-and-communication-channels)

---

## Ways to Contribute

You do not need to write code to make a meaningful impact on `open-susty-scans`:

- **Sustainability & Web Standards Domain Input:** Help map automated checks to web sustainability practices and standards concepts, and clarify where automated metrics require human or architectural context.
- **Documentation & Plain-Language Guides:** Improve setup instructions, scan explanations, report terminology, and examples so newcomers and practitioners can follow along easily.
- **Bug Reports & Triage:** Reproduce scan or report issues, share minimal test cases or sample inputs, and help clarify steps to reproduce.
- **Code, Scripts & Automation:** Contribute to scanning scripts, data/report generators, HTML/CSS/JS report or site assets, and GitHub Actions workflows.
- **Testing & Verification:** Run scans across varied pages or fixtures, inspect generated reports for accuracy and accessibility, and help catch regressions.

---

## Setting Up the Development Environment

`open-susty-scans` uses web/automation tooling (such as Node.js/npm scripts, HTML/CSS/JavaScript report output, and GitHub Actions workflows). Check the repository root and `package.json` for exact commands and layout.

### Prerequisites

- **Git** (recent version)
- **Node.js** and **npm** (an active LTS release, such as via `nvm` or `fnm`, if the project uses Node/npm scripts)
- A **GitHub account** (to fork, open issues, and submit pull requests)

### Fork and Clone

1. Fork `mgifford/open-susty-scans` on GitHub.
2. Clone your fork locally and add `upstream`:

```bash
git clone [https://github.com/](https://github.com/)<your-username>/open-susty-scans.git
cd open-susty-scans
git remote add upstream [https://github.com/mgifford/open-susty-scans.git](https://github.com/mgifford/open-susty-scans.git)
```

### Install Dependencies and Run Locally

1. Install dependencies (if a `package.json` and lockfile are present):

```bash
node -v
npm -v
npm ci
```

2. Inspect `package.json` and repository scripts/workflows to see available commands for linting, testing, building, and scanning:

```bash
cat package.json
```

3. Run local checks or scan scripts defined in `package.json` (for example):

```bash
npm test
```

When running scans or working with workflows locally, only scan authorized targets, avoid committing secrets or tokens, and keep generated artifacts organized according to repository conventions.

---

## Coding Standards and Style Guidelines

Keep changes clean, readable, and consistent with the rest of the repository:

- **Follow existing project conventions:** Match the existing code formatting, naming patterns, file structure, and script conventions. Run configured linters or formatters before opening a pull request.
- **Keep HTML, CSS, JS, and reports lean and accessible:** Favor clear semantics, low-bloat markup/styles where appropriate for sustainability goals, keyboard accessibility, sufficient contrast, and meaningful alt text or labels in generated web reports.
- **Keep automated metrics honest and contextual:** Clearly distinguish automated scan measurements from broader organizational, hosting, or user-context sustainability factors so reports do not overstate what a single automated scan can measure.
- **Avoid secrets and sensitive data:** Never commit API keys, tokens, credentials, or private/sensitive scan data in code, workflows, fixtures, or screenshots.
- **Keep PRs focused:** Address one bug, check, or enhancement per pull request rather than mixing unrelated changes.

---

## Testing Requirements

Testing helps ensure scan reliability, report accuracy, and workflow stability:

- **Run existing checks and tests:** Execute configured test, lint, or validation commands in `package.json` (and check workflow YAML syntax if editing GitHub Actions) before submitting a PR.
- **Add tests for new checks or fixes:** When adding or modifying scan logic, parsers, or report formatting, add tests or fixtures covering expected behavior and edge cases.
- **Inspect generated report output:** If your change affects HTML/CSS/JS reports or site files, verify that output renders cleanly, remains accessible, and does not introduce broken links or regressions.
- **Document what you tested:** List the commands you ran and any manual/fixture checks you performed in your pull request description.

---

## Reporting Bugs and Requesting Features

Before opening a new issue, search existing issues and pull requests to check whether the topic is already open.

### Reporting a Bug

Open a bug issue with:

- **A clear, descriptive title** summarizing the problem.
- **Steps to reproduce** from a clean state (including commands, configuration, or sample inputs).
- **Expected behavior** vs. **actual behavior** (including error messages, logs, or stack traces).
- **Environment details** (OS, runtime/Node version, browser or assistive technology if relevant to report viewing, and branch/commit).
- **Accessibility impact** if the bug affects keyboard navigation, screen readers, contrast, or readability.

### Requesting a Feature

Open a feature request with:

- **The problem or use case** you want to solve and why it matters for sustainability scanning or reporting.
- **Proposed behavior or solution**, including how it fits `open-susty-scans`.
- **Alternatives considered** and any trade-offs, performance/resource impacts, or compatibility notes.

---

## Submitting Changes (Pull Request Process)

1. **Create a branch** from the latest default branch (`main`):

```bash
git checkout main
git pull upstream main
git checkout -b feat/short-descriptive-name
```

2. **Make small, focused commits** with clear messages (for example, `fix: handle missing asset size in scan report`).
3. **Sync with `upstream/main`** and resolve any conflicts cleanly.
4. **Push to your fork**:

```bash
git push -u origin feat/short-descriptive-name
```

5. **Open a Pull Request** against `mgifford/open-susty-scans` (`main`):
   - Describe **what** changed and **why**.
   - Link any related issues (for example, `Closes #123` or `Related to #123`).
   - Summarize how you tested your changes.
   - Use **Draft** status while a PR is still in progress or needs early feedback.

---

## Code Review Process

Code review is a collaborative process focused on quality, clarity, and shared learning:

- **What reviewers look for:** Correctness, edge cases, adherence to repository conventions, test coverage, documentation clarity, sustainability/accuracy of scan logic, and accessibility of any web/report output.
- **Iterating on feedback:** Reviewers may ask questions, suggest improvements, or request changes. Respond thoughtfully, push updates to your branch, and let reviewers know when updates are ready.
- **Merging:** Once review comments are addressed and required checks pass, a maintainer will merge the PR.

---

## Community Guidelines and Communication Channels

### Inclusive & Welcoming Conduct

We want everyone—especially newcomers and people with disabilities—to feel respected, safe, and supported when contributing to `open-susty-scans`:

- Be kind, patient, and constructive in issues, pull requests, and discussions.
- Critique ideas and code, never people.
- Respect varied schedules, communication styles, and assistive technologies.
- Follow any `CODE_OF_CONDUCT.md` guidelines in the repository.

### Communication Channels

- **GitHub Issues:** Best for bug reports, feature requests, accessibility barriers, and focused questions about specific scan checks or workflows.
- **GitHub Pull Requests:** Best for discussing specific code, documentation, report, or workflow changes.
- **GitHub Discussions (if enabled):** Best for broader ideas, open-ended questions, and community brainstorming.

If you are contributing for the first time or need an accommodation to participate, mention it in your issue or pull request—we are glad to help you get started.
