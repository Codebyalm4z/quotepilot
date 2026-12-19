/**
 * Redacts personal identifiers (emails, Indian phone numbers, long numeric IDs)
 * before sending customer enquiry text to an external AI provider.
 */
export function redactSensitiveInfo(message: string): {
  redactedText: string;
  redactionApplied: boolean;
} {
  let redacted = message;
  let changed = false;

  // Email addresses
  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  if (emailRegex.test(redacted)) {
    redacted = redacted.replace(emailRegex, "[REDACTED_EMAIL]");
    changed = true;
  }

  // Indian mobile/phone numbers (+91 / 0 / 10-digit starting 6-9)
  const phoneRegex = /(?:\+91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}\b/g;
  if (phoneRegex.test(redacted)) {
    redacted = redacted.replace(phoneRegex, "[REDACTED_PHONE]");
    changed = true;
  }

  // Bank account / Aadhaar-like long numeric sequences (12+ digits)
  const longDigitRegex = /\b\d{12,18}\b/g;
  if (longDigitRegex.test(redacted)) {
    redacted = redacted.replace(longDigitRegex, "[REDACTED_NUMBER]");
    changed = true;
  }

  // GSTIN (15-char alphanumeric tax ID)
  const gstinRegex = /\b[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}\b/gi;
  if (gstinRegex.test(redacted)) {
    redacted = redacted.replace(gstinRegex, "[REDACTED_GSTIN]");
    changed = true;
  }

  return {
    redactedText: redacted,
    redactionApplied: changed,
  };
}
