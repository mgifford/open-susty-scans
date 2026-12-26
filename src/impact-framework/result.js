import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import yaml from "js-yaml";

const SCI_METHODOLOGY_URL = "https://sci.greensoftware.foundation/";
const SCI_SPEC_VERSION = "1.1.0";

const MODELED_ESTIMATE_METHOD_LABELS = Object.freeze({
  "operational-carbon": "operational carbon per page load; embodied carbon treated as 0",
  "estimated-carbon": "estimated carbon per page load; operational and embodied terms not reported"
});

function asNumber(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asSciNumber(value) {
  const number = asNumber(value);
  return number !== null && number >= 0 ? number : null;
}

function rawValueForRecord(value) {
  if (value === null || ["string", "number", "boolean"].includes(typeof value)) return value;
  return String(value);
}

function collectObservationCandidates(value, acc = []) {
  if (Array.isArray(value)) {
    for (const item of value) {
      collectObservationCandidates(item, acc);
    }
    return acc;
  }

  if (!value || typeof value !== "object") {
    return acc;
  }

  if (
    Object.prototype.hasOwnProperty.call(value, "estimated-carbon")
    || Object.prototype.hasOwnProperty.call(value, "operational-carbon")
    || Object.prototype.hasOwnProperty.call(value, "network/data/bytes")
  ) {
    acc.push(value);
  }

  for (const child of Object.values(value)) {
    collectObservationCandidates(child, acc);
  }

  return acc;
}

function pickBestObservation(document) {
  const candidates = collectObservationCandidates(document);
  return candidates.find((candidate) =>
    Object.prototype.hasOwnProperty.call(candidate, "estimated-carbon")
    || Object.prototype.hasOwnProperty.call(candidate, "operational-carbon")
  ) || candidates[0] || null;
}

function formatBytes(bytes) {
  if (typeof bytes !== "number" || Number.isNaN(bytes)) return "n/a";
  const units = ["B", "KB", "MB", "GB"];
  let current = bytes;
  let idx = 0;
  while (current >= 1024 && idx < units.length - 1) {
    current /= 1024;
    idx += 1;
  }
  return `${current.toFixed(2)} ${units[idx]}`;
}

function readJson(path, fallback) {
  if (!existsSync(path)) {
    return fallback;
  }

  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return fallback;
  }
}

