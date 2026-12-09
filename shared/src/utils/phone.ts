/**
 * Normalizes Indian mobile numbers cleanly while still permitting E.164 international format.
 * Examples:
 * - "9876543210" -> "+919876543210"
 * - "098765 43210" -> "+919876543210"
 * - "+91 98765-43210" -> "+919876543210"
 */
export function normalizeIndianPhone(raw: string): string {
  const trimmed = raw.trim();
  const stripped = trimmed.replace(/[\s\-()]/g, '');

  if (/^[6-9]\d{9}$/.test(stripped)) {
    return `+91${stripped}`;
  }
  if (/^0[6-9]\d{9}$/.test(stripped)) {
    return `+91${stripped.slice(1)}`;
  }
  if (/^91[6-9]\d{9}$/.test(stripped)) {
    return `+${stripped}`;
  }
  if (/^\+91[6-9]\d{9}$/.test(stripped)) {
    return stripped;
  }
  if (/^\+\d{8,15}$/.test(stripped)) {
    return stripped;
  }
  return trimmed;
}

export function isValidPhone(raw: string): boolean {
  const normalized = normalizeIndianPhone(raw);
  return /^\+\d{10,15}$/.test(normalized);
}

export function formatPhoneDisplay(raw: string | null | undefined): string {
  if (!raw) return '—';
  const normalized = normalizeIndianPhone(raw);
  if (/^\+91\d{10}$/.test(normalized)) {
    const local = normalized.slice(3);
    return `+91 ${local.slice(0, 5)} ${local.slice(5)}`;
  }
  return normalized;
}
