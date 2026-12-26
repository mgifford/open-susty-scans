import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import yaml from "js-yaml";

import {
  describeImpactMetrics,
  parseImpactFrameworkResult,
  renderImpactFrameworkIssueComment,
  updateImpactDataFeed
} from "../src/impact-framework/result.js";
import { buildImpactFrameworkHtml } from "../src/report/build-impact-framework-site.js";

const BASE_OBSERVATION = {
  url: "https://example.org/report",
  timestamp: "2026-12-26T17:00:00.000Z",
  duration: 1,
  "network/data/bytes": 1234,
  "green-web-host": true
};

function summaryFor(extra = {}, context = {}) {
  const observation = { ...BASE_OBSERVATION, ...extra };
  return parseImpactFrameworkResult(yaml.dump([observation]), {
    issueNumber: 63,
    issueTitle: "SCAN: SCI reporting fixture",
    issueUrl: "https://github.com/mgifford/open-susty-scans/issues/63",
    runId: "test-run",
    url: observation.url,
    ...context
  });
}

function htmlFor(summary) {
  return buildImpactFrameworkHtml([summary], "https://mgifford.github.io/open-susty-scans/", summary.scannedAt);
}

function feedRoundTrip(summary) {
  const directory = mkdtempSync(join(tmpdir(), "open-susty-scans-sci-feed-"));
  try {
    const feedPath = join(directory, "data.json");
    updateImpactDataFeed(feedPath, summary);
    return JSON.parse(readFileSync(feedPath, "utf8"));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

test("a modeled estimate is labeled by method and never becomes an SCI score", () => {
  const summary = summaryFor({ "estimated-carbon": 0.18, "operational-carbon": 0.18 });

  assert.equal(summary.modeledEstimateGrams, 0.18);
  assert.equal(summary.modeledEstimateMethod, "operational-carbon");
  assert.match(summary.modeledEstimateMethodLabel, /operational carbon per page load/);
  assert.equal(summary.sciScore, null);
  assert.equal(summary.sciStatus, "not-calculated");
  assert.equal(summary.sciSource, null);
  assert.equal(summary.usedDirectSciValue, false);
  assert.equal(summary.sciDisplay, "Not calculated");

  const markdown = renderImpactFrameworkIssueComment(summary);
  assert.match(markdown, /\| Modeled carbon estimate \| 0\.180000 gCO2e\/page load \|/);
  assert.match(markdown, /\| Modeled estimate method \| operational carbon per page load; embodied carbon treated as 0 \|/);
  assert.match(markdown, /\| Source-reported SCI \| Not calculated \|/);
  assert.match(markdown, /SCI 1\.1\.0/);
  assert.match(markdown, /A modeled carbon estimate is not an SCI result/);

  const html = htmlFor(summary);
  assert.match(html, /<th scope="col">Source-reported SCI<\/th>/);
  assert.match(html, /Method: operational carbon per page load; embodied carbon treated as 0/);
  assert.match(html, />Not calculated</);

  const feedItem = feedRoundTrip(summary).items[0];
  assert.equal(feedItem.sciScore, null);
  assert.equal(feedItem.sciStatus, "not-calculated");
  assert.equal(feedItem.sciSource, null);
  assert.equal(feedItem.modeledEstimateMethod, "operational-carbon");
  assert.equal(feedItem.usedDirectSciValue, false);
});

test("an explicit SCI with the same number stays distinct from the modeled estimate", () => {
  const summary = summaryFor({
    "estimated-carbon": 0.18,
    "operational-carbon": 0.18,
    sci: 0.18
  });

  assert.equal(summary.modeledEstimateGrams, 0.18);
  assert.equal(summary.sciScore, 0.18);
  assert.equal(summary.sciStatus, "reported");
  assert.equal(summary.sciSource, "if-output");
  assert.equal(summary.sciRequiresValidation, true);
  assert.equal(summary.usedDirectSciValue, true);
  assert.match(summary.sciDisplay, /^0\.180000 gCO2e\/page load — source-reported; needs validation$/);

  const markdown = renderImpactFrameworkIssueComment(summary);
  assert.match(markdown, /\| Modeled carbon estimate \| 0\.180000 gCO2e\/page load \|/);
  assert.match(markdown, /\| Source-reported SCI \| 0\.180000 gCO2e\/page load — source-reported; needs validation \|/);

  const html = htmlFor(summary);
  assert.match(html, /source-reported; needs validation/);
  assert.match(html, /Modeled carbon estimate/);

  const feedItem = feedRoundTrip(summary).items[0];
  assert.equal(feedItem.sciScore, 0.18);
  assert.equal(feedItem.sciStatus, "reported");
  assert.equal(feedItem.sciSource, "if-output");
  assert.equal(feedItem.sciRequiresValidation, true);
  assert.equal(feedItem.usedDirectSciValue, true);
});

test("an estimated zero is a modeled zero, not an SCI zero", () => {
  const summary = summaryFor({ "estimated-carbon": 0 });

  assert.equal(summary.modeledEstimateGrams, 0);
  assert.equal(summary.modeledEstimateMethod, "estimated-carbon");
  assert.match(summary.modeledEstimateMethodLabel, /estimated carbon per page load/);
  assert.equal(summary.sciScore, null);
  assert.equal(summary.sciStatus, "not-calculated");
  assert.equal(summary.sciDisplay, "Not calculated");

  assert.match(renderImpactFrameworkIssueComment(summary), /\| Source-reported SCI \| Not calculated \|/);
  assert.match(htmlFor(summary), /Method: estimated carbon per page load; operational and embodied terms not reported/);
});

test("an explicit zero is kept as a source value that needs validation", () => {
  const summary = summaryFor({ "estimated-carbon": 0, "operational-carbon": 0, sci: 0 });

  assert.equal(summary.sciScore, 0);
  assert.equal(summary.sciStatus, "reported");
  assert.equal(summary.sciSource, "if-output");
  assert.equal(summary.sciRequiresValidation, true);
  assert.equal(summary.usedDirectSciValue, true);
  assert.equal(summary.sciDisplay, "0.000000 gCO2e/page load — source-reported zero; needs validation");

  const markdown = renderImpactFrameworkIssueComment(summary);
  assert.match(markdown, /0\.000000 gCO2e\/page load — source-reported zero; needs validation/);
  assert.match(htmlFor(summary), /source-reported zero; needs validation/);
});

test("unknown and invalid SCI values are not used and the raw source value is kept", () => {
  for (const invalidValue of ["unknown", -1, null]) {
    const summary = summaryFor({ "estimated-carbon": 0.18, sci: invalidValue });

    assert.equal(summary.sciScore, null, `invalid value ${String(invalidValue)} must not be scored`);
    assert.equal(summary.sciStatus, "invalid");
    assert.equal(summary.sciSource, "if-output");
    assert.equal(summary.sciRequiresValidation, false);
    assert.equal(summary.usedDirectSciValue, false);
    assert.equal(summary.sciRawValue, invalidValue);
    assert.equal(summary.sciDisplay, "Invalid source value");
    assert.equal(summary.modeledEstimateGrams, 0.18);

    const markdown = renderImpactFrameworkIssueComment(summary);
    assert.match(markdown, /\| Source-reported SCI \| Invalid source value \|/);
    assert.match(markdown, /Source SCI value is invalid and was not used/);
    assert.match(htmlFor(summary), /Invalid source value/);
  }
});

test("legacy rows keep their old fields but are not presented as source-reported SCI", () => {
  const legacyItem = {
    issueNumber: 62,
    issueTitle: "Legacy row",
    issueUrl: "https://github.com/mgifford/open-susty-scans/issues/62",
    runId: "legacy-run",
    url: "https://example.org/legacy",
    scannedAt: "2026-12-20T17:00:00.000Z",
    transferBytes: 1234,
    operationalCarbonGrams: 0.18,
    sciScore: 0.18,
    normalizedCarbonGrams: 0.18,
    greenWebHost: true,
    normalizationNote: "Inferred as operational carbon per page load with embodied carbon treated as 0."
  };
  const metrics = describeImpactMetrics(legacyItem);
  assert.equal(metrics.sci.status, "legacy");
  assert.match(metrics.sci.display, /Legacy value \(source not recorded\): 0\.180000 gCO2e\/page load; needs validation/);
  assert.equal(metrics.modeledEstimate.methodDisplay, "not recorded (legacy)");

  const directory = mkdtempSync(join(tmpdir(), "open-susty-scans-sci-"));
  try {
    const feedPath = join(directory, "data.json");
    writeFileSync(feedPath, JSON.stringify({ version: 1, updatedAt: "2026-12-20T17:00:00.000Z", items: [legacyItem] }));
    const summary = summaryFor({ "estimated-carbon": 0.18, sci: 0 });
    const payload = updateImpactDataFeed(feedPath, summary);

    const storedLegacy = payload.items.find((item) => item.runId === "legacy-run");
    assert.equal(storedLegacy.sciScore, 0.18);
    assert.equal(Object.hasOwn(storedLegacy, "sciStatus"), false);
    assert.equal(Object.hasOwn(storedLegacy, "sciSource"), false);

    const storedNew = payload.items.find((item) => item.runId === "test-run");
    assert.equal(storedNew.sciScore, 0);
    assert.equal(storedNew.sciStatus, "reported");
    assert.equal(storedNew.sciSource, "if-output");
    assert.equal(storedNew.sciRequiresValidation, true);
    assert.equal(storedNew.usedDirectSciValue, true);
    assert.equal(storedNew.modeledEstimateMethod, "estimated-carbon");
    assert.match(storedNew.normalizationNote, /Source-reported SCI/);

    const persisted = JSON.parse(readFileSync(feedPath, "utf8"));
    assert.deepEqual(persisted.items.find((item) => item.runId === "legacy-run"), legacyItem);
    assert.equal(persisted.items.find((item) => item.runId === "test-run").sciStatus, "reported");

    const html = buildImpactFrameworkHtml(payload.items, "https://mgifford.github.io/open-susty-scans/", payload.updatedAt);
    assert.match(html, /Legacy value \(source not recorded\): 0\.180000 gCO2e\/page load; needs validation/);
    assert.match(html, /Method: not recorded \(legacy\)/);
    assert.match(html, /source-reported zero; needs validation/);

    const legacySummary = {
      ...legacyItem,
      transferDisplay: "1.21 KB",
      estimatedCarbonGrams: 0.18
    };
    const markdown = renderImpactFrameworkIssueComment(legacySummary);
    assert.match(markdown, /Legacy value \(source not recorded\): 0\.180000 gCO2e\/page load; needs validation/);
    assert.match(markdown, /\| Modeled estimate method \| not recorded \(legacy\) \|/);

    const legacyModeledSummary = { ...legacySummary, usedDirectSciValue: false };
    assert.equal(describeImpactMetrics(legacyModeledSummary).sci.status, "not-calculated");
    assert.match(renderImpactFrameworkIssueComment(legacyModeledSummary), /\| Source-reported SCI \| Not calculated \|/);

    const legacySourceSummary = { ...legacySummary, usedDirectSciValue: true };
    assert.equal(describeImpactMetrics(legacySourceSummary).sci.status, "reported");
    assert.match(renderImpactFrameworkIssueComment(legacySourceSummary), /source-reported; needs validation/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
