import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  List,
  Plus,
  Search,
  MapPin,
  Clock,
  Send,
  Pencil,
  Archive,
  XCircle,
  X,
  CheckCircle2,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Programme, ProgrammeCategory, ProgrammeStatus } from '../../types';
import {
  buildCalendarMonthGrid,
  formatProgrammeDateReadable,
  partitionProgrammes,
} from '../../utils/programmes';

const CATEGORIES: ProgrammeCategory[] = [
  'Sunday Service',
  'Midweek Service',
  'Prayer Meeting',
  'Special Programme',
  'Conference',
  'Youth Programme',
  'Departmental Meeting',
  'Other',
];

const STATUS_LABELS: Record<ProgrammeStatus, string> = {
  scheduled: 'Scheduled',
  completed: 'Completed',
  cancelled: 'Cancelled',
  archived: 'Archived',
};

export const Programmes: React.FC = () => {
  const { programmes, groups, addProgramme, updateProgramme } = useApp();
  const navigate = useNavigate();

  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [timeScope, setTimeScope] = useState<'upcoming' | 'past' | 'all'>('upcoming');

  const now = new Date();
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calMonth, setCalMonth] = useState(now.getMonth());

  // Create / Edit Modal
  const [showModal, setShowModal] = useState(false);
  const [editingProgramme, setEditingProgramme] = useState<Programme | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string>('Sunday Service');
  const [eventDate, setEventDate] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('11:30');
  const [venue, setVenue] = useState('Main Sanctuary');
  const [organisingDepartment, setOrganisingDepartment] = useState('');
  const [status, setStatus] = useState<ProgrammeStatus>('scheduled');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const todayIso = useMemo(() => new Date().toISOString().split('T')[0], []);

  const openCreateModal = (presetDate?: string) => {
    setErrorMsg('');
    setEditingProgramme(null);
    setTitle('');
    setDescription('');
    setCategory('Sunday Service');
    setEventDate(presetDate || todayIso);
    setStartTime('09:00');
    setEndTime('11:30');
    setVenue('Main Sanctuary');
    setOrganisingDepartment('');
    setStatus('scheduled');
    setShowModal(true);
  };

  const openEditModal = (prog: Programme) => {
    setErrorMsg('');
    setEditingProgramme(prog);
    setTitle(prog.title);
    setDescription(prog.description || '');
    setCategory(prog.category || 'Sunday Service');
    setEventDate(prog.eventDate);
    setStartTime(prog.startTime || '');
    setEndTime(prog.endTime || '');
    setVenue(prog.venue || '');
    setOrganisingDepartment(prog.organisingDepartment || '');
    setStatus(prog.status);
    setShowModal(true);
  };

  const handleSaveProgramme = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !eventDate) {
      setErrorMsg('Programme title and date are required.');
      return;
    }

    setErrorMsg('');
    setSubmitting(true);

    if (editingProgramme) {
      const res = await updateProgramme(editingProgramme.id, {
        title: title.trim(),
        description: description.trim(),
        category,
        eventDate,
        startTime: startTime.trim(),
        endTime: endTime.trim(),
        venue: venue.trim(),
        organisingDepartment: organisingDepartment.trim(),
        status,
      });
      setSubmitting(false);
      if (!res.success) {
        setErrorMsg(res.error || 'Failed to update programme.');
        return;
      }
      setSuccessMsg(`Updated programme "${title.trim()}".`);
    } else {
      const res = await addProgramme({
        title: title.trim(),
        description: description.trim(),
        category,
        eventDate,
        startTime: startTime.trim(),
        endTime: endTime.trim(),
        venue: venue.trim(),
        organisingDepartment: organisingDepartment.trim(),
        status,
      });
      setSubmitting(false);
      if (!res.success) {
        setErrorMsg(res.error || 'Failed to create programme.');
        return;
      }
      setSuccessMsg(`Scheduled "${title.trim()}".`);
    }

    setShowModal(false);
    setTimeout(() => setSuccessMsg(''), 3500);
  };

  const handleStatusChange = async (prog: Programme, nextStatus: ProgrammeStatus) => {
    setErrorMsg('');
    const res = await updateProgramme(prog.id, { status: nextStatus });
    if (!res.success) {
      setErrorMsg(res.error || 'Unable to update programme status.');
      return;
    }
    setSuccessMsg(`Marked "${prog.title}" as ${STATUS_LABELS[nextStatus].toLowerCase()}.`);
    setTimeout(() => setSuccessMsg(''), 3500);
  };

  const handlePrepareAnnouncement = (prog: Programme) => {
    navigate('/app/send', { state: { programme: prog } });
  };

  const filteredProgrammes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return programmes.filter(p => {
      const matchesSearch =
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.venue.toLowerCase().includes(q) ||
        p.organisingDepartment.toLowerCase().includes(q);
      const matchesCat = categoryFilter === 'all' || p.category === categoryFilter;
      return matchesSearch && matchesCat;
    });
  }, [programmes, searchQuery, categoryFilter]);

  const partitioned = useMemo(
    () => partitionProgrammes(filteredProgrammes, todayIso),
    [filteredProgrammes, todayIso]
  );

  const displayedList =
    timeScope === 'upcoming'
      ? partitioned.upcoming
      : timeScope === 'past'
        ? partitioned.past
        : filteredProgrammes;

  const calendarCells = useMemo(
    () => buildCalendarMonthGrid(calYear, calMonth),
    [calYear, calMonth]
  );

  const monthLabel = new Date(calYear, calMonth, 1).toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
  });

  const shiftMonth = (delta: number) => {
    const next = new Date(calYear, calMonth + delta, 1);
    setCalYear(next.getFullYear());
    setCalMonth(next.getMonth());
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#292D25]">Programmes &amp; Events</h2>
          <p className="text-sm text-[#74796D]">
            Schedule RCCG True Vine Assembly services, vigils, conferences, and prepare targeted SMS announcements.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="inline-flex rounded-xl border border-[#E9E2D0] bg-[#FFFDF6] p-1">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                viewMode === 'list' ? 'bg-[#3F5135] text-white' : 'text-[#74796D] hover:text-[#292D25]'
              }`}
            >
              <List className="w-3.5 h-3.5" /> List
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                viewMode === 'calendar' ? 'bg-[#3F5135] text-white' : 'text-[#74796D] hover:text-[#292D25]'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" /> Calendar
            </button>
          </div>

          <button
            type="button"
            onClick={() => openCreateModal()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#3F5135] hover:bg-[#536B43] text-white font-semibold text-sm shadow-sm transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4 text-[#DCE4D3]" /> Add Programme
          </button>
        </div>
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

      {/* Filter Bar */}
      <div className="bg-[#FFFDF6] rounded-2xl border border-[#E9E2D0] p-4 sm:p-5 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#74796D]" />
            <input
              type="text"
              aria-label="Search programmes"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search title, venue, department..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] focus:border-[#3F5135] outline-none text-sm text-[#292D25]"
            />
          </div>

          <select
            aria-label="Filter by programme category"
            value={categoryFilter}
            onChange={e => setCategoryFilter(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#FFFDF6] focus:border-[#3F5135] outline-none text-sm text-[#292D25]"
          >
            <option value="all">All Categories</option>
            {CATEGORIES.map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        {viewMode === 'list' && (
          <div className="inline-flex rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setTimeScope('upcoming')}
              className={`px-3 py-1.5 rounded-lg transition-colors ${
                timeScope === 'upcoming' ? 'bg-[#3F5135] text-white' : 'text-[#74796D]'
              }`}
            >
              Upcoming ({partitioned.upcoming.length})
            </button>
            <button
              type="button"
              onClick={() => setTimeScope('past')}
              className={`px-3 py-1.5 rounded-lg transition-colors ${
                timeScope === 'past' ? 'bg-[#3F5135] text-white' : 'text-[#74796D]'
              }`}
            >
              Past &amp; Archived ({partitioned.past.length})
            </button>
            <button
              type="button"
              onClick={() => setTimeScope('all')}
              className={`px-3 py-1.5 rounded-lg transition-colors ${
                timeScope === 'all' ? 'bg-[#3F5135] text-white' : 'text-[#74796D]'
              }`}
            >
              All ({filteredProgrammes.length})
            </button>
          </div>
        )}
      </div>

      {viewMode === 'list' ? (
        displayedList.length === 0 ? (
          <div className="bg-[#FFFDF6] rounded-2xl border border-[#E9E2D0] p-14 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-[#3F5135]/10 text-[#3F5135] flex items-center justify-center mx-auto">
              <CalendarDays className="w-7 h-7" />
            </div>
            <h3 className="text-xl font-bold text-[#292D25]">No programmes in this view</h3>
            <p className="text-sm text-[#74796D] max-w-md mx-auto">
              Add a Sunday service, midweek fellowship, vigil, or special conference to coordinate reminders and attendance.
            </p>
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="px-6 py-2.5 rounded-xl bg-[#3F5135] text-white font-semibold text-sm hover:bg-[#536B43] transition-colors"
            >
              Schedule Programme
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {displayedList.map(prog => (
              <div
                key={prog.id}
                className="bg-[#FFFDF6] rounded-2xl border border-[#E9E2D0] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
              >
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    <span className="font-semibold text-[#536B43]">{prog.category}</span>
                    <span aria-hidden="true" className="text-[#879779]">·</span>
                    <span className="font-semibold text-[#292D25] tabular-nums">
                      {formatProgrammeDateReadable(prog.eventDate)}
                    </span>
                    <span aria-hidden="true" className="text-[#879779]">·</span>
                    <span
                      className={`font-semibold ${
                        prog.status === 'cancelled'
                          ? 'text-red-700'
                          : prog.status === 'archived'
                            ? 'text-[#74796D]'
                            : 'text-[#3F5135]'
                      }`}
                    >
                      {STATUS_LABELS[prog.status]}
                    </span>
                  </div>

                  <h3 className="text-lg font-bold text-[#292D25]">{prog.title}</h3>

                  {prog.description && (
                    <p className="text-sm text-[#74796D] leading-relaxed">{prog.description}</p>
                  )}

                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 text-xs text-[#74796D]">
                    {(prog.startTime || prog.endTime) && (
                      <span className="inline-flex items-center gap-1.5 tabular-nums">
                        <Clock className="w-3.5 h-3.5 text-[#536B43]" />
                        {prog.startTime}
                        {prog.endTime ? ` – ${prog.endTime}` : ''}
                      </span>
                    )}
                    {prog.venue && (
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#536B43]" />
                        {prog.venue}
                      </span>
                    )}
                    {prog.organisingDepartment && (
                      <span className="text-[#292D25] font-medium">
                        Host Unit: {prog.organisingDepartment}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handlePrepareAnnouncement(prog)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#3F5135] hover:bg-[#536B43] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5 text-[#DCE4D3]" /> Prepare Announcement
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(prog)}
                    aria-label={`Edit ${prog.title}`}
                    className="p-2 rounded-xl border border-[#E9E2D0] text-[#292D25] hover:bg-[#F8F5EB] transition-colors"
                    title="Edit programme"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  {prog.status === 'scheduled' && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange(prog, 'cancelled')}
                      aria-label={`Cancel ${prog.title}`}
                      className="p-2 rounded-xl border border-[#E9E2D0] text-[#74796D] hover:text-red-700 hover:bg-red-50 transition-colors"
                      title="Mark as cancelled"
                    >
                      <XCircle className="w-4 h-4" />
                    </button>
                  )}
                  {prog.status !== 'archived' && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange(prog, 'archived')}
                      aria-label={`Archive ${prog.title}`}
                      className="p-2 rounded-xl border border-[#E9E2D0] text-[#74796D] hover:text-[#3F5135] hover:bg-[#F8F5EB] transition-colors"
                      title="Archive programme"
                    >
                      <Archive className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        /* Month Calendar View */
        <div className="bg-[#FFFDF6] rounded-2xl border border-[#E9E2D0] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-[#292D25]">{monthLabel}</h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => shiftMonth(-1)}
                className="p-2 rounded-xl border border-[#E9E2D0] hover:bg-[#F8F5EB] text-[#292D25]"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => shiftMonth(1)}
                className="p-2 rounded-xl border border-[#E9E2D0] hover:bg-[#F8F5EB] text-[#292D25]"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold text-[#74796D] pb-1">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
              <div key={day}>{day}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-2">
            {calendarCells.map((cell, idx) => {
              if (!cell.dateIso || !cell.dayNumber) {
                return <div key={idx} className="min-h-24 rounded-xl bg-[#F8F5EB]/40" />;
              }
              const dayEvents = filteredProgrammes.filter(p => p.eventDate === cell.dateIso);
              const isToday = cell.dateIso === todayIso;
              return (
                <div
                  key={cell.dateIso}
                  className={`min-h-24 rounded-xl border p-2 flex flex-col gap-1.5 ${
                    isToday
                      ? 'border-[#3F5135] bg-[#DCE4D3]/25'
                      : 'border-[#E9E2D0] bg-[#FFFDF6]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-bold tabular-nums ${isToday ? 'text-[#3F5135]' : 'text-[#292D25]'}`}>
                      {cell.dayNumber}
                    </span>
                    <button
                      type="button"
                      aria-label={`Add programme on ${cell.dateIso}`}
                      onClick={() => openCreateModal(cell.dateIso || undefined)}
                      className="text-[#879779] hover:text-[#3F5135] p-0.5 rounded"
                      title="Schedule on this date"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="space-y-1">
                    {dayEvents.map(ev => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => openEditModal(ev)}
                        className="w-full text-left px-1.5 py-1 rounded bg-[#3F5135] text-white text-[11px] font-medium truncate hover:bg-[#536B43]"
                        title={`${ev.title} (${ev.startTime || 'All day'})`}
                      >
                        {ev.title}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Create / Edit Programme Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-[#292D25]/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#FFFDF6] rounded-2xl max-w-lg w-full p-6 sm:p-8 space-y-5 shadow-2xl relative border border-[#E9E2D0] my-8">
            <button
              type="button"
              aria-label="Close programme dialog"
              onClick={() => setShowModal(false)}
              className="absolute right-5 top-5 p-2 rounded-lg text-[#74796D] hover:bg-[#F8F5EB]"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-xl font-bold text-[#292D25]">
              {editingProgramme ? 'Edit Programme' : 'Schedule Church Programme'}
            </h3>

            <form onSubmit={handleSaveProgramme} className="space-y-4">
              <div>
                <label htmlFor="prog-title" className="block text-xs font-semibold text-[#292D25] mb-1">
                  Programme Title
                </label>
                <input
                  id="prog-title"
                  type="text"
                  required
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  placeholder="e.g. Thanksgiving Sunday Service"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] focus:border-[#3F5135] outline-none text-sm text-[#292D25]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="prog-category" className="block text-xs font-semibold text-[#292D25] mb-1">
                    Category
                  </label>
                  <select
                    id="prog-category"
                    value={category}
                    onChange={e => setCategory(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#FFFDF6] focus:border-[#3F5135] outline-none text-sm text-[#292D25]"
                  >
                    {CATEGORIES.map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="prog-date" className="block text-xs font-semibold text-[#292D25] mb-1">
                    Event Date
                  </label>
                  <input
                    id="prog-date"
                    type="date"
                    required
                    value={eventDate}
                    onChange={e => setEventDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] focus:border-[#3F5135] outline-none text-sm text-[#292D25]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="prog-start" className="block text-xs font-semibold text-[#292D25] mb-1">
                    Start Time
                  </label>
                  <input
                    id="prog-start"
                    type="time"
                    value={startTime}
                    onChange={e => setStartTime(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] focus:border-[#3F5135] outline-none text-sm text-[#292D25]"
                  />
                </div>
                <div>
                  <label htmlFor="prog-end" className="block text-xs font-semibold text-[#292D25] mb-1">
                    End Time
                  </label>
                  <input
                    id="prog-end"
                    type="time"
                    value={endTime}
                    onChange={e => setEndTime(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] focus:border-[#3F5135] outline-none text-sm text-[#292D25]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="prog-venue" className="block text-xs font-semibold text-[#292D25] mb-1">
                    Venue / Location
                  </label>
                  <input
                    id="prog-venue"
                    type="text"
                    value={venue}
                    onChange={e => setVenue(e.target.value)}
                    placeholder="Main Sanctuary"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] focus:border-[#3F5135] outline-none text-sm text-[#292D25]"
                  />
                </div>
                <div>
                  <label htmlFor="prog-dept" className="block text-xs font-semibold text-[#292D25] mb-1">
                    Organising Department
                  </label>
                  <select
                    id="prog-dept"
                    value={organisingDepartment}
                    onChange={e => setOrganisingDepartment(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#FFFDF6] focus:border-[#3F5135] outline-none text-sm text-[#292D25]"
                  >
                    <option value="">General Assembly</option>
                    {groups.filter(g => !g.isArchived).map(g => (
                      <option key={g.id} value={g.name}>{g.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {editingProgramme && (
                <div>
                  <label htmlFor="prog-status" className="block text-xs font-semibold text-[#292D25] mb-1">
                    Status
                  </label>
                  <select
                    id="prog-status"
                    value={status}
                    onChange={e => setStatus(e.target.value as ProgrammeStatus)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#FFFDF6] focus:border-[#3F5135] outline-none text-sm text-[#292D25]"
                  >
                    <option value="scheduled">Scheduled</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              )}

              <div>
                <label htmlFor="prog-desc" className="block text-xs font-semibold text-[#292D25] mb-1">
                  Programme Details / Notes
                </label>
                <textarea
                  id="prog-desc"
                  rows={3}
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  placeholder="Theme, scripture focus, or reminder details for attendees..."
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
                  {submitting ? 'Saving...' : editingProgramme ? 'Save Changes' : 'Schedule Programme'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
