export function containsMarkup(value: string): boolean {
  return /<\/?[a-z][^>]*>|<![a-z-][^>]*>/i.test(value);
}

const credentialPatterns = [
  /\bauthorization["']?\s*:\s*["']?bearer\s+[a-z0-9._~+/-]+/i,
  // Require a substantial token-shaped value when the header context is absent.
  /\bbearer\s+[a-z0-9][a-z0-9._~+/-]{14,}[a-z0-9]/i,
  /-----BEGIN (?:[A-Z]+ )*(?:PRIVATE KEY|CERTIFICATE)-----/i,
  /\b(?:client[-_ ]?secret|account[-_ ]?key|shared[-_ ]?access[-_ ]?(?:key|signature)|(?:access|refresh|id|sas)[-_ ]?token|api[-_ ]?key|secret|password|token|sig)["']?\s*[:=]\s*\S/i,
  /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/,
];

export function containsCredential(value: string): boolean {
  const normalized = value.normalize('NFKC').replace(/\p{Cf}/gu, '');
  return credentialPatterns.some(
    (pattern) => pattern.test(value) || pattern.test(normalized),
  );
}
