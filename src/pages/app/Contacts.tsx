import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Search,
  UserPlus,
  Upload,
  Trash2,
  CheckCircle2,
  AlertCircle,
  X,
  FileSpreadsheet,
  Pencil,
  Archive,
  ArchiveRestore,
  Download,
  FolderKanban,
  ArrowUpDown,
  ChevronRight,
  ChevronLeft,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { CommunicationPreference, Contact } from '../../types';
import {
  CsvColumnMapping,
  escapeCsvCell,
  evaluateCsvUpsertImport,
  parseCsvDocument,
  ParsedCsvDocument,
} from '../../utils/csv';
import { normalizePhoneNumber } from '../../utils/sms';

const MEMBER_CATEGORIES = [
  'Member',
  'Worker',
  'Minister',
  'Choir',
  'Youth',
  'First Timer',
  'Visitor',
  'Elder',
];

const PREFERENCE_LABELS: Record<CommunicationPreference, string> = {
  sms_allowed: 'SMS Allowed',
  announcements_only: 'Announcements Only',
  opted_out: 'Opted Out',
};

export const Contacts: React.FC = () => {
  const { user } = useAuth();
  const {
    contacts,
    groups,
    addContact,
    updateContact,
    upsertCsvContacts,
    deleteContact,
  } = useApp();

  const defaultCountryCode = user?.defaultCountryCode || '+234';

  // Filters & sorting
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [preferenceFilter, setPreferenceFilter] = useState<string>('all');
  const [showArchived, setShowArchived] = useState(false);
  const [sortBy, setSortBy] = useState<'newest' | 'name_asc' | 'name_desc'>('newest');

  // Feedback banner
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  // Add / Edit Contact modal
  const [showContactModal, setShowContactModal] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [churchUnit, setChurchUnit] = useState('');
  const [selectedDepartments, setSelectedDepartments] = useState<string[]>([]);
  const [memberCategory, setMemberCategory] = useState('Member');
  const [communicationPreference, setCommunicationPreference] =
    useState<CommunicationPreference>('sms_allowed');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Confirm delete/archive modal
  const [confirmTarget, setConfirmTarget] = useState<{
    contact: Contact;
    mode: 'archive' | 'restore' | 'delete';
  } | null>(null);

  // Guided CSV Import Wizard state (Steps: 1 = Upload/Paste, 2 = Map & Preview, 3 = Review Valid/Updates/Duplicates/Invalid/Review, 4 = Summary)
  const [showImportModal, setShowImportModal] = useState(false);
  const [importStep, setImportStep] = useState<1 | 2 | 3 | 4>(1);
  const [csvRawText, setCsvRawText] = useState('');
  const [csvFileName, setCsvFileName] = useState('');
  const [parsedDoc, setParsedDoc] = useState<ParsedCsvDocument | null>(null);
  const [csvMapping, setCsvMapping] = useState<CsvColumnMapping>({
    fullName: 0,
    phone: 1,
    email: null,
    department: null,
    memberCategory: null,
    notes: null,
  });
  const [defaultImportDepartment, setDefaultImportDepartment] = useState('');
  const [approveReviewUpdates, setApproveReviewUpdates] = useState(false);
  const [importSummary, setImportSummary] = useState<{
    totalProcessed: number;
    importedCount: number;
    updatedCount: number;
    skippedDuplicates: number;
    skippedInvalid: number;
    reviewCount: number;
  } | null>(null);

  const activeDepartments = useMemo(
    () => groups.filter(g => !g.isArchived),
    [groups]
  );

  const openAddModal = () => {
    setActionError('');
    setEditingContact(null);
    setName('');
    setPhone('');
    setEmail('');
    setChurchUnit('');
    setSelectedDepartments([]);
    setMemberCategory('Member');
    setCommunicationPreference('sms_allowed');
    setNotes('');
    setShowContactModal(true);
  };

  const openEditModal = (contact: Contact) => {
    setActionError('');
    setEditingContact(contact);
    setName(contact.name);
    setPhone(contact.phone);
    setEmail(contact.email || '');
    setChurchUnit(contact.churchUnit || contact.departments[0] || contact.group || '');
    setSelectedDepartments(
      contact.departments.length > 0
        ? contact.departments
        : contact.group
          ? [contact.group]
          : []
    );
    setMemberCategory(contact.memberCategory || 'Member');
    setCommunicationPreference(contact.communicationPreference || 'sms_allowed');
    setNotes(contact.notes || '');
    setShowContactModal(true);
  };

  const toggleDeptSelection = (deptName: string) => {
    setSelectedDepartments(prev =>
      prev.includes(deptName)
        ? prev.filter(d => d !== deptName)
        : [...prev, deptName]
    );
  };

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError('');
    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();
    if (!trimmedName || !trimmedPhone) {
      setActionError('Full name and phone number are required.');
      return;
    }

    const normalized = normalizePhoneNumber(trimmedPhone, defaultCountryCode);
    if (!normalized) {
      setActionError('Enter a valid phone number (e.g. +2348012345678 or 08012345678).');
      return;
    }

    const formattedPhone = `+${normalized}`;
    const duplicate = contacts.find(
      c =>
        c.id !== editingContact?.id &&
        normalizePhoneNumber(c.phone, defaultCountryCode) === normalized
    );
    if (duplicate) {
      setActionError(
        `A directory record already exists for ${formattedPhone} (${duplicate.name}).`
      );
      return;
    }

    setSubmitting(true);
    const resolvedUnit = churchUnit.trim() || selectedDepartments[0] || undefined;

    if (editingContact) {
      const res = await updateContact(editingContact.id, {
        name: trimmedName,
        phone: formattedPhone,
        email: email.trim() || undefined,
        churchUnit: resolvedUnit,
        departments: selectedDepartments,
        memberCategory,
        communicationPreference,
        notes: notes.trim(),
      });
      setSubmitting(false);
      if (!res.success) {
        setActionError(res.error || 'Failed to update contact.');
        return;
      }
      setActionSuccess(`Updated record for ${trimmedName}.`);
    } else {
      const res = await addContact({
        name: trimmedName,
        phone: formattedPhone,
        email: email.trim() || undefined,
        churchUnit: resolvedUnit,
        departments: selectedDepartments,
        memberCategory,
        communicationPreference,
        notes: notes.trim(),
        status: communicationPreference === 'opted_out' ? 'unsubscribed' : 'valid',
      });
      setSubmitting(false);
      if (!res.success) {
        setActionError(res.error || 'Failed to add contact.');
        return;
      }
      setActionSuccess(`Added ${trimmedName} to the Church Directory.`);
    }

    setShowContactModal(false);
    setTimeout(() => setActionSuccess(''), 3500);
  };

  const handleConfirmedContactAction = async () => {
    if (!confirmTarget) return;
    setSubmitting(true);
    setActionError('');
    const { contact, mode } = confirmTarget;
    let res: { success: boolean; error?: string };

    if (mode === 'delete') {
      res = await deleteContact(contact.id);
      if (res.success) setActionSuccess(`Deleted ${contact.name} from directory.`);
    } else if (mode === 'archive') {
      res = await updateContact(contact.id, { isArchived: true });
      if (res.success) setActionSuccess(`Archived ${contact.name}.`);
    } else {
      res = await updateContact(contact.id, { isArchived: false });
      if (res.success) setActionSuccess(`Restored ${contact.name} to active directory.`);
    }

    setSubmitting(false);
    if (!res.success) {
      setActionError(res.error || 'Action failed.');
    }
    setConfirmTarget(null);
    setTimeout(() => setActionSuccess(''), 3500);
  };

  // CSV Import Handlers
  const openImportWizard = () => {
    setActionError('');
    setImportStep(1);
    setCsvRawText('');
    setCsvFileName('');
    setParsedDoc(null);
    setDefaultImportDepartment('');
    setApproveReviewUpdates(false);
    setImportSummary(null);
    setShowImportModal(true);
  };

  const loadCsvIntoWizard = (text: string, fileName?: string) => {
    setCsvRawText(text);
    if (fileName) setCsvFileName(fileName);
    const doc = parseCsvDocument(text);
    setParsedDoc(doc);
    setCsvMapping(doc.suggestedMapping);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      loadCsvIntoWizard(text, file.name);
      input.value = '';
    };
    reader.readAsText(file);
  };

  const csvEvaluation = useMemo(() => {
    if (!parsedDoc || parsedDoc.rows.length === 0) {
      return {
        totalProcessed: 0,
        newRows: [],
        updateRows: [],
        duplicateRows: [],
        invalidRows: [],
        reviewRows: [],
      };
    }
    return evaluateCsvUpsertImport(
      parsedDoc.rows,
      csvMapping,
      contacts.map(c => ({
        id: c.id,
        name: c.name,
        phone: c.phone,
        email: c.email,
        churchUnit: c.churchUnit,
        departments: c.departments,
        memberCategory: c.memberCategory,
        notes: c.notes,
      })),
      defaultCountryCode,
      parsedDoc.hasHeaderRow
    );
  }, [parsedDoc, csvMapping, contacts, defaultCountryCode]);

  const approvedReviewCandidates = useMemo(() => {
    if (!approveReviewUpdates) return [];
    return csvEvaluation.reviewRows
      .filter(r => Boolean(r.candidate))
      .map(r => r.candidate!);
  }, [approveReviewUpdates, csvEvaluation.reviewRows]);

  const readyToSaveCount =
    csvEvaluation.newRows.length +
    csvEvaluation.updateRows.length +
    approvedReviewCandidates.length;

  const handleConfirmCsvImport = async () => {
    if (readyToSaveCount === 0) {
      setActionError('There are no new or updated records ready to save.');
      return;
    }
    setActionError('');
    setSubmitting(true);

    const newContactsPayload = csvEvaluation.newRows.map(row => {
      const depts = row.department
        ? row.department
            .split(/[;|]+/)
            .map(s => s.trim())
            .filter(Boolean)
        : defaultImportDepartment
          ? [defaultImportDepartment]
          : [];
      return {
        name: row.name,
        phone: row.phone,
        email: row.email,
        churchUnit: row.churchUnit || depts[0] || undefined,
        departments: depts,
        memberCategory: row.memberCategory || 'Member',
        notes: row.notes,
        status: 'valid' as const,
      };
    });

    const combinedUpdates = [...csvEvaluation.updateRows, ...approvedReviewCandidates].map(upd => ({
      existingId: upd.existingId,
      name: upd.changedFields.includes('name') ? upd.name : undefined,
      email: upd.email,
      churchUnit: upd.churchUnit,
      departments: upd.departments,
      memberCategory: upd.memberCategory,
      notes: upd.notes,
    }));

    const remainingReviewCount = csvEvaluation.reviewRows.length - approvedReviewCandidates.length;

    const res = await upsertCsvContacts({
      newContacts: newContactsPayload,
      updates: combinedUpdates,
      summaryMeta: {
        totalProcessed: csvEvaluation.totalProcessed,
        duplicatesSkipped: csvEvaluation.duplicateRows.length,
        invalidSkipped: csvEvaluation.invalidRows.length,
        reviewCount: remainingReviewCount,
      },
    });
    setSubmitting(false);

    if (!res.success) {
      setActionError(res.error || 'Failed to import contacts.');
      return;
    }

    setImportSummary({
      totalProcessed: csvEvaluation.totalProcessed,
      importedCount: res.importedCount,
      updatedCount: res.updatedCount,
      skippedDuplicates: csvEvaluation.duplicateRows.length,
      skippedInvalid: csvEvaluation.invalidRows.length,
      reviewCount: remainingReviewCount,
    });
    setImportStep(4);
  };

  const filteredContacts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const list = contacts.filter(c => {
      if (!showArchived && c.isArchived) return false;
      if (showArchived && !c.isArchived) return false;

      const matchesSearch =
        !query ||
        c.name.toLowerCase().includes(query) ||
        c.phone.toLowerCase().includes(query) ||
        (c.email && c.email.toLowerCase().includes(query)) ||
        c.departments.some(d => d.toLowerCase().includes(query));

      const matchesDept =
        departmentFilter === 'all' ||
        (departmentFilter === 'unassigned'
          ? c.departments.length === 0
          : c.departments.includes(departmentFilter));

      const matchesCategory =
        categoryFilter === 'all' || (c.memberCategory || 'Member') === categoryFilter;

      const matchesPref =
        preferenceFilter === 'all' || c.communicationPreference === preferenceFilter;

      return matchesSearch && matchesDept && matchesCategory && matchesPref;
    });

    if (sortBy === 'name_asc') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    if (sortBy === 'name_desc') {
      return [...list].sort((a, b) => b.name.localeCompare(a.name));
    }
    return list;
  }, [
    contacts,
    showArchived,
    searchQuery,
    departmentFilter,
    categoryFilter,
    preferenceFilter,
    sortBy,
  ]);

  const handleExportDirectory = () => {
    if (filteredContacts.length === 0) return;
    const headers = [
      'Full Name',
      'Phone Number',
      'Email',
      'Departments',
      'Member Category',
      'Communication Preference',
      'Notes',
    ];
    const rows = filteredContacts.map(c => [
      escapeCsvCell(c.name),
      escapeCsvCell(c.phone, { preservePhonePlus: true }),
      escapeCsvCell(c.email || ''),
      escapeCsvCell(c.departments.join('; ')),
      escapeCsvCell(c.memberCategory || 'Member'),
      escapeCsvCell(PREFERENCE_LABELS[c.communicationPreference] || c.communicationPreference),
      escapeCsvCell(c.notes || ''),
    ]);
    const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `vinelink-church-directory-${new Date().toISOString().split('T')[0]}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const activeCount = contacts.filter(c => !c.isArchived).length;
  const archivedCount = contacts.filter(c => c.isArchived).length;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#292D25]">Church Directory</h2>
          <p className="text-sm text-[#74796D]">
            Central register of RCCG True Vine Assembly members, ministry departments, and SMS preferences.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/app/contact-groups"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FFFDF6] hover:bg-[#F8F5EB] border border-[#E9E2D0] text-[#292D25] font-semibold text-sm transition-colors whitespace-nowrap"
          >
            <FolderKanban className="w-4 h-4 text-[#3F5135]" /> Departments ({activeDepartments.length})
          </Link>
          <button
            type="button"
            onClick={handleExportDirectory}
            disabled={filteredContacts.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FFFDF6] hover:bg-[#F8F5EB] border border-[#E9E2D0] text-[#292D25] font-semibold text-sm transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-[#3F5135]" /> Export CSV
          </button>
          <button
            type="button"
            onClick={openImportWizard}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FFFDF6] hover:bg-[#F8F5EB] border border-[#E9E2D0] text-[#292D25] font-semibold text-sm transition-colors whitespace-nowrap"
          >
            <Upload className="w-4 h-4 text-[#3F5135]" /> Import CSV
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#3F5135] hover:bg-[#536B43] text-white font-semibold text-sm shadow-sm transition-colors whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4 text-[#DCE4D3]" /> Add Contact
          </button>
        </div>
      </div>

      {actionError && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
          <span>{actionError}</span>
        </div>
      )}

      {actionSuccess && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {contacts.length === 0 ? (
        <div className="bg-[#FFFDF6] rounded-2xl border border-[#E9E2D0] p-14 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[#3F5135]/10 text-[#3F5135] flex items-center justify-center mx-auto">
            <Users className="w-7 h-7" />
          </div>
          <h3 className="text-xl font-bold text-[#292D25]">No church directory contacts yet</h3>
          <p className="text-sm text-[#74796D] max-w-md mx-auto">
            Add individual members or import a spreadsheet via CSV to organise departments and prepare church announcements.
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={openImportWizard}
              className="px-5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] text-[#292D25] font-semibold text-sm hover:bg-[#E9E2D0]/60 transition-colors"
            >
              Import CSV
            </button>
            <button
              type="button"
              onClick={openAddModal}
              className="px-5 py-2.5 rounded-xl bg-[#3F5135] text-white font-semibold text-sm hover:bg-[#536B43] transition-colors"
            >
              Add Contact
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Search & Filters */}
          <div className="bg-[#FFFDF6] rounded-2xl border border-[#E9E2D0] p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
              <div className="md:col-span-4 relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#74796D]" />
                <input
                  type="text"
                  aria-label="Search directory by name, phone, email, or department"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search name, phone, email, department..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] focus:border-[#3F5135] outline-none text-sm text-[#292D25]"
                />
              </div>

              <div className="md:col-span-2">
                <select
                  aria-label="Filter by department"
                  value={departmentFilter}
                  onChange={e => setDepartmentFilter(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#FFFDF6] focus:border-[#3F5135] outline-none text-sm text-[#292D25]"
                >
                  <option value="all">All Departments</option>
                  <option value="unassigned">Unassigned</option>
                  {groups.map(g => (
                    <option key={g.id} value={g.name}>{g.name}</option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <select
                  aria-label="Filter by member category"
                  value={categoryFilter}
                  onChange={e => setCategoryFilter(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#FFFDF6] focus:border-[#3F5135] outline-none text-sm text-[#292D25]"
                >
                  <option value="all">All Categories</option>
                  {MEMBER_CATEGORIES.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <select
                  aria-label="Filter by communication preference"
                  value={preferenceFilter}
                  onChange={e => setPreferenceFilter(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#FFFDF6] focus:border-[#3F5135] outline-none text-sm text-[#292D25]"
                >
                  <option value="all">All Preferences</option>
                  <option value="sms_allowed">SMS Allowed</option>
                  <option value="announcements_only">Announcements Only</option>
                  <option value="opted_out">Opted Out</option>
                </select>
              </div>

              <div className="md:col-span-2">
                <div className="relative">
                  <ArrowUpDown className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#74796D] pointer-events-none" />
                  <select
                    aria-label="Sort contacts"
                    value={sortBy}
                    onChange={e => setSortBy(e.target.value as 'newest' | 'name_asc' | 'name_desc')}
                    className="w-full pl-8 pr-3 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#FFFDF6] focus:border-[#3F5135] outline-none text-sm text-[#292D25]"
                  >
                    <option value="newest">Newest First</option>
                    <option value="name_asc">Name (A–Z)</option>
                    <option value="name_desc">Name (Z–A)</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E9E2D0] text-xs text-[#74796D]">
              <div className="flex items-center gap-4 tabular-nums">
                <span>
                  Active Directory: <strong className="text-[#292D25]">{activeCount}</strong>
                </span>
                <span>
                  Showing: <strong className="text-[#292D25]">{filteredContacts.length}</strong>
                </span>
                {archivedCount > 0 && (
                  <span>
                    Archived: <strong className="text-[#292D25]">{archivedCount}</strong>
                  </span>
                )}
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer font-medium text-[#292D25]">
                <input
                  type="checkbox"
                  checked={showArchived}
                  onChange={e => setShowArchived(e.target.checked)}
                  className="w-4 h-4 rounded border-[#E9E2D0] text-[#3F5135] focus:ring-[#3F5135]"
                />
                <span>View Archived Contacts ({archivedCount})</span>
              </label>
            </div>
          </div>

          {/* Directory Table */}
          <div className="bg-[#FFFDF6] rounded-2xl border border-[#E9E2D0] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E9E2D0] bg-[#F8F5EB]/70 text-xs font-semibold text-[#74796D] uppercase tracking-wider">
                    <th className="py-3.5 px-5">Member</th>
                    <th className="py-3.5 px-5">Phone</th>
                    <th className="py-3.5 px-5">Departments</th>
                    <th className="py-3.5 px-5">Category</th>
                    <th className="py-3.5 px-5">SMS Preference</th>
                    <th className="py-3.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9E2D0] text-sm">
                  {filteredContacts.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-[#74796D]">
                        No directory entries match your active filters.
                      </td>
                    </tr>
                  ) : (
                    filteredContacts.map(c => (
                      <tr key={c.id} className="hover:bg-[#F8F5EB]/55 transition-colors">
                        <td className="py-3.5 px-5">
                          <p className="font-semibold text-[#292D25]">{c.name}</p>
                          {(c.email || c.notes) && (
                            <p className="text-xs text-[#74796D] truncate max-w-xs">
                              {c.email || c.notes}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-5 font-mono text-xs text-[#292D25] tabular-nums whitespace-nowrap">
                          {c.phone}
                        </td>
                        <td className="py-3.5 px-5 text-xs text-[#292D25]">
                          {c.departments.length > 0 ? c.departments.join(', ') : (
                            <span className="text-[#74796D]">Unassigned</span>
                          )}
                        </td>
                        <td className="py-3.5 px-5 text-xs text-[#74796D]">
                          {c.memberCategory || 'Member'}
                        </td>
                        <td className="py-3.5 px-5 text-xs">
                          <span
                            className={`font-semibold ${
                              c.communicationPreference === 'opted_out'
                                ? 'text-red-700'
                                : c.communicationPreference === 'announcements_only'
                                  ? 'text-amber-800'
                                  : 'text-[#3F5135]'
                            }`}
                          >
                            {PREFERENCE_LABELS[c.communicationPreference] || 'SMS Allowed'}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(c)}
                              aria-label={`Edit ${c.name}`}
                              title="Edit contact"
                              className="p-2 text-[#74796D] hover:text-[#3F5135] rounded-lg hover:bg-[#F8F5EB] transition-colors"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmTarget({
                                  contact: c,
                                  mode: c.isArchived ? 'restore' : 'archive',
                                })
                              }
                              aria-label={c.isArchived ? `Restore ${c.name}` : `Archive ${c.name}`}
                              title={c.isArchived ? 'Restore contact' : 'Archive contact'}
                              className="p-2 text-[#74796D] hover:text-[#3F5135] rounded-lg hover:bg-[#F8F5EB] transition-colors"
                            >
                              {c.isArchived ? (
                                <ArchiveRestore className="w-4 h-4" />
                              ) : (
                                <Archive className="w-4 h-4" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmTarget({ contact: c, mode: 'delete' })}
                              aria-label={`Delete ${c.name}`}
                              title="Delete contact"
                              className="p-2 text-[#74796D] hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Add / Edit Contact Modal */}
      {showContactModal && (
        <div className="fixed inset-0 z-50 bg-[#292D25]/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#FFFDF6] rounded-2xl max-w-lg w-full p-6 sm:p-8 space-y-5 shadow-2xl relative border border-[#E9E2D0] my-8">
            <button
              type="button"
              aria-label="Close contact dialog"
              onClick={() => setShowContactModal(false)}
              className="absolute right-5 top-5 p-2 rounded-lg text-[#74796D] hover:bg-[#F8F5EB]"
            >
              <X className="w-5 h-5" />
            </button>
            <div>
              <h3 className="text-xl font-bold text-[#292D25]">
                {editingContact ? 'Edit Directory Contact' : 'Add Church Contact'}
              </h3>
              <p className="text-xs text-[#74796D] mt-1">
                Maintain accurate phone numbers and SMS preferences for RCCG True Vine Assembly.
              </p>
            </div>

            <form onSubmit={handleSaveContact} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="contact-name" className="block text-xs font-semibold text-[#292D25] mb-1">
                    Full Name
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    value={name}
                    onChange={e => setName(e.target.value)}
                    placeholder="e.g. Sister Grace Adeyemi"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] focus:border-[#3F5135] outline-none text-sm text-[#292D25]"
                  />
                </div>
                <div>
                  <label htmlFor="contact-phone" className="block text-xs font-semibold text-[#292D25] mb-1">
                    Phone Number
                  </label>
                  <input
                    id="contact-phone"
                    type="text"
                    required
                    value={phone}
                    onChange={e => setPhone(e.target.value)}
                    placeholder="+2348012345678"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] focus:border-[#3F5135] outline-none text-sm font-mono text-[#292D25]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="contact-email" className="block text-xs font-semibold text-[#292D25] mb-1">
                    Email (Optional)
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="member@example.org"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] focus:border-[#3F5135] outline-none text-sm text-[#292D25]"
                  />
                </div>
                <div>
                  <label htmlFor="contact-category" className="block text-xs font-semibold text-[#292D25] mb-1">
                    Member Category
                  </label>
                  <select
                    id="contact-category"
                    value={memberCategory}
                    onChange={e => setMemberCategory(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#FFFDF6] focus:border-[#3F5135] outline-none text-sm text-[#292D25]"
                  >
                    {MEMBER_CATEGORIES.map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="contact-church-unit" className="block text-xs font-semibold text-[#292D25] mb-1">
                  Primary Church Unit (Optional)
                </label>
                <input
                  id="contact-church-unit"
                  type="text"
                  value={churchUnit}
                  onChange={e => setChurchUnit(e.target.value)}
                  placeholder="e.g. Choir, Sanctuary Keepers, Teens Fellowship"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] focus:border-[#3F5135] outline-none text-sm text-[#292D25]"
                />
              </div>

              <div>
                <span className="block text-xs font-semibold text-[#292D25] mb-1.5">
                  Departments / Ministry Groups
                </span>
                {activeDepartments.length === 0 ? (
                  <p className="text-xs text-[#74796D] p-3 rounded-xl bg-[#F8F5EB] border border-[#E9E2D0]">
                    No departments created yet. Create departments under Church Directory → Departments.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto p-3 rounded-xl bg-[#F8F5EB] border border-[#E9E2D0]">
                    {activeDepartments.map(dept => {
                      const checked = selectedDepartments.includes(dept.name);
                      return (
                        <label
                          key={dept.id}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer border transition-colors ${
                            checked
                              ? 'bg-[#3F5135] text-white border-[#3F5135]'
                              : 'bg-[#FFFDF6] text-[#292D25] border-[#E9E2D0] hover:bg-[#DCE4D3]/40'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleDeptSelection(dept.name)}
                            className="sr-only"
                          />
                          <span>{dept.name}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="contact-pref" className="block text-xs font-semibold text-[#292D25] mb-1">
                  Communication Preference
                </label>
                <select
                  id="contact-pref"
                  value={communicationPreference}
                  onChange={e =>
                    setCommunicationPreference(e.target.value as CommunicationPreference)
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#FFFDF6] focus:border-[#3F5135] outline-none text-sm text-[#292D25]"
                >
                  <option value="sms_allowed">SMS Allowed (All church communications)</option>
                  <option value="announcements_only">Announcements Only (Service &amp; programme alerts)</option>
                  <option value="opted_out">Opted Out (Excluded from SMS broadcasts)</option>
                </select>
              </div>

              <div>
                <label htmlFor="contact-notes" className="block text-xs font-semibold text-[#292D25] mb-1">
                  Notes (Optional)
                </label>
                <textarea
                  id="contact-notes"
                  rows={2}
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="Optional administrative note..."
                  className="w-full p-3 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] focus:border-[#3F5135] outline-none text-sm text-[#292D25] resize-none"
                />
              </div>

              {editingContact && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#74796D] px-1 tabular-nums">
                  <span>Created: {editingContact.createdAt}</span>
                  {editingContact.updatedAt && <span>Updated: {editingContact.updatedAt}</span>}
                </div>
              )}

              <div className="pt-2 flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowContactModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-[#E9E2D0] text-[#292D25] font-semibold text-sm hover:bg-[#F8F5EB]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2.5 rounded-xl bg-[#3F5135] hover:bg-[#536B43] text-white font-semibold text-sm shadow-sm disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : editingContact ? 'Save Changes' : 'Save Contact'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Modal for Archive / Restore / Delete */}
      {confirmTarget && (
        <div className="fixed inset-0 z-50 bg-[#292D25]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#FFFDF6] rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl border border-[#E9E2D0]">
            <h3 className="text-lg font-bold text-[#292D25]">
              {confirmTarget.mode === 'delete'
                ? 'Delete Directory Contact'
                : confirmTarget.mode === 'archive'
                  ? 'Archive Directory Contact'
                  : 'Restore Directory Contact'}
            </h3>
            <p className="text-sm text-[#74796D] leading-relaxed">
              {confirmTarget.mode === 'delete' ? (
                <>
                  Permanently delete <strong className="text-[#292D25]">{confirmTarget.contact.name}</strong> ({confirmTarget.contact.phone}) from the directory? This cannot be undone.
                </>
              ) : confirmTarget.mode === 'archive' ? (
                <>
                  Archive <strong className="text-[#292D25]">{confirmTarget.contact.name}</strong>? Archived contacts are preserved in records and excluded from active broadcasts.
                </>
              ) : (
                <>
                  Restore <strong className="text-[#292D25]">{confirmTarget.contact.name}</strong> back to the active Church Directory?
                </>
              )}
            </p>
            <div className="flex gap-3 pt-1">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmTarget(null)}
                className="flex-1 py-2.5 rounded-xl border border-[#E9E2D0] text-[#292D25] font-semibold text-sm hover:bg-[#F8F5EB]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmedContactAction}
                className={`flex-1 py-2.5 rounded-xl font-semibold text-sm text-white transition-colors disabled:opacity-50 ${
                  confirmTarget.mode === 'delete'
                    ? 'bg-red-700 hover:bg-red-800'
                    : 'bg-[#3F5135] hover:bg-[#536B43]'
                }`}
              >
                {submitting
                  ? 'Processing...'
                  : confirmTarget.mode === 'delete'
                    ? 'Delete Permanently'
                    : confirmTarget.mode === 'archive'
                      ? 'Confirm Archive'
                      : 'Confirm Restore'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Guided Multi-Step CSV Import Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 bg-[#292D25]/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#FFFDF6] rounded-2xl max-w-2xl w-full p-6 sm:p-8 space-y-6 shadow-2xl relative border border-[#E9E2D0] my-8">
            <button
              type="button"
              aria-label="Close CSV import wizard"
              onClick={() => setShowImportModal(false)}
              className="absolute right-5 top-5 p-2 rounded-lg text-[#74796D] hover:bg-[#F8F5EB]"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#F8F5EB] text-[#3F5135] flex items-center justify-center border border-[#E9E2D0]">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-[#292D25]">Guided CSV Directory Import</h3>
                <p className="text-xs text-[#74796D]">
                  Step {importStep} of 4 · Upload, map columns, review validation, and save
                </p>
              </div>
            </div>

            {importStep === 1 && (
              <div className="space-y-4">
                <div>
                  <label htmlFor="csv-file-upload" className="block text-xs font-semibold text-[#292D25] mb-1.5">
                    Upload CSV File (.csv)
                  </label>
                  <input
                    id="csv-file-upload"
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleFileUpload}
                    className="block w-full text-xs text-[#74796D] file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-[#3F5135] file:text-white hover:file:bg-[#536B43]"
                  />
                  {csvFileName && (
                    <p className="text-xs text-[#3F5135] font-medium mt-1.5">Loaded: {csvFileName}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="csv-paste-area" className="block text-xs font-semibold text-[#292D25] mb-1.5">
                    Or Paste CSV Content Directly
                  </label>
                  <textarea
                    id="csv-paste-area"
                    rows={6}
                    value={csvRawText}
                    onChange={e => loadCsvIntoWizard(e.target.value)}
                    placeholder={'Full Name,Phone Number,Email,Department,Category\nBrother Daniel Okafor,+2348012345678,daniel@example.org,Choir,Worker'}
                    className="w-full p-3.5 rounded-xl border border-[#E9E2D0] font-mono text-xs text-[#292D25] bg-[#F8F5EB] focus:border-[#3F5135] outline-none"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowImportModal(false)}
                    className="px-5 py-2.5 rounded-xl border border-[#E9E2D0] text-[#292D25] font-semibold text-sm hover:bg-[#F8F5EB]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!parsedDoc || parsedDoc.rows.length === 0}
                    onClick={() => setImportStep(2)}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#3F5135] hover:bg-[#536B43] text-white font-semibold text-sm disabled:opacity-50"
                  >
                    Next: Map Columns <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {importStep === 2 && parsedDoc && (
              <div className="space-y-5">
                <div className="p-4 rounded-xl bg-[#F8F5EB] border border-[#E9E2D0] text-xs text-[#292D25]">
                  Detected <strong>{parsedDoc.rows.length}</strong> data row(s) across{' '}
                  <strong>{parsedDoc.headers.length}</strong> column(s){' '}
                  {parsedDoc.hasHeaderRow ? '(header row detected)' : '(no header row detected)'}.
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {(
                    [
                      { key: 'fullName', label: 'Full Name (Required)' },
                      { key: 'phone', label: 'Phone Number (Required)' },
                      { key: 'email', label: 'Email (Optional)' },
                      { key: 'department', label: 'Department / Group (Optional)' },
                      { key: 'memberCategory', label: 'Member Category (Optional)' },
                      { key: 'notes', label: 'Notes (Optional)' },
                    ] as Array<{ key: keyof CsvColumnMapping; label: string }>
                  ).map(field => (
                    <div key={field.key}>
                      <label className="block text-xs font-semibold text-[#292D25] mb-1">
                        {field.label}
                      </label>
                      <select
                        value={csvMapping[field.key] === null ? '' : String(csvMapping[field.key])}
                        onChange={e =>
                          setCsvMapping(prev => ({
                            ...prev,
                            [field.key]: e.target.value === '' ? null : Number(e.target.value),
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[#E9E2D0] bg-[#FFFDF6] text-xs text-[#292D25]"
                      >
                        <option value="">Not mapped</option>
                        {parsedDoc.headers.map((h, i) => (
                          <option key={i} value={i}>
                            Column {i + 1}: {h}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>

                <div>
                  <label htmlFor="default-import-dept" className="block text-xs font-semibold text-[#292D25] mb-1">
                    Default Department When Row Has None (Optional)
                  </label>
                  <select
                    id="default-import-dept"
                    value={defaultImportDepartment}
                    onChange={e => setDefaultImportDepartment(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E9E2D0] bg-[#FFFDF6] text-xs text-[#292D25]"
                  >
                    <option value="">None</option>
                    {activeDepartments.map(g => (
                      <option key={g.id} value={g.name}>{g.name}</option>
                    ))}
                  </select>
                </div>

                <div className="flex justify-between gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setImportStep(1)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E9E2D0] text-[#292D25] font-semibold text-sm hover:bg-[#F8F5EB]"
                  >
                    <ChevronLeft className="w-4 h-4" /> Back
                  </button>
                  <button
                    type="button"
                    disabled={csvMapping.fullName === null || csvMapping.phone === null}
                    onClick={() => setImportStep(3)}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#3F5135] hover:bg-[#536B43] text-white font-semibold text-sm disabled:opacity-50"
                  >
                    Review Validation <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {importStep === 3 && (
              <div className="space-y-5">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 tabular-nums">
                  <div className="p-3 rounded-xl bg-[#F8F5EB] border border-[#E9E2D0]">
                    <p className="text-[10px] font-semibold text-[#74796D] uppercase">Processed</p>
                    <p className="text-xl font-extrabold text-[#292D25] mt-1">
                      {csvEvaluation.totalProcessed}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#DCE4D3]/50 border border-[#879779]/30">
                    <p className="text-[10px] font-semibold text-[#3F5135] uppercase">New Contacts</p>
                    <p className="text-xl font-extrabold text-[#292D25] mt-1">
                      {csvEvaluation.newRows.length}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#DCE4D3]/30 border border-[#879779]/30">
                    <p className="text-[10px] font-semibold text-[#536B43] uppercase">Matched Updates</p>
                    <p className="text-xl font-extrabold text-[#3F5135] mt-1">
                      {csvEvaluation.updateRows.length}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                    <p className="text-[10px] font-semibold text-amber-800 uppercase">Duplicates</p>
                    <p className="text-xl font-extrabold text-amber-900 mt-1">
                      {csvEvaluation.duplicateRows.length}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200">
                    <p className="text-[10px] font-semibold text-red-700 uppercase">Invalid</p>
                    <p className="text-xl font-extrabold text-red-800 mt-1">
                      {csvEvaluation.invalidRows.length}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200">
                    <p className="text-[10px] font-semibold text-amber-900 uppercase">Need Review</p>
                    <p className="text-xl font-extrabold text-amber-950 mt-1">
                      {csvEvaluation.reviewRows.length}
                    </p>
                  </div>
                </div>

                {csvEvaluation.newRows.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-[#292D25]">
                      New Directory Contacts ({Math.min(4, csvEvaluation.newRows.length)} of {csvEvaluation.newRows.length} shown):
                    </p>
                    <div className="max-h-28 overflow-y-auto rounded-xl border border-[#E9E2D0] divide-y divide-[#E9E2D0] text-xs bg-[#F8F5EB]">
                      {csvEvaluation.newRows.slice(0, 4).map(r => (
                        <div key={r.rowNumber} className="px-3 py-2 flex justify-between gap-2">
                          <span className="font-semibold text-[#292D25]">{r.name}</span>
                          <span className="font-mono text-[#536B43]">{r.phone}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {csvEvaluation.updateRows.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-[#3F5135]">
                      Existing Contacts Matched for Safe Update ({csvEvaluation.updateRows.length}):
                    </p>
                    <div className="max-h-28 overflow-y-auto rounded-xl border border-[#E9E2D0] divide-y divide-[#E9E2D0] text-xs bg-[#F8F5EB]">
                      {csvEvaluation.updateRows.slice(0, 5).map(u => (
                        <div key={u.rowNumber} className="px-3 py-2 flex justify-between gap-2">
                          <span className="font-semibold text-[#292D25]">{u.name} ({u.phone})</span>
                          <span className="text-[#536B43]">Updates: {u.changedFields.join(', ')}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {csvEvaluation.reviewRows.length > 0 && (
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-xs font-bold text-amber-900">
                        Records Requiring Review ({csvEvaluation.reviewRows.length})
                      </p>
                      {csvEvaluation.reviewRows.some(r => r.candidate) && (
                        <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-900 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={approveReviewUpdates}
                            onChange={e => setApproveReviewUpdates(e.target.checked)}
                            className="w-3.5 h-3.5 rounded border-amber-400 text-[#3F5135]"
                          />
                          Apply phone-matched name updates
                        </label>
                      )}
                    </div>
                    <div className="max-h-24 overflow-y-auto divide-y divide-amber-200/70 text-[11px] text-amber-900">
                      {csvEvaluation.reviewRows.slice(0, 6).map((item, idx) => (
                        <div key={idx} className="py-1 flex justify-between gap-2">
                          <span>Row {item.rowNumber}: {item.rawName} ({item.rawPhone})</span>
                          <span className="font-medium">{item.reason}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {(csvEvaluation.duplicateRows.length > 0 || csvEvaluation.invalidRows.length > 0) && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-[#74796D]">Skipped Duplicates &amp; Invalid Rows:</p>
                    <div className="max-h-24 overflow-y-auto rounded-xl border border-[#E9E2D0] divide-y divide-[#E9E2D0] text-xs bg-[#FFFDF6]">
                      {[...csvEvaluation.duplicateRows, ...csvEvaluation.invalidRows].slice(0, 6).map((issue, idx) => (
                        <div key={idx} className="px-3 py-1.5 flex justify-between gap-2 text-[#74796D]">
                          <span>Row {issue.rowNumber}: {issue.rawName} ({issue.rawPhone})</span>
                          <span className="font-medium text-amber-800">{issue.reason}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <p className="text-xs text-[#74796D]">
                  Blank CSV cells will never overwrite existing contact details, and church units are never invented. No SMS messages are sent.
                </p>

                <div className="flex justify-between gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setImportStep(2)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E9E2D0] text-[#292D25] font-semibold text-sm hover:bg-[#F8F5EB]"
                  >
                    <ChevronLeft className="w-4 h-4" /> Adjust Mapping
                  </button>
                  <button
                    type="button"
                    disabled={submitting || readyToSaveCount === 0}
                    onClick={handleConfirmCsvImport}
                    className="px-6 py-2.5 rounded-xl bg-[#3F5135] hover:bg-[#536B43] text-white font-semibold text-sm disabled:opacity-50"
                  >
                    {submitting
                      ? 'Saving Changes...'
                      : `Save ${readyToSaveCount} Record(s)`}
                  </button>
                </div>
              </div>
            )}

            {importStep === 4 && importSummary && (
              <div className="space-y-5 text-center py-4">
                <div className="w-14 h-14 rounded-2xl bg-[#DCE4D3] text-[#3F5135] flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <div className="space-y-3">
                  <h4 className="text-xl font-bold text-[#292D25]">Directory Import Summary</h4>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-left tabular-nums">
                    <div className="p-3 rounded-xl bg-[#F8F5EB] border border-[#E9E2D0]">
                      <p className="text-[11px] text-[#74796D]">Total Records Processed</p>
                      <p className="text-lg font-bold text-[#292D25]">{importSummary.totalProcessed}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-[#DCE4D3]/40 border border-[#879779]/30">
                      <p className="text-[11px] text-[#3F5135]">Successfully Imported</p>
                      <p className="text-lg font-bold text-[#292D25]">{importSummary.importedCount}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-[#DCE4D3]/30 border border-[#879779]/30">
                      <p className="text-[11px] text-[#536B43]">Updated Existing Contacts</p>
                      <p className="text-lg font-bold text-[#292D25]">{importSummary.updatedCount}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-[#F8F5EB] border border-[#E9E2D0]">
                      <p className="text-[11px] text-[#74796D]">Duplicates Skipped</p>
                      <p className="text-lg font-bold text-[#292D25]">{importSummary.skippedDuplicates}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-[#F8F5EB] border border-[#E9E2D0]">
                      <p className="text-[11px] text-[#74796D]">Invalid Records</p>
                      <p className="text-lg font-bold text-[#292D25]">{importSummary.skippedInvalid}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-[#F8F5EB] border border-[#E9E2D0]">
                      <p className="text-[11px] text-[#74796D]">Records Requiring Review</p>
                      <p className="text-lg font-bold text-[#292D25]">{importSummary.reviewCount}</p>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  className="px-6 py-2.5 rounded-xl bg-[#3F5135] hover:bg-[#536B43] text-white font-semibold text-sm"
                >
                  Done
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
