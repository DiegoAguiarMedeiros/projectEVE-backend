import crypto from 'crypto';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

/**
 * Generates a deterministic RFC 4122 UUID v5-like identifier from an arbitrary seed string.
 * Useful so offline clients and backend derive identical IDs for child records (e.g. entries, transfer pairs).
 */
export function deriveDeterministicUuid(seed: string): string {
  const hash = crypto.createHash('sha1').update(`projectEVE:${seed}`).digest();
  const bytes = Buffer.from(hash.subarray(0, 16));
  // Version 5
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  // Variant RFC 4122
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}
