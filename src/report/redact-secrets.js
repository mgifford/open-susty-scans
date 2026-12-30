const GOOGLE_API_KEY_PATTERN = /\bAIza[0-9A-Za-z_-]{30,}\b/g;
const SENSITIVE_QUERY_PARAM_PATTERN =
  /([?&](?:[A-Za-z0-9_.-]*(?:key|token|secret|password|passwd|signature|credential|auth|csrf|xsrf|nonce)))=([^&#\s]*)/gi;

/**
 * Remove credential-shaped values from a string before it is persisted.
 * Reports keep the URL shape (for provenance) but never the secret value.
 */
export function redactSecretsInText(value) {
  return String(value)
    .replace(GOOGLE_API_KEY_PATTERN, "REDACTED_GOOGLE_API_KEY")
    .replace(SENSITIVE_QUERY_PARAM_PATTERN, "$1=REDACTED");
}

/** Return a deep copy of a report with credential-shaped strings redacted. */
export function redactSecretsDeep(value) {
  if (typeof value === "string") {
    return redactSecretsInText(value);
  }
  if (Array.isArray(value)) {
    return value.map(redactSecretsDeep);
  }
  if (value && typeof value === "object") {
    const copy = {};
    for (const [key, child] of Object.entries(value)) {
      copy[key] = redactSecretsDeep(child);
    }
    return copy;
  }
  return value;
}
