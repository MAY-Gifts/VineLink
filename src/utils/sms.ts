export interface SmsMetrics {
  charCount: number;
  segments: number;
  encoding: 'GSM-7' | 'Unicode';
  perSegmentLimit: number;
}

export interface PreparedRecipients {
  valid: string[];
  invalid: string[];
  duplicatesRemoved: number;
}

// Standard GSM 03.38 basic character set + extension characters
const GSM7_BASIC_CHARS = new Set(
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞ ÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà"
    .split('')
);
const GSM7_EXT_CHARS = new Set('^{}\\[~]|€'.split(''));

export function isGsm7Message(message: string): boolean {
  for (const ch of message) {
    if (!GSM7_BASIC_CHARS.has(ch) && !GSM7_EXT_CHARS.has(ch)) {
      return false;
    }
  }
  return true;
}

export function countGsm7Septets(message: string): number {
  let count = 0;
  for (const ch of message) {
    count += GSM7_EXT_CHARS.has(ch) ? 2 : 1;
  }
  return count;
}

export function calculateSmsMetrics(message: string): SmsMetrics {
  if (!message) {
    return {
      charCount: 0,
      segments: 0,
      encoding: 'GSM-7',
      perSegmentLimit: 160,
    };
  }

  const gsm7 = isGsm7Message(message);
  if (gsm7) {
    const septets = countGsm7Septets(message);
    const segments = septets <= 160 ? 1 : Math.ceil(septets / 153);
    return {
      charCount: septets,
      segments,
      encoding: 'GSM-7',
      perSegmentLimit: septets <= 160 ? 160 : 153,
    };
  }

  // UCS-2 / Unicode encoding uses UTF-16 code unit length
  const codeUnits = message.length;
  const segments = codeUnits <= 70 ? 1 : Math.ceil(codeUnits / 67);
  return {
    charCount: codeUnits,
    segments,
    encoding: 'Unicode',
    perSegmentLimit: codeUnits <= 70 ? 70 : 67,
  };
}

/**
 * Normalizes a phone number into international MSISDN digits without '+' (Termii standard, e.g. 2348012345678).
 * Returns null if the number is clearly invalid.
 */
export function normalizePhoneNumber(raw: string, defaultCountryCode = '+234'): string | null {
  if (!raw || typeof raw !== 'string') return null;
  let cleaned = raw.trim().replace(/[\s\-().]/g, '');
  if (!cleaned) return null;

  if (cleaned.startsWith('00')) {
    cleaned = cleaned.slice(2);
  } else if (cleaned.startsWith('+')) {
    cleaned = cleaned.slice(1);
  } else if (cleaned.startsWith('0')) {
    const countryDigits = defaultCountryCode.replace(/\D/g, '');
    if (!countryDigits) return null;
    cleaned = countryDigits + cleaned.slice(1);
  }

  if (!/^\d+$/.test(cleaned)) {
    return null;
  }

  // ITU E.164 max 15 digits, practical min 7 digits
  if (cleaned.length < 7 || cleaned.length > 15) {
    return null;
  }

  return cleaned;
}

export function prepareRecipients(rawList: string[], defaultCountryCode = '+234'): PreparedRecipients {
  const seen = new Set<string>();
  const valid: string[] = [];
  const invalid: string[] = [];
  let duplicatesRemoved = 0;

  for (const item of rawList) {
    const trimmed = item.trim();
    if (!trimmed) continue;

    const normalized = normalizePhoneNumber(trimmed, defaultCountryCode);
    if (!normalized) {
      invalid.push(trimmed);
      continue;
    }

    if (seen.has(normalized)) {
      duplicatesRemoved += 1;
      continue;
    }

    seen.add(normalized);
    valid.push(normalized);
  }

  return { valid, invalid, duplicatesRemoved };
}

export function isValidSenderId(senderId: string): boolean {
  const trimmed = senderId.trim();
  // Termii requires 3-11 alphanumeric characters (may include spaces or hyphens on some routes, no pure symbols)
  return /^[A-Za-z0-9][A-Za-z0-9 -]{1,9}[A-Za-z0-9]$/.test(trimmed);
}

export function chunkArray<T>(items: T[], chunkSize: number): T[][] {
  if (chunkSize <= 0) throw new Error('chunkSize must be greater than 0');
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    chunks.push(items.slice(i, i + chunkSize));
  }
  return chunks;
}
