/** Conservative deterministic rejection, never a general confidentiality classifier. */
const PATTERNS = [
  /-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----/,
  /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/,
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/,
  /\bglpat-[A-Za-z0-9_-]{20,}\b/,
  /\bAIza[0-9A-Za-z_-]{30,}\b/,
  /\bnpm_[A-Za-z0-9]{30,}\b/,
  /\bsk-(?:ant-)?[A-Za-z0-9_-]{20,}\b/,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/,
  /\b(?:api[_-]?(?:key|token)|access[_-]?token|refresh[_-]?token|client[_-]?secret|password|authorization)\s*["']?\s*[:=]\s*["']?(?:bearer\s+)?(?!<|\$\{|\[REDACTED\]|redacted\b)[^\s"'`,;}{]{8,}/i,
  /\b(?:Bearer|Basic)\s+[A-Za-z0-9+/_=.\-]{16,}/i,
  /https?:\/\/[^\s/:]+:[^\s/@]+@/i,
];

export function assertNoSecrets(value: unknown): void {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  if (PATTERNS.some((pattern) => pattern.test(text ?? ""))) {
    throw new Error("Recognizable secret detected. No submitted values are returned or persisted; sanitize the material and retry.");
  }
}
