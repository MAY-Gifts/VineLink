import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseCsvDocument,
  evaluateCsvImport,
  evaluateCsvUpsertImport,
  splitCsvLine,
  escapeCsvCell,
} from './csv';

test('splitCsvLine preserves commas inside quoted strings', () => {
  assert.deepEqual(
    splitCsvLine('"Adebola, Grace",08031234567,grace@church.org,"Choir, Youth"'),
    ['Adebola, Grace', '08031234567', 'grace@church.org', 'Choir, Youth']
  );
});

test('parseCsvDocument detects headers and maps standard church directory columns', () => {
  const csv = [
    'Full Name,Mobile Number,Email,Department,Category',
    'Samuel Okafor,08031112222,samuel@example.com,Media Team,Worker',
    'Mary Bello,+2348093334444,,Choir,Member',
  ].join('\n');

  const doc = parseCsvDocument(csv);
  assert.equal(doc.hasHeaderRow, true);
  assert.equal(doc.rows.length, 2);
  assert.equal(doc.suggestedMapping.fullName, 0);
  assert.equal(doc.suggestedMapping.phone, 1);
  assert.equal(doc.suggestedMapping.email, 2);
  assert.equal(doc.suggestedMapping.department, 3);
  assert.equal(doc.suggestedMapping.memberCategory, 4);
});

test('evaluateCsvImport identifies valid contacts, duplicates against directory/file, and invalid numbers', () => {
  const csv = [
    'Name,Phone,Email,Department',
    'John Doe,08031234567,john@example.com,Ushering',
    'Existing Member,+2348055556666,,Choir',
    'Duplicate In CSV,2348031234567,,Protocol',
    'Invalid Phone,12345,,Youth',
    ',08090001111,,Media Team',
  ].join('\n');

  const doc = parseCsvDocument(csv);
  const result = evaluateCsvImport(
    doc.rows,
    doc.suggestedMapping,
    ['+2348055556666'],
    '+234',
    doc.hasHeaderRow
  );

  assert.equal(result.validRows.length, 1);
  assert.equal(result.validRows[0].name, 'John Doe');
  assert.equal(result.validRows[0].phone, '+2348031234567');
  assert.equal(result.duplicateRows.length, 2);
  assert.equal(result.invalidRows.length, 2);
});

test('evaluateCsvUpsertImport distinguishes new inserts, updates, unchanged duplicates, name conflicts for review, and invalid rows', () => {
  const csv = [
    'Name,Phone,Email,Department,Category',
    'John Doe,08031234567,john@example.com,,Member',
    'Existing Member,+2348055556666,updated@example.com,Media Team,Worker',
    'Unchanged Member,08077778888,unchanged@example.com,Choir,Member',
    'Different Name,+2348099990000,,Protocol,Worker',
    'Bad Email,08061112222,not-an-email,Youth,Member',
    'John Doe Duplicate,2348031234567,,,',
  ].join('\n');

  const doc = parseCsvDocument(csv);
  const existing = [
    {
      id: 'c1',
      name: 'Existing Member',
      phone: '+2348055556666',
      email: '',
      departments: ['Choir'],
      memberCategory: 'Member',
    },
    {
      id: 'c2',
      name: 'Unchanged Member',
      phone: '+2348077778888',
      email: 'unchanged@example.com',
      departments: ['Choir'],
      memberCategory: 'Member',
    },
    {
      id: 'c3',
      name: 'Original Member',
      phone: '+2348099990000',
      email: '',
      departments: [],
      memberCategory: 'Member',
    },
  ];

  const evalResult = evaluateCsvUpsertImport(
    doc.rows,
    doc.suggestedMapping,
    existing,
    '+234',
    doc.hasHeaderRow
  );

  assert.equal(evalResult.totalProcessed, 6);
  assert.equal(evalResult.newRows.length, 1);
  assert.equal(evalResult.newRows[0].churchUnit, undefined); // never invents missing church unit
  assert.equal(evalResult.updateRows.length, 1);
  assert.equal(evalResult.updateRows[0].existingId, 'c1');
  assert.deepEqual(evalResult.updateRows[0].departments, ['Choir', 'Media Team']);
  assert.equal(evalResult.duplicateRows.length, 2); // unchanged member + in-CSV duplicate
  assert.equal(evalResult.reviewRows.length, 1); // name mismatch flagged for review
  assert.equal(evalResult.invalidRows.length, 1); // invalid email
});

test('escapeCsvCell neutralizes spreadsheet formula prefixes and preserves valid E.164 phone numbers', () => {
  assert.equal(escapeCsvCell('=CMD()'), '"\'=CMD()"');
  assert.equal(escapeCsvCell('@SUM(A1:A2)'), '"\'@SUM(A1:A2)"');
  assert.equal(escapeCsvCell('\t=1+1'), '"\'\t=1+1"');
  assert.equal(escapeCsvCell('-1+1'), '"\'-1+1"');
  assert.equal(escapeCsvCell('+CMD', { preservePhonePlus: true }), '"\'+CMD"');
  assert.equal(escapeCsvCell('+2348031234567', { preservePhonePlus: true }), '"+2348031234567"');
  assert.equal(escapeCsvCell('Sister "Grace"'), '"Sister ""Grace"""');
});