export function parseImpactFrameworkResult(rawYaml, context = {}) {
  const document = yaml.load(rawYaml);
  const observation = pickBestObservation(document);

  if (!observation) {
    throw new Error("Unable to locate an IF output observation with carbon data.");
  }

  const transferBytes = asNumber(observation["network/data/bytes"]);
  const estimatedCarbonGrams = asNumber(observation["estimated-carbon"]);
  const operationalCarbonValue = asNumber(observation["operational-carbon"]);
  const operationalCarbonGrams = operationalCarbonValue ?? estimatedCarbonGrams;
  const modeledEstimateGrams = operationalCarbonGrams;
  const modeledEstimateMethod = operationalCarbonValue !== null
    ? "operational-carbon"
    : "estimated-carbon";
  const hasSciField = Object.prototype.hasOwnProperty.call(observation, "sci")
    && observation.sci !== undefined;
  const sourceSciScore = hasSciField ? asSciNumber(observation.sci) : null;
  const sciStatus = sourceSciScore !== null ? "reported" : hasSciField ? "invalid" : "not-calculated";
  const modeledEstimateMethodLabel = MODELED_ESTIMATE_METHOD_LABELS[modeledEstimateMethod];
  const normalizationNote = sciStatus === "reported"
    ? `Source-reported SCI from IF output; not validated. Modeled carbon estimate: ${modeledEstimateMethodLabel}. This is not an SCI result.`
    : sciStatus === "invalid"
      ? `Source SCI value is invalid and was not used; SCI not calculated. Modeled carbon estimate: ${modeledEstimateMethodLabel}. This is not an SCI result.`
      : `No source-reported SCI; SCI not calculated. Modeled carbon estimate: ${modeledEstimateMethodLabel}. This is not an SCI result.`;

  if (operationalCarbonGrams === null) {
    throw new Error("Unable to extract a carbon estimate from IF output.");
  }

  return {
    issueNumber: context.issueNumber ?? null,
    issueTitle: context.issueTitle ?? null,
    issueUrl: context.issueUrl ?? null,
    runId: context.runId ?? null,
    url: observation.url || context.url || null,
    scannedAt: observation.timestamp || context.scannedAt || new Date().toISOString(),
    duration: asNumber(observation.duration) ?? context.duration ?? 1,
    transferBytes,
    transferDisplay: formatBytes(transferBytes),
    operationalCarbonGrams,
    estimatedCarbonGrams,
    operationalCarbonDisplay: `${operationalCarbonGrams.toFixed(6)} gCO2e`,
    normalizedCarbonGrams: operationalCarbonGrams,
    normalizedCarbonDisplay: `${operationalCarbonGrams.toFixed(6)} gCO2e/page load`,
    modeledEstimateGrams,
    modeledEstimateMethod,
    modeledEstimateMethodLabel,
    sciScore: sourceSciScore,
    sciDisplay: sciStatus === "reported"
      ? `${sourceSciScore.toFixed(6)} gCO2e/page load — source-reported${sourceSciScore === 0 ? " zero" : ""}; needs validation`
      : sciStatus === "invalid" ? "Invalid source value" : "Not calculated",
    sciStatus,
    sciSource: hasSciField ? "if-output" : null,
    sciRequiresValidation: sciStatus === "reported",
    sciRawValue: hasSciField ? rawValueForRecord(observation.sci) : null,
    usedDirectSciValue: sciStatus === "reported",
    normalizationNote,
    greenWebHost: typeof observation["green-web-host"] === "boolean" ? observation["green-web-host"] : null,
    sourceFields: {
      estimatedCarbonField: estimatedCarbonGrams,
      operationalCarbonField: operationalCarbonValue,
      sciField: hasSciField ? observation.sci : null,
      sciFieldParsed: sourceSciScore
    }
  };
}

/**
 * Describe the separately reported modeled estimate and source-reported SCI.
 *
 * New records carry explicit status fields. Older feed rows have no source
 * flag, so their numeric `sciScore` is kept visible as an unclassified legacy
 * value instead of being presented as a source-reported SCI.
 */
export function describeImpactMetrics(record = {}) {
  const estimateValue = asNumber(record.modeledEstimateGrams) ?? asNumber(record.normalizedCarbonGrams);
  const modeledEstimateMethod = record.modeledEstimateMethod === "operational-carbon"
    || record.modeledEstimateMethod === "estimated-carbon"
    ? record.modeledEstimateMethod
    : null;
  const modeledEstimateMethodLabel = modeledEstimateMethod
    ? MODELED_ESTIMATE_METHOD_LABELS[modeledEstimateMethod]
    : null;

  let sciStatus = record.sciStatus;
  if (!["reported", "invalid", "not-calculated"].includes(sciStatus)) {
    const hasLegacyNumericScore = asSciNumber(record.sciScore) !== null;
    if (hasLegacyNumericScore && (record.sciSource === "if-output" || record.usedDirectSciValue === true)) {
      sciStatus = "reported";
    } else if (hasLegacyNumericScore && record.usedDirectSciValue === false) {
      sciStatus = "not-calculated";
    } else if (hasLegacyNumericScore) {
      sciStatus = "legacy";
    } else {
      sciStatus = "not-calculated";
    }
  }
  if (sciStatus === "reported" && asSciNumber(record.sciScore) === null) {
    sciStatus = "invalid";
  }

  const sciScore = asSciNumber(record.sciScore);
  const legacyValue = sciStatus === "legacy" ? sciScore : null;
  const sciDisplay = sciStatus === "reported"
    ? `${sciScore.toFixed(6)} gCO2e/page load — source-reported${sciScore === 0 ? " zero" : ""}; needs validation`
    : sciStatus === "invalid"
      ? "Invalid source value"
      : sciStatus === "legacy"
        ? `Legacy value (source not recorded): ${legacyValue.toFixed(6)} gCO2e/page load; needs validation`
        : "Not calculated";

  return {
    modeledEstimate: {
      value: estimateValue,
      display: estimateValue === null ? "n/a" : `${estimateValue.toFixed(6)} gCO2e/page load`,
      method: modeledEstimateMethod,
      methodLabel: modeledEstimateMethodLabel,
      methodDisplay: modeledEstimateMethodLabel ?? "not recorded (legacy)"
    },
    sci: {
      status: sciStatus,
      value: sciStatus === "reported" ? sciScore : null,
      display: sciDisplay,
      source: sciStatus === "reported" ? "if-output" : null,
      requiresValidation: sciStatus === "reported" || sciStatus === "legacy",
      legacyValue
    },
    note: typeof record.normalizationNote === "string"
      ? record.normalizationNote
      : "This is a modeled carbon estimate, not an SCI result."
  };
}

