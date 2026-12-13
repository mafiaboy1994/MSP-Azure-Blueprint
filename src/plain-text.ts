export function containsMarkup(value: string): boolean {
  return /<\/?[a-z][^>]*>|<![a-z-][^>]*>/i.test(value);
}

const credentialPatterns = [
  /\bbearer\s+\S/i,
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
