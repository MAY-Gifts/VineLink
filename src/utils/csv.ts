import { normalizePhoneNumber } from './sms';

export interface CsvColumnMapping {
  fullName: number | null;
  phone: number | null;
  email: number | null;
  department: number | null;
  memberCategory: number | null;
  notes: number | null;
}

export interface ParsedCsvDocument {
  headers: string[];
  rows: string[][];
  hasHeaderRow: boolean;
  suggestedMapping: CsvColumnMapping;
}

export interface ValidatedCsvContact {
  rowNumber: number;
  name: string;
  phone: string;
  normalizedPhone: string;
  email?: string;
  department?: string;
  churchUnit?: string;
  memberCategory?: string;
  notes?: string;
}

export interface ExistingDirectoryContactRef {
  id: string;
  name: string;
  phone: string;
  email?: string;
  churchUnit?: string;
  departments: string[];
  memberCategory?: string;
  notes?: string;
}

export interface CsvUpdateCandidate {
  rowNumber: number;
  existingId: string;
  existingName: string;
  name: string;
  phone: string;
  normalizedPhone: string;
  email?: string;
  departments?: string[];
  churchUnit?: string;
  memberCategory?: string;
  notes?: string;
  changedFields: string[];
}

export interface CsvRowIssue {
  rowNumber: number;
  rawName: string;
  rawPhone: string;
  reason: string;
}

export interface CsvReviewItem extends CsvRowIssue {
  existingId?: string;
  existingName?: string;
  candidate?: CsvUpdateCandidate;
}

export interface CsvImportEvaluation {
  validRows: ValidatedCsvContact[];
  duplicateRows: CsvRowIssue[];
  invalidRows: CsvRowIssue[];
}

export interface CsvUpsertEvaluation {
  totalProcessed: number;
  newRows: ValidatedCsvContact[];
  updateRows: CsvUpdateCandidate[];
  duplicateRows: CsvRowIssue[];
  invalidRows: CsvRowIssue[];
  reviewRows: CsvReviewItem[];
}

export function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function guessCsvMapping(headers: string[]): CsvColumnMapping {
  const findCol = (patterns: RegExp[]): number | null => {
    const idx = headers.findIndex(h => patterns.some(p => p.test(h.toLowerCase())));
    return idx >= 0 ? idx : null;
  };

  let fullName = findCol([/full.?name/, /^name$/, /member.?name/, /contact.?name/]);
  let phone = findCol([/phone/, /mobile/, /tel/, /whatsapp/, /number/]);
  const email = findCol([/e-?mail/]);
  const department = findCol([/department/, /group/, /unit/, /ministry/]);
  const memberCategory = findCol([/category/, /membership/, /role/, /status/]);
  const notes = findCol([/note/, /remark/, /comment/]);

  if (fullName === null && headers.length >= 1) fullName = 0;
  if (phone === null && headers.length >= 2) phone = 1;

  return { fullName, phone, email, department, memberCategory, notes };
}

export function parseCsvDocument(rawText: string): ParsedCsvDocument {
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return {
      headers: [],
      rows: [],
      hasHeaderRow: false,
      suggestedMapping: {
        fullName: null,
        phone: null,
        email: null,
        department: null,
        memberCategory: null,
        notes: null,
      },
    };
  }

  const firstRow = splitCsvLine(lines[0]);
  const headerKeywords = [
    'name',
    'full name',
    'fullname',
    'phone',
    'mobile',
    'telephone',
    'email',
    'department',
    'unit',
    'group',
    'category',
    'notes',
  ];
  const hasHeaderRow = firstRow.some(cell =>
    headerKeywords.some(kw => cell.toLowerCase().includes(kw))
  );

  const headers = hasHeaderRow
    ? firstRow
    : firstRow.map((_, idx) => `Column ${idx + 1}`);

  const rows = (hasHeaderRow ? lines.slice(1) : lines).map(splitCsvLine);

  return {
    headers,
    rows,
    hasHeaderRow,
    suggestedMapping: hasHeaderRow
      ? guessCsvMapping(headers)
      : {
          fullName: headers.length > 0 ? 0 : null,
          phone: headers.length > 1 ? 1 : null,
          email: headers.length > 2 ? 2 : null,
          department: headers.length > 3 ? 3 : null,
          memberCategory: headers.length > 4 ? 4 : null,
          notes: headers.length > 5 ? 5 : null,
        },
  };
}