export function updateImpactDataFeed(feedPath, summary) {
  const existing = readJson(feedPath, { version: 1, items: [] });
  const items = Array.isArray(existing.items) ? existing.items : [];
  const nextItem = {
    issueNumber: summary.issueNumber,
    issueTitle: summary.issueTitle,
    issueUrl: summary.issueUrl,
    runId: summary.runId,
    url: summary.url,
    scannedAt: summary.scannedAt,
    transferBytes: summary.transferBytes,
    operationalCarbonGrams: summary.operationalCarbonGrams,
    estimatedCarbonGrams: summary.estimatedCarbonGrams,
    sciScore: summary.sciScore,
    sciStatus: summary.sciStatus,
    sciSource: summary.sciSource,
    sciRequiresValidation: summary.sciRequiresValidation,
    sciRawValue: summary.sciRawValue ?? null,
    usedDirectSciValue: summary.usedDirectSciValue,
    normalizedCarbonGrams: summary.normalizedCarbonGrams,
    modeledEstimateGrams: summary.modeledEstimateGrams,
    modeledEstimateMethod: summary.modeledEstimateMethod,
    modeledEstimateMethodLabel: summary.modeledEstimateMethodLabel,
    greenWebHost: summary.greenWebHost,
    normalizationNote: summary.normalizationNote
  };

  const deduped = items.filter((item) => !(item.issueNumber === nextItem.issueNumber && item.runId === nextItem.runId));
  deduped.push(nextItem);
  deduped.sort((a, b) => String(b.scannedAt || "").localeCompare(String(a.scannedAt || "")));

  const payload = {
    version: 1,
    updatedAt: new Date().toISOString(),
    items: deduped
  };

  mkdirSync(dirname(feedPath), { recursive: true });
  writeFileSync(feedPath, JSON.stringify(payload, null, 2) + "\n", "utf8");
  return payload;
}

export function renderImpactFrameworkIssueComment(summary, links = {}) {
  const metrics = describeImpactMetrics(summary);
  const rows = [
    ["URL", summary.url || "n/a"],
    ["Modeled carbon estimate", metrics.modeledEstimate.display],
    ["Modeled estimate method", metrics.modeledEstimate.methodDisplay],
    ["Source-reported SCI", metrics.sci.display],
    ["Transfer Size", summary.transferDisplay],
    ["Green Hosting", summary.greenWebHost === null ? "n/a" : (summary.greenWebHost ? "Yes" : "No")]
  ];

  const details = [
    "## Impact Framework Scan Result",
    "",
    "| Metric | Value |",
    "| --- | --- |",
    ...rows.map(([metric, value]) => `| ${metric} | ${value} |`),
    "",
    `SCI methodology: ${SCI_METHODOLOGY_URL} (SCI ${SCI_SPEC_VERSION})`,
    `Reporting note: ${metrics.note}`,
    "",
    "A modeled carbon estimate is not an SCI result. SCI 1.1.0 requires operational and embodied terms, scope and a functional unit."
  ];

  if (links.manifestUrl || links.resultUrl || links.summaryUrl || links.feedUrl) {
    details.push("");
    details.push("### Reproducibility");
    if (links.manifestUrl) details.push(`- Manifest: ${links.manifestUrl}`);
    if (links.resultUrl) details.push(`- IF output: ${links.resultUrl}`);
    if (links.summaryUrl) details.push(`- Parsed summary: ${links.summaryUrl}`);
    if (links.feedUrl) details.push(`- JSON feed: ${links.feedUrl}`);
  }

  return details.join("\n");
}
