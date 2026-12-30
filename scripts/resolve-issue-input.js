#!/usr/bin/env node
import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export function parseWorkflowIssueInput(rawInput, repository) {
  const input = String(rawInput || "").trim();
  if (!input) {
    throw new Error("issue_url input is required for workflow_dispatch");
  }
  if (/[\u0000-\u001f\u007f]/.test(input)) {
    throw new Error("issue_url input contains control characters");
  }

  const candidate = /^[0-9]+$/.test(input)
    ? `https://github.com/${repository}/issues/${input}`
    : input;

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error("issue_url input is not a valid URL");
  }

  if (parsed.protocol !== "https:" || parsed.hostname !== "github.com" || parsed.username || parsed.password) {
    throw new Error("issue_url input must be an https://github.com issue URL or a plain issue number");
  }

  const match = parsed.pathname.match(/^\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/issues\/([0-9]+)\/?$/);
  const issueNumber = match ? Number(match[3]) : 0;
  if (!match || !Number.isSafeInteger(issueNumber) || issueNumber <= 0) {
    throw new Error("issue_url input must match https://github.com/<owner>/<repo>/issues/<number>");
  }

  return {
    issueNumber,
    issueUrl: `https://github.com/${match[1]}/${match[2]}/issues/${issueNumber}`
  };
}

function writeGithubOutputs(outputs) {
  if (!process.env.GITHUB_OUTPUT) {
    throw new Error("GITHUB_OUTPUT is not set");
  }
  appendFileSync(
    process.env.GITHUB_OUTPUT,
    `issue_number=${outputs.issueNumber}\nissue_url=${outputs.issueUrl}\n`,
    "utf8"
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const outputs = parseWorkflowIssueInput(process.env.INPUT_ISSUE_URL, process.env.REPOSITORY);
    writeGithubOutputs(outputs);
    console.log(`Resolved issue #${outputs.issueNumber}: ${outputs.issueUrl}`);
  } catch (error) {
    console.error(`::error::${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
