import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import yaml from "js-yaml";

import { validatePublicUrl, filterPublicUrls, isPublicIpAddress } from "../src/intake/public-url.js";
import { isElectricityMapsUrl } from "../src/scan/lighthouse.js";
import { redactSecretsDeep, redactSecretsInText } from "../src/report/redact-secrets.js";
import { parseWorkflowIssueInput } from "../scripts/resolve-issue-input.js";
import { renderScanSuccessMessage } from "../submit.js";
import { fetchSitemapUrls } from "../src/intake/discover.js";

const GOOGLE_KEY = `AIza${"A".repeat(35)}`;

function lookupFrom(map) {
  return async (hostname) => {
    const value = map[hostname];
    if (!value) throw new Error(`ENOTFOUND ${hostname}`);
    return value;
  };
}

test("public URL validation rejects private, loopback, link-local and credential URLs", async () => {
  const lookupFn = lookupFrom({
    "public.example": [{ address: "93.184.216.34", family: 4 }],
    "private.example": [{ address: "10.1.2.3", family: 4 }],
    "mixed.example": [
      { address: "93.184.216.34", family: 4 },
      { address: "127.0.0.1", family: 4 }
    ],
    "localv6.example": [{ address: "fd00::1", family: 6 }]
  });

  for (const url of [
    "http://127.0.0.1/",
    "http://10.0.0.5/",
    "http://169.254.169.254/latest/meta-data/",
    "http://[::1]/",
    "http://[::ffff:127.0.0.1]/",
    "http://localhost/",
    "http://app.localhost/",
    "http://printer.local/",
    "http://service.internal/",
    "https://private.example/",
    "https://mixed.example/",
    "https://localv6.example/",
    "https://user:password@public.example/",
    "ftp://public.example/",
    "https://unresolvable.example/"
  ]) {
    const result = await validatePublicUrl(url, { lookupFn });
    assert.equal(result.valid, false, `${url} must be rejected`);
  }

  assert.equal((await validatePublicUrl("https://public.example/", { lookupFn })).valid, true);
  assert.equal((await validatePublicUrl("https://93.184.216.34/", { lookupFn })).valid, true);
  assert.equal(isPublicIpAddress("93.184.216.34"), true);
  assert.equal(isPublicIpAddress("::ffff:127.0.0.1"), false);
  assert.equal(isPublicIpAddress("not-an-ip"), false);
});

test("filterPublicUrls separates accepted and rejected URLs", async () => {
  const lookupFn = lookupFrom({ "ok.example": [{ address: "93.184.216.34", family: 4 }] });
  const result = await filterPublicUrls(
    ["https://ok.example/a", "http://127.0.0.1/", "https://ok.example/b"],
    { lookupFn }
  );
  assert.deepEqual(result.accepted, ["https://ok.example/a", "https://ok.example/b"]);
  assert.equal(result.rejected.length, 1);
  assert.equal(result.rejected[0].url, "http://127.0.0.1/");
});

test("Electricity Maps requests must be on the real domain or a subdomain", () => {
  assert.equal(isElectricityMapsUrl("https://api.electricitymaps.com/v3/carbon-intensity"), true);
  assert.equal(isElectricityMapsUrl("https://electricitymaps.com/"), true);
  assert.equal(isElectricityMapsUrl("https://evilelectricitymaps.com/"), false);
  assert.equal(isElectricityMapsUrl("https://electricitymaps.com.evil.example/"), false);
  assert.equal(isElectricityMapsUrl("not a url"), false);
});

test("workflow_dispatch issue input is validated and normalized before outputs", () => {
  assert.deepEqual(parseWorkflowIssueInput("42", "owner/repo"), {
    issueNumber: 42,
    issueUrl: "https://github.com/owner/repo/issues/42"
  });
  assert.deepEqual(parseWorkflowIssueInput("https://github.com/owner/repo/issues/7?ignored=1", "owner/repo"), {
    issueNumber: 7,
    issueUrl: "https://github.com/owner/repo/issues/7"
  });

  for (const input of [
    "",
    "42; echo pwned",
    "https://github.com/owner/repo/issues/42\nevil",
    "http://github.com/owner/repo/issues/42",
    "https://github.com.evil.example/owner/repo/issues/42",
    "https://github.com/owner/repo/issues/0",
    "https://github.com/owner/repo/issues/42/extra"
  ]) {
    assert.throws(() => parseWorkflowIssueInput(input, "owner/repo"), /issue_url|issue number|match/);
  }
});

test("report redaction removes Google API keys and sensitive query parameter values", () => {
  const input = {
    sampleUrl: `https://maps.googleapis.com/maps/api/js?key=${GOOGLE_KEY}&loading=async`,
    nested: [
      "https://api.mapbox.com/mapbox.js?access_token=pk.secret&v=2",
      "text with " + GOOGLE_KEY + " inside",
      { alternate: "plain value", count: 3, flag: false }
    ]
  };
  const copy = redactSecretsDeep(input);

  assert.equal(copy.sampleUrl, "https://maps.googleapis.com/maps/api/js?key=REDACTED&loading=async");
  assert.equal(copy.nested[0], "https://api.mapbox.com/mapbox.js?access_token=REDACTED&v=2");
  assert.equal(copy.nested[1], "text with REDACTED_GOOGLE_API_KEY inside");
  assert.deepEqual(copy.nested[2], input.nested[2]);
  assert.equal(input.sampleUrl.includes(GOOGLE_KEY), true, "input must not be mutated");
  assert.equal(redactSecretsInText("nothing secret here"), "nothing secret here");
  assert.equal(redactSecretsInText(GOOGLE_KEY).includes(GOOGLE_KEY), false);
  assert.equal(
    redactSecretsInText("https://example.test/form?centralauthlogintoken=abc&usesul3=1"),
    "https://example.test/form?centralauthlogintoken=REDACTED&usesul3=1"
  );
  assert.equal(
    redactSecretsInText("https://cdn.example.test/a.png?X-Amz-Credential=AKIA123%2Fscope&X-Amz-Signature=deadbeef"),
    "https://cdn.example.test/a.png?X-Amz-Credential=REDACTED&X-Amz-Signature=REDACTED"
  );
});

