#!/usr/bin/env node
import { resolve } from "node:path";
import { dedupeUrls, loadUrlsFromFile, loadUrlsFromIssueBodyFile, parseIssueBodyForUrls } from "./intake/urls.js";
import { fetchIssueBodyFromGitHubUrl } from "./intake/github.js";
import { discoverUrls, extractBaseUrlFromTitle } from "./intake/discover.js";
import { filterPublicUrls, MAX_SCAN_URLS, validatePublicUrl } from "./intake/public-url.js";
import { fetchWsgGuidelines, indexGuidelinesByUrl } from "./wsg/client.js";
import { scanUrls } from "./scan/lighthouse.js";
import { buildReportBundle, writeReports } from "./report/generate.js";

function reportRejectedUrls(rejected) {
  for (const { url, reason } of rejected.slice(0, 20)) {
    console.error(`[security] Skipping ${url}: ${reason}`);
  }
  if (rejected.length > 20) {
    console.error(`[security] ${rejected.length - 20} additional URL(s) skipped.`);
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    return;
  }

  let scanTitle = args.title || null;
  const outputDir = resolve(args.output || "./reports/latest");

  let issueNumber = args.issueNumber;
  let issueDerivedTitle = null;
  let issueBody = null;

  let urls = [];
  if (args.issueUrl) {
    const issue = await fetchIssueBodyFromGitHubUrl(args.issueUrl);
    urls = loadUrlsFromIssueBodyText(issue.body);
    issueNumber = issueNumber || issue.issueNumber;
    issueDerivedTitle = issue.title;
    issueBody = issue.body;
  } else if (args.issueFile) {
    urls = loadUrlsFromIssueBodyFile(resolve(args.issueFile));
  } else if (args.urlsFile) {
    urls = loadUrlsFromFile(resolve(args.urlsFile));
  }

  scanTitle = scanTitle || issueDerivedTitle || "WSG Sustainability Scan";

  // Never let issue content or a URL list make a privileged runner probe
  // loopback, private, link-local or otherwise non-public addresses.
  urls = dedupeUrls(urls);
  if (urls.length > MAX_SCAN_URLS) {
    console.error(`[security] Limiting scan to the first ${MAX_SCAN_URLS} of ${urls.length} supplied URLs.`);
    urls = urls.slice(0, MAX_SCAN_URLS);
  }
  const initialUrlCheck = await filterPublicUrls(urls);
  reportRejectedUrls(initialUrlCheck.rejected);
  urls = initialUrlCheck.accepted;

  // When no explicit URLs were provided, attempt automatic discovery from the
  // base URL embedded in the issue title (e.g. "SCAN: https://www.gsa.gov/"
  // or "SCAN: gsa.gov").
  if (urls.length === 0 && issueDerivedTitle) {
    const baseUrl = extractBaseUrlFromTitle(issueDerivedTitle);
    if (baseUrl) {
      const baseUrlCheck = await validatePublicUrl(baseUrl);
      if (!baseUrlCheck.valid) {
        console.error(`[security] Skipping discovery for ${baseUrl}: ${baseUrlCheck.reason}`);
      } else {
        const discovered = await discoverUrls(baseUrl, issueBody);
        const discoveredUrlCheck = await filterPublicUrls(dedupeUrls(discovered));
        reportRejectedUrls(discoveredUrlCheck.rejected);
        urls = discoveredUrlCheck.accepted;
        // Fallback: if discovery returned nothing (e.g. site blocked crawlers or
        // sitemap was empty), scan at least the base URL from the title itself.
        if (urls.length === 0) {
          console.error(`[discover] Discovery returned no URLs; falling back to base URL: ${baseUrl}`);
          urls = [baseUrl];
        }
      }
    }
  }

  if (urls.length === 0) {
    throw new Error("No URLs were found. Use --urls-file, --issue-file, or --issue-url.");
  }
  if (urls.length > MAX_SCAN_URLS) {
    console.error(`[security] Limiting scan to the first ${MAX_SCAN_URLS} of ${urls.length} URLs.`);
    urls = urls.slice(0, MAX_SCAN_URLS);
  }

  const wsgData = await fetchWsgGuidelines();
  const wsgIndex = indexGuidelinesByUrl(wsgData);
  const scanResults = await scanUrls(urls);

  const report = buildReportBundle({
    scanTitle,
    issueNumber: issueNumber || null,
    urls,
    results: scanResults,
    wsgIndex
  });

  const paths = writeReports(report, outputDir);

  console.log(JSON.stringify({
    ok: true,
    scanTitle,
    outputDir,
    urls: urls.length,
    files: paths
  }, null, 2));
}

function parseArgs(args) {
  const out = {};
  for (let i = 0; i < args.length; i += 1) {
    const key = args[i];
    const value = args[i + 1];
    switch (key) {
      case "--help":
      case "-h":
        out.help = true;
        break;
      case "--urls-file":
        out.urlsFile = value;
        i += 1;
        break;
      case "--issue-file":
        out.issueFile = value;
        i += 1;
        break;
      case "--issue-url":
        out.issueUrl = value;
        i += 1;
        break;
      case "--title":
        out.title = value;
        i += 1;
        break;
      case "--output":
        out.output = value;
        i += 1;
        break;
      case "--issue-number":
        out.issueNumber = Number(value);
        i += 1;
        break;
      default:
        break;
    }
  }
  return out;
}

function printHelp() {
  console.log(`Usage:\n  npm run scan -- --urls-file urls.txt --title "My Scan"\n  npm run scan -- --issue-file issue.md --issue-number 12 --title "SCAN: Gov site"\n  npm run scan -- --issue-url https://github.com/owner/repo/issues/1 --title "SCAN: Gov site"\n\nOptions:\n  --urls-file <path>     Text file with URLs, one per line (or comma separated)\n  --issue-file <path>    Markdown issue body file containing a # URLs section\n  --issue-url <url>      GitHub issue URL to fetch and parse for URLs\n  --issue-number <n>     Optional issue number to include in report metadata\n  --title <text>         Scan title\n  --output <dir>         Output folder (default: ./reports/latest)\n  --help                 Show help\n`);
}

function loadUrlsFromIssueBodyText(rawIssueBody) {
  return dedupeUrls(parseIssueBodyForUrls(rawIssueBody || ""));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