export function evaluateCsvImport(
  rows: string[][],
  mapping: CsvColumnMapping,
  existingPhones: string[],
  defaultCountryCode = '+234',
  hasHeaderRow = true
): CsvImportEvaluation {
  const existingSet = new Set<string>();
  for (const p of existingPhones) {
    const norm = normalizePhoneNumber(p, defaultCountryCode);
    if (norm) existingSet.add(norm);
    else existingSet.add(p.replace(/\D/g, ''));
  }

  const seenInCsv = new Set<string>();
  const validRows: ValidatedCsvContact[] = [];
  const duplicateRows: CsvRowIssue[] = [];
  const invalidRows: CsvRowIssue[] = [];

  rows.forEach((cols, idx) => {
    const rowNumber = idx + (hasHeaderRow ? 2 : 1);
    const getVal = (colIndex: number | null) =>
      colIndex !== null && colIndex >= 0 && colIndex < cols.length ? cols[colIndex].trim() : '';

    const rawName = getVal(mapping.fullName);
    const rawPhone = getVal(mapping.phone);
    const email = getVal(mapping.email);
    const department = getVal(mapping.department);
    const memberCategory = getVal(mapping.memberCategory);
    const notes = getVal(mapping.notes);

    if (!rawName && !rawPhone) return;

    if (!rawName) {
      invalidRows.push({
        rowNumber,
        rawName: '(Missing)',
        rawPhone,
        reason: 'Missing full name',
      });
      return;
    }

    const normalizedPhone = normalizePhoneNumber(rawPhone, defaultCountryCode);
    if (!normalizedPhone) {
      invalidRows.push({
        rowNumber,
        rawName,
        rawPhone: rawPhone || '(Empty)',
        reason: 'Invalid phone number format',
      });
      return;
    }

    if (existingSet.has(normalizedPhone)) {
      duplicateRows.push({
        rowNumber,
        rawName,
        rawPhone,
        reason: 'Already exists in Church Directory',
      });
      return;
    }

    if (seenInCsv.has(normalizedPhone)) {
      duplicateRows.push({
        rowNumber,
        rawName,
        rawPhone,
        reason: 'Duplicate phone number within CSV file',
      });
      return;
    }

    seenInCsv.add(normalizedPhone);
    validRows.push({
      rowNumber,
      name: rawName,
      phone: `+${normalizedPhone}`,
      normalizedPhone,
      email: email || undefined,
      department: department || undefined,
      churchUnit: department ? department.split(/[;|]+/)[0]?.trim() : undefined,
      memberCategory: memberCategory || undefined,
      notes: notes || undefined,
    });
  });

  return { validRows, duplicateRows, invalidRows };
}

/**
 * Evaluates a CSV import with deterministic Upsert matching by normalised phone number.
 * - Matches existing directory contacts without inventing data or clearing populated fields with empty CSV cells.
 * - Detects name discrepancies or partial records as Records Requiring Review.
 */