test("success message puts the untrusted scan title in text nodes, not HTML", () => {
  class FakeNode {
    constructor(tagName, ownerDocument) {
      this.tagName = tagName;
      this.ownerDocument = ownerDocument;
      this.children = [];
      this.text = "";
      this.href = "";
      this.target = "";
      this.rel = "";
    }

    set textContent(value) {
      this.text = String(value);
      this.children = [];
    }

    get textContent() {
      return this.text + this.children.map((child) => (typeof child === "string" ? child : child.textContent)).join("");
    }

    append(...children) {
      this.children.push(...children);
    }

    replaceChildren(...children) {
      this.text = "";
      this.children = children;
    }
  }

  const doc = { createElement: (tagName) => new FakeNode(tagName, doc) };
  const container = new FakeNode("div", doc);
  const hostileTitle = '<img src=x onerror="alert(1)">';
  const githubUrl = "https://github.com/owner/repo/issues/new?title=SCAN";

  renderScanSuccessMessage(container, hostileTitle, githubUrl);

  const [redirect, title, fallback] = container.children;
  const strong = title.children[1];
  assert.equal(strong.textContent, `SCAN: ${hostileTitle}`);
  assert.equal(strong.children.length, 0);
  assert.equal(redirect.textContent, "Redirecting to GitHub to create your scan request…");
  assert.equal(fallback.children[1].href, githubUrl);
  assert.equal(fallback.children[1].rel, "noopener noreferrer");
});

test("robots.txt sitemap directives cannot redirect fetching to another origin", async () => {
  const originalFetch = globalThis.fetch;
  const requested = [];
  globalThis.fetch = async (url) => {
    requested.push(String(url));
    const body = String(url).endsWith("/robots.txt")
      ? "Sitemap: https://evil.example/sitemap.xml\n"
      : '<?xml version="1.0"?><urlset><url><loc>https://public.example/page</loc></url></urlset>';
    return new Response(body, { status: 200, headers: { "content-type": "application/xml" } });
  };

  try {
    const urls = await fetchSitemapUrls("https://public.example/");
    assert.deepEqual(urls, ["https://public.example/page"]);
    assert.equal(requested.some((url) => url.startsWith("https://evil.example/")), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("workflow run blocks do not interpolate user-controlled dispatch inputs or scan outputs", () => {
  for (const file of ["scan-and-publish.yml", "energy.yml", "impact-framework-scan.yml"]) {
    const workflow = yaml.load(readFileSync(new URL(`../.github/workflows/${file}`, import.meta.url), "utf8"));
    for (const job of Object.values(workflow.jobs || {})) {
      for (const step of job.steps || []) {
        if (typeof step.run !== "string") continue;
        assert.doesNotMatch(
          step.run,
          /\$\{\{\s*(?:inputs\.|steps\.ctx\.outputs\.issue_(?:url|number)|github\.event\.issue\.(?:title|body))/,
          `${file}: ${step.name} must pass user-controlled values through env`
        );
      }
    }
  }
});

test("scan workflows install Chrome and the IF workflow verifies its result file", () => {
  for (const file of ["scan-and-publish.yml", "scan-issue-queue.yml"]) {
    const workflow = yaml.load(readFileSync(new URL(`../.github/workflows/${file}`, import.meta.url), "utf8"));
    const steps = Object.values(workflow.jobs).flatMap((job) => job.steps || []);
    assert.ok(steps.some((step) => step.run === "npx puppeteer browsers install chrome"), `${file} must install Chrome`);
  }

  const workflow = yaml.load(
    readFileSync(new URL("../.github/workflows/impact-framework-scan.yml", import.meta.url), "utf8")
  );
  const steps = Object.values(workflow.jobs).flatMap((job) => job.steps || []);
  const installStep = steps.find((step) => step.name === "Install Impact Framework CLI and plugins");
  const browserStep = steps.find((step) => step.name === "Install Chrome for IF webpage plugins");
  const runStep = steps.find((step) => step.name === "Run Impact Framework");
  const workflowText = readFileSync(new URL("../.github/workflows/impact-framework-scan.yml", import.meta.url), "utf8");
  assert.match(installStep.run, /npm install -g .*@tngtech\/if-webpage-plugins/);
  assert.match(browserStep.run, /@tngtech\/if-webpage-plugins\/node_modules\/puppeteer\/install\.mjs/);
  assert.match(runStep.run, /sysctl -w kernel\.apparmor_restrict_unprivileged_userns=0/);
  assert.match(runStep.run, /test -s \.\/\.tmp\/impact-framework\/result\.yaml/);
  assert.doesNotMatch(workflowText, /result\.yml/, "if-run writes a .yaml output even when given .yml");
  assert.equal(runStep["continue-on-error"], true);
});
