import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  FolderKanban,
  Users,
  Plus,
  Trash2,
  X,
  AlertCircle,
  CheckCircle2,
  Pencil,
  Archive,
  ArchiveRestore,
  Send,
  ArrowLeft,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ContactGroup } from '../../types';

export const ContactGroups: React.FC = () => {
  const { groups, contacts, addGroup, updateGroup, deleteGroup } = useApp();
  const navigate = useNavigate();

  const [showModal, setShowModal] = useState(false);
  const [editingGroup, setEditingGroup] = useState<ContactGroup | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ContactGroup | null>(null);

  const openCreateModal = () => {
    setErrorMsg('');
    setEditingGroup(null);
    setName('');
    setDescription('');
    setShowModal(true);
  };

  const openEditModal = (group: ContactGroup) => {
    setErrorMsg('');
    setEditingGroup(group);
    setName(group.name);
    setDescription(group.description || '');
    setShowModal(true);
  };

  const handleSaveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setErrorMsg('');
    setSubmitting(true);

    if (editingGroup) {
      const res = await updateGroup(
        editingGroup.id,
        { name: trimmed, description: description.trim() },
        editingGroup.name
      );
      setSubmitting(false);
      if (!res.success) {
        setErrorMsg(res.error || 'Failed to update department.');
        return;
      }
      setSuccessMsg(`Updated department "${trimmed}".`);
    } else {
      const res = await addGroup({ name: trimmed, description: description.trim() });
      setSubmitting(false);
      if (!res.success) {
        setErrorMsg(res.error || 'Failed to create department.');
        return;
      }
      setSuccessMsg(`Created department "${trimmed}".`);
    }

    setShowModal(false);
    setTimeout(() => setSuccessMsg(''), 3500);
  };

  const handleToggleArchive = async (group: ContactGroup) => {
    setErrorMsg('');
    const nextArchived = !group.isArchived;
    const res = await updateGroup(group.id, { isArchived: nextArchived });
    if (!res.success) {
      setErrorMsg(res.error || 'Unable to update department archive status.');
      return;
    }
    setSuccessMsg(
      nextArchived
        ? `Archived department "${group.name}".`
        : `Restored department "${group.name}".`
    );
    setTimeout(() => setSuccessMsg(''), 3500);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    const res = await deleteGroup(deleteTarget.id);
    setSubmitting(false);
    if (!res.success) {
      setErrorMsg(res.error || 'Failed to delete department.');
    } else {
      setSuccessMsg(`Deleted department "${deleteTarget.name}".`);
      setTimeout(() => setSuccessMsg(''), 3500);
    }
    setDeleteTarget(null);
  };

  const visibleGroups = groups.filter(g => (showArchived ? Boolean(g.isArchived) : !g.isArchived));
  const archivedCount = groups.filter(g => g.isArchived).length;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#536B43] font-semibold mb-1">
            <Link to="/app/contacts" className="inline-flex items-center gap-1 hover:underline">
              <ArrowLeft className="w-3.5 h-3.5" /> Church Directory
            </Link>
          </div>
          <h2 className="text-2xl font-bold text-[#292D25]">Departments &amp; Ministries</h2>
          <p className="text-sm text-[#74796D]">
            Organise church units such as Choir, Ushering, Media Team, Protocol, Youth, and Workers for targeted communication.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#3F5135] hover:bg-[#536B43] text-white font-semibold text-sm shadow-sm transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4 text-[#DCE4D3]" /> Create Department
        </button>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      {archivedCount > 0 && (
        <div className="flex justify-end">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#292D25] cursor-pointer">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={e => setShowArchived(e.target.checked)}
              className="w-4 h-4 rounded border-[#E9E2D0] text-[#3F5135] focus:ring-[#3F5135]"
            />
            <span>Show Archived Departments ({archivedCount})</span>
          </label>
        </div>
      )}

      {visibleGroups.length === 0 ? (
        <div className="bg-[#FFFDF6] rounded-2xl border border-[#E9E2D0] p-14 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[#3F5135]/10 text-[#3F5135] flex items-center justify-center mx-auto">
            <FolderKanban className="w-7 h-7" />
          </div>
          <h3 className="text-xl font-bold text-[#292D25]">
            {showArchived ? 'No archived departments' : 'No departments created yet'}
          </h3>
          <p className="text-sm text-[#74796D] max-w-md mx-auto">
            {showArchived
              ? 'Archived departments will appear here when hidden from active directory selection.'
              : 'Create your first church department or ministry group to organise contacts and send targeted announcements.'}
          </p>
          {!showArchived && (
            <div className="pt-2">
              <button
                type="button"
                onClick={openCreateModal}
                className="px-6 py-2.5 rounded-xl bg-[#3F5135] text-white font-semibold text-sm hover:bg-[#536B43] transition-colors"
              >
                Create Department
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {visibleGroups.map(g => {
            const count = contacts.filter(
              c => !c.isArchived && (c.departments.includes(g.name) || c.group === g.name)
            ).length;
            return (
              <div
                key={g.id}
                className="p-6 rounded-2xl bg-[#FFFDF6] border border-[#E9E2D0] space-y-5 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-11 h-11 rounded-xl bg-[#F8F5EB] text-[#3F5135] border border-[#E9E2D0] flex items-center justify-center">
                      <FolderKanban className="w-5 h-5" />
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(g)}
                        aria-label={`Edit department ${g.name}`}
                        title="Rename or edit department"
                        className="p-2 text-[#74796D] hover:text-[#3F5135] rounded-lg hover:bg-[#F8F5EB] transition-colors"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleArchive(g)}
                        aria-label={g.isArchived ? `Restore department ${g.name}` : `Archive department ${g.name}`}
                        title={g.isArchived ? 'Restore department' : 'Archive department'}
                        className="p-2 text-[#74796D] hover:text-[#3F5135] rounded-lg hover:bg-[#F8F5EB] transition-colors"
                      >
                        {g.isArchived ? (
                          <ArchiveRestore className="w-4 h-4" />
                        ) : (
                          <Archive className="w-4 h-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(g)}
                        aria-label={`Delete department ${g.name}`}
                        title="Delete department"
                        className="p-2 text-[#74796D] hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <h3 className="text-lg font-bold text-[#292D25]">{g.name}</h3>
                  <p className="text-sm text-[#74796D] leading-relaxed">
                    {g.description || 'No description provided.'}
                  </p>
                </div>

                <div className="pt-4 border-t border-[#E9E2D0] flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-[#74796D] flex items-center gap-1.5 tabular-nums">
                    <Users className="w-4 h-4 text-[#3F5135]" /> {count} member{count === 1 ? '' : 's'}
                  </span>
                  {!g.isArchived && (
                    <button
                      type="button"
                      onClick={() => navigate('/app/send', { state: { departmentName: g.name } })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F8F5EB] hover:bg-[#3F5135] hover:text-white text-[#3F5135] text-xs font-semibold border border-[#E9E2D0] transition-colors whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5" /> Message Unit
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-[#292D25]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#FFFDF6] rounded-2xl max-w-md w-full p-6 sm:p-8 space-y-5 shadow-2xl relative border border-[#E9E2D0]">
            <button
              type="button"
              aria-label="Close department dialog"
              onClick={() => setShowModal(false)}
              className="absolute right-5 top-5 p-2 rounded-lg text-[#74796D] hover:bg-[#F8F5EB]"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className="text-xl font-bold text-[#292D25]">
              {editingGroup ? 'Edit Department' : 'Create Department'}
            </h3>

            <form onSubmit={handleSaveGroup} className="space-y-4">
              <div>
                <label htmlFor="dept-name-input" className="block text-xs font-semibold text-[#292D25] mb-1">
                  Department / Ministry Name
                </label>
                <input
                  id="dept-name-input"
                  type="text"
                  required
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="e.g. Sanctuary Choir"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] focus:border-[#3F5135] outline-none text-sm text-[#292D25]"
                />
              </div>

              <div>
                <label htmlFor="dept-desc-input" className="block text-xs font-semibold text-[#292D25] mb-1">
                  Description
                </label>
                <textarea
                  id="dept-desc-input"
                  rows={3}
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  placeholder="Brief description of this church unit or ministry..."
                  className="w-full p-3.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] focus:border-[#3F5135] outline-none text-sm text-[#292D25] resize-none"
                />
              </div>

              <div className="pt-2 flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-[#E9E2D0] text-[#292D25] font-semibold text-sm hover:bg-[#F8F5EB]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2.5 rounded-xl bg-[#3F5135] hover:bg-[#536B43] text-white font-semibold text-sm shadow-sm disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : editingGroup ? 'Save Changes' : 'Create Department'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Delete Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-[#292D25]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#FFFDF6] rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl border border-[#E9E2D0]">
            <h3 className="text-lg font-bold text-[#292D25]">Delete Department</h3>
            <p className="text-sm text-[#74796D]">
              Delete <strong className="text-[#292D25]">{deleteTarget.name}</strong>? Member contacts will remain in the Church Directory.
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setDeleteTarget(null)}
                className="flex-1 py-2.5 rounded-xl border border-[#E9E2D0] text-[#292D25] font-semibold text-sm hover:bg-[#F8F5EB]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmDelete}
                className="flex-1 py-2.5 rounded-xl bg-red-700 hover:bg-red-800 text-white font-semibold text-sm disabled:opacity-50"
              >
                {submitting ? 'Deleting...' : 'Delete Department'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