export function evaluateCsvUpsertImport(
  rows: string[][],
  mapping: CsvColumnMapping,
  existingContacts: ExistingDirectoryContactRef[],
  defaultCountryCode = '+234',
  hasHeaderRow = true
): CsvUpsertEvaluation {
  const existingByPhone = new Map<string, ExistingDirectoryContactRef>();
  for (const contact of existingContacts) {
    const norm = normalizePhoneNumber(contact.phone, defaultCountryCode);
    if (norm && !existingByPhone.has(norm)) {
      existingByPhone.set(norm, contact);
    }
  }

  const seenInCsv = new Set<string>();
  const newRows: ValidatedCsvContact[] = [];
  const updateRows: CsvUpdateCandidate[] = [];
  const duplicateRows: CsvRowIssue[] = [];
  const invalidRows: CsvRowIssue[] = [];
  const reviewRows: CsvReviewItem[] = [];
  let totalProcessed = 0;

  rows.forEach((cols, idx) => {
    const rowNumber = idx + (hasHeaderRow ? 2 : 1);
    const getVal = (colIndex: number | null) =>
      colIndex !== null && colIndex >= 0 && colIndex < cols.length ? cols[colIndex].trim() : '';

    const rawName = getVal(mapping.fullName);
    const rawPhone = getVal(mapping.phone);
    const email = getVal(mapping.email);
    const department = getVal(mapping.department);
    const memberCategory = getVal(mapping.memberCategory);
    const notes = getVal(mapping.notes);

    if (!rawName && !rawPhone) return;
    totalProcessed += 1;

    if (!rawName) {
      invalidRows.push({
        rowNumber,
        rawName: '(Missing)',
        rawPhone,
        reason: 'Missing full name',
      });
      return;
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      invalidRows.push({
        rowNumber,
        rawName,
        rawPhone,
        reason: `Invalid email address "${email}"`,
      });
      return;
    }

    const normalizedPhone = normalizePhoneNumber(rawPhone, defaultCountryCode);
    if (!normalizedPhone) {
      invalidRows.push({
        rowNumber,
        rawName,
        rawPhone: rawPhone || '(Empty)',
        reason: 'Invalid phone number format',
      });
      return;
    }

    if (seenInCsv.has(normalizedPhone)) {
      duplicateRows.push({
        rowNumber,
        rawName,
        rawPhone,
        reason: 'Duplicate phone number within CSV file',
      });
      return;
    }
    seenInCsv.add(normalizedPhone);

    const parsedDepts = department
      ? department
          .split(/[;|]+/)
          .map(s => s.trim())
          .filter(Boolean)
      : [];

    const existing = existingByPhone.get(normalizedPhone);
    if (existing) {
      const changedFields: string[] = [];
      const nameDiffers =
        rawName.trim().toLowerCase() !== (existing.name || '').trim().toLowerCase();

      if (nameDiffers) changedFields.push('name');
      if (email && email !== (existing.email || '')) changedFields.push('email');
      if (parsedDepts.length > 0) {
        const merged = Array.from(new Set([...(existing.departments || []), ...parsedDepts]));
        if (merged.length !== (existing.departments || []).length) {
          changedFields.push('departments');
        }
      }
      if (memberCategory && memberCategory !== (existing.memberCategory || '')) {
        changedFields.push('memberCategory');
      }
      if (notes && notes !== (existing.notes || '')) {
        changedFields.push('notes');
      }

      if (changedFields.length === 0) {
        duplicateRows.push({
          rowNumber,
          rawName,
          rawPhone,
          reason: 'Existing directory record is already up to date',
        });
        return;
      }

      const mergedDepts =
        parsedDepts.length > 0
          ? Array.from(new Set([...(existing.departments || []), ...parsedDepts]))
          : existing.departments;

      const candidate: CsvUpdateCandidate = {
        rowNumber,
        existingId: existing.id,
        existingName: existing.name,
        name: rawName,
        phone: `+${normalizedPhone}`,
        normalizedPhone,
        email: email || undefined,
        departments: parsedDepts.length > 0 ? mergedDepts : undefined,
        churchUnit: parsedDepts[0] || existing.churchUnit || undefined,
        memberCategory: memberCategory || undefined,
        notes: notes || undefined,
        changedFields,
      };

      if (nameDiffers) {
        reviewRows.push({
          rowNumber,
          rawName,
          rawPhone,
          existingId: existing.id,
          existingName: existing.name,
          reason: `Phone matches "${existing.name}" with a different name "${rawName}"`,
          candidate,
        });
        return;
      }

      updateRows.push(candidate);
      return;
    }

    if (rawName.length < 2) {
      reviewRows.push({
        rowNumber,
        rawName,
        rawPhone,
        reason: 'Full name appears unusually short and should be reviewed',
      });
      return;
    }

    newRows.push({
      rowNumber,
      name: rawName,
      phone: `+${normalizedPhone}`,
      normalizedPhone,
      email: email || undefined,
      department: department || undefined,
      churchUnit: parsedDepts[0] || undefined,
      memberCategory: memberCategory || undefined,
      notes: notes || undefined,
    });
  });

  return {
    totalProcessed,
    newRows,
    updateRows,
    duplicateRows,
    invalidRows,
    reviewRows,
  };
}

/**
 * Escapes a CSV cell and neutralizes spreadsheet formula injection prefixes (=, +, -, @, tab, CR)
 * while optionally preserving valid international phone numbers like +2348012345678.
 */
export function escapeCsvCell(
  value: string | number | null | undefined,
  options?: { preservePhonePlus?: boolean }
): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const trimmedStart = raw.replace(/^[\u0000-\u001F\s]+/, '');
  const isPurePhonePlus = options?.preservePhonePlus && /^\+\d+$/.test(raw.trim());

  let safe = raw;
  if (!isPurePhonePlus && (/^[\t\r]/.test(raw) || (trimmedStart.length > 0 && /^[=+\-@\t\r]/.test(trimmedStart)))) {
    safe = `'${raw}`;
  }

  return `"${safe.replace(/"/g, '""')}"`;
}
