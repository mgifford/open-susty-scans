import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

export const MAX_SCAN_URLS = 500;

const blockedAddresses = new BlockList();
const BLOCKED_IPV4_SUBNETS = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4]
];
const BLOCKED_IPV6_SUBNETS = [
  ["::", 128],
  ["::1", 128],
  ["100::", 64],
  ["2001:db8::", 32],
  ["2001:10::", 28],
  ["fc00::", 7],
  ["fe80::", 10],
  ["fec0::", 10],
  ["ff00::", 8],
  ["64:ff9b::", 96],
  ["2002::", 16]
];

for (const [network, prefix] of BLOCKED_IPV4_SUBNETS) {
  blockedAddresses.addSubnet(network, prefix, "ipv4");
}
for (const [network, prefix] of BLOCKED_IPV6_SUBNETS) {
  blockedAddresses.addSubnet(network, prefix, "ipv6");
}

const BLOCKED_HOSTNAME_SUFFIXES = [".localhost", ".local", ".internal", ".home.arpa"];

function bareHostname(hostname) {
  return hostname.startsWith("[") && hostname.endsWith("]") ? hostname.slice(1, -1) : hostname;
}

/**
 * True only for globally routable IPv4/IPv6 addresses. Node's BlockList also
 * matches IPv4-mapped IPv6 addresses against the IPv4 subnets above.
 */
export function isPublicIpAddress(address) {
  const family = isIP(address);
  if (family === 4) return !blockedAddresses.check(address, "ipv4");
  if (family === 6) return !blockedAddresses.check(address, "ipv6");
  return false;
}

/**
 * Validate that a URL is HTTP(S), has no embedded credentials, and resolves
 * only to globally routable addresses. Lookup failures fail closed.
 */
export async function validatePublicUrl(rawUrl, { lookupFn = lookup } = {}) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl));
  } catch {
    return { valid: false, reason: "Invalid URL" };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { valid: false, reason: "Only http and https URLs can be scanned" };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, reason: "URLs with embedded credentials are not allowed" };
  }

  const hostname = bareHostname(parsed.hostname).toLowerCase();
  if (!hostname) {
    return { valid: false, reason: "URL has no hostname" };
  }
  if (
    hostname === "localhost"
    || BLOCKED_HOSTNAME_SUFFIXES.some((suffix) => hostname.endsWith(suffix))
  ) {
    return { valid: false, reason: "Local hostnames are not allowed" };
  }

  let addresses;
  if (isIP(hostname)) {
    addresses = [hostname];
  } else {
    try {
      const results = await lookupFn(hostname, { all: true, verbatim: true });
      addresses = (Array.isArray(results) ? results : [results])
        .map((result) => (typeof result === "string" ? result : result?.address))
        .filter(Boolean);
    } catch {
      return { valid: false, reason: "Hostname could not be resolved" };
    }
  }

  if (addresses.length === 0) {
    return { valid: false, reason: "Hostname did not resolve to any address" };
  }

  const blockedAddress = addresses.find((address) => !isPublicIpAddress(address));
  if (blockedAddress) {
    return { valid: false, reason: `URL resolves to a non-public address (${blockedAddress})` };
  }

  return { valid: true, reason: "" };
}

export async function filterPublicUrls(urls, options = {}) {
  const accepted = [];
  const rejected = [];
  for (const url of urls) {
    const result = await validatePublicUrl(url, options);
    if (result.valid) {
      accepted.push(url);
    } else {
      rejected.push({ url, reason: result.reason });
    }
  }
  return { accepted, rejected };
}
