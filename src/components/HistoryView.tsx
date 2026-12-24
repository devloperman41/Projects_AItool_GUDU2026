import { useMemo, useState, type FormEvent } from 'react';
import { format, startOfDay, subDays } from 'date-fns';
import { Download, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { escapeCsvCell, formatCurrency, formatDuration } from '../lib/format';
import { calculateEarnings } from '../lib/validation';
import type { TimeEntryInput } from '../hooks/useTaskoraData';
import type { EntryMode, Project, TimeEntry, UserProfile } from '../lib/types';

interface HistoryViewProps {
  profile: UserProfile;
  projects: Project[];
  entries: TimeEntry[];
  onCreateEntry: (input: TimeEntryInput) => Promise<TimeEntry | null>;
  onUpdateEntry: (entryId: string, input: TimeEntryInput) => Promise<void>;
  onDeleteEntry: (entryId: string) => Promise<void>;
}

type DateRangeKey = 'today' | '7d' | '30d' | 'all';

export function HistoryView({
  profile,
  projects,
  entries,
  onCreateEntry,
  onUpdateEntry,
  onDeleteEntry,
}: HistoryViewProps) {
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('all');
  const [modeFilter, setModeFilter] = useState<'all' | EntryMode>('all');
  const [billableFilter, setBillableFilter] = useState<'all' | 'billable' | 'nonbillable'>('all');
  const [dateRange, setDateRange] = useState<DateRangeKey>('30d');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TimeEntry | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<TimeEntry | null>(null);

  const [title, setTitle] = useState('');
  const [projectId, setProjectId] = useState('');
  const [mode, setMode] = useState<EntryMode>('manual');
  const [dateStr, setDateStr] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [billable, setBillable] = useState(true);
  const [hourlyRate, setHourlyRate] = useState(profile.defaultHourlyRate);
  const [notes, setNotes] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const minMs =
      dateRange === 'today'
        ? startOfDay(new Date()).getTime()
        : dateRange === '7d'
          ? startOfDay(subDays(new Date(), 6)).getTime()
          : dateRange === '30d'
            ? startOfDay(subDays(new Date(), 29)).getTime()
            : 0;

    return entries.filter((e) => {
      if (e.startedAtMs < minMs) return false;
      if (projectFilter !== 'all') {
        if (projectFilter === 'none' && e.projectId !== '') return false;
        if (projectFilter !== 'none' && e.projectId !== projectFilter) return false;
      }
      if (modeFilter !== 'all' && e.mode !== modeFilter) return false;
      if (billableFilter === 'billable' && !e.billable) return false;
      if (billableFilter === 'nonbillable' && e.billable) return false;
      if (q) {
        const hay = `${e.title} ${e.projectName} ${e.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [entries, search, projectFilter, modeFilter, billableFilter, dateRange]);

  const totals = useMemo(() => {
    return filtered.reduce(
      (acc, e) => {
        acc.seconds += e.durationSeconds;
        acc.earnings += e.earnings;
        return acc;
      },
      { seconds: 0, earnings: 0 },
    );
  }, [filtered]);

  const openNew = () => {
    setEditing(null);
    setTitle('');
    setProjectId('');
    setMode('manual');
    setDateStr(format(new Date(), 'yyyy-MM-dd'));
    setDurationMinutes(30);
    setBillable(true);
    setHourlyRate(profile.defaultHourlyRate);
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (entry: TimeEntry) => {
    setEditing(entry);
    setTitle(entry.title);
    setProjectId(entry.projectId);
    setMode(entry.mode);
    setDateStr(format(new Date(entry.startedAtMs), 'yyyy-MM-dd'));
    setDurationMinutes(Math.max(1, Math.round(entry.durationSeconds / 60)));
    setBillable(entry.billable);
    setHourlyRate(entry.hourlyRate);
    setNotes(entry.notes);
    setModalOpen(true);
  };

  const handleProjectPick = (nextId: string) => {
    setProjectId(nextId);
    const match = projects.find((p) => p.id === nextId);
    if (match) {
      setBillable(match.billable);
      setHourlyRate(match.hourlyRate);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const selectedProj = projects.find((p) => p.id === projectId);
      const parsedDate = new Date(`${dateStr}T10:00:00`);
      const startedAtMs = Number.isNaN(parsedDate.getTime()) ? Date.now() : parsedDate.getTime();
      const durationSeconds = Math.max(60, Math.round(durationMinutes * 60));

      const payload: TimeEntryInput = {
        projectId: selectedProj ? selectedProj.id : '',
        projectName: selectedProj ? selectedProj.name : '',
        title,
        mode,
        startedAtMs,
        endedAtMs: startedAtMs + durationSeconds * 1000,
        durationSeconds,
        billable,
        hourlyRate,
        currency: editing ? editing.currency : profile.currency,
        notes,
        debtDeltaMinutes: editing ? editing.debtDeltaMinutes : 0,
      };

      if (editing) {
        await onUpdateEntry(editing.id, payload);
      } else {
        await onCreateEntry(payload);
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    const header = [
      'Date',
      'Title',
      'Project',
      'Mode',
      'Duration (min)',
      'Billable',
      'Hourly Rate',
      'Earnings',
      'Currency',
      'Notes',
    ];
    const rows = filtered.map((e) => [
      format(new Date(e.startedAtMs), 'yyyy-MM-dd HH:mm'),
      e.title,
      e.projectName || 'No project',
      e.mode,
      Math.round(e.durationSeconds / 60),
      e.billable ? 'Yes' : 'No',
      e.hourlyRate,
      e.earnings,
      e.currency,
      e.notes,
    ]);
    const csv = [header, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `taskora-time-history-${format(new Date(), 'yyyy-MM-dd')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const modalEarningsPreview = calculateEarnings(durationMinutes * 60, hourlyRate, billable);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white border border-[#E6E7EE] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[#6E7485] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search sessions, projects, or notes…"
              className="w-full pl-9 pr-3.5 py-2 text-sm bg-[#F8F8FA] border border-[#E6E7EE] rounded-lg focus:bg-white focus:border-[#5B3FF6] outline-none"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#14161D] bg-[#F2F2F6] hover:bg-[#E6E7EE] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={openNew}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-[#5B3FF6] hover:bg-[#4A2FE0] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Log entry
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[#F2F2F6]">
          <div className="inline-flex items-center gap-1 p-1 bg-[#F2F2F6] rounded-lg">
            {(['today', '7d', '30d', 'all'] as DateRangeKey[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setDateRange(key)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  dateRange === key ? 'bg-white text-[#14161D] shadow-sm' : 'text-[#525766]'
                }`}
              >
                {key === 'today' ? 'Today' : key === '7d' ? '7 days' : key === '30d' ? '30 days' : 'All'}
              </button>
            ))}
          </div>

          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            aria-label="Filter by project"
            className="px-3 py-1.5 text-xs bg-white border border-[#E6E7EE] rounded-lg text-[#14161D] outline-none cursor-pointer"
          >
            <option value="all">All projects</option>
            <option value="none">No project</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <select
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value as 'all' | EntryMode)}
            aria-label="Filter by mode"
            className="px-3 py-1.5 text-xs bg-white border border-[#E6E7EE] rounded-lg text-[#14161D] outline-none cursor-pointer"
          >
            <option value="all">All types</option>
            <option value="focus">Focus</option>
            <option value="break">Break</option>
            <option value="manual">Manual</option>
          </select>

          <select
            value={billableFilter}
            onChange={(e) => setBillableFilter(e.target.value as 'all' | 'billable' | 'nonbillable')}
            aria-label="Filter by billable"
            className="px-3 py-1.5 text-xs bg-white border border-[#E6E7EE] rounded-lg text-[#14161D] outline-none cursor-pointer"
          >
            <option value="all">All billing</option>
            <option value="billable">Billable only</option>
            <option value="nonbillable">Non-billable</option>
          </select>

          <div className="ml-auto text-xs text-[#6E7485] flex items-center gap-3 font-mono tabular-nums">
            <span>{filtered.length} entries</span>
            <span>·</span>
            <span className="text-[#14161D] font-medium">{formatDuration(totals.seconds)}</span>
            <span>·</span>
            <span className="text-[#15803D] font-medium">
              {formatCurrency(totals.earnings, profile.currency)}
            </span>
          </div>
        </div>
      </div>

      {/* Entries Table */}
      <div className="bg-white border border-[#E6E7EE] rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-base font-semibold text-[#14161D] mb-1.5">No matching time entries</p>
            <p className="text-sm text-[#6E7485] mb-5">
              Adjust your filters or log a manual entry to keep your ledger accurate.
            </p>
            <button
              type="button"
              onClick={openNew}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#14161D] hover:bg-[#262936] rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Log manual entry
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-[#E6E7EE] bg-[#F8F8FA] text-[12px] font-medium text-[#6E7485]">
                  <th className="py-3 px-5">Session</th>
                  <th className="py-3 px-4">Project · Type</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Duration</th>
                  <th className="py-3 px-4 text-right">Earnings</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E7EE] text-sm">
                {filtered.map((entry) => (
                  <tr key={entry.id} className="hover:bg-[#F8F8FA]/80 transition-colors">
                    <td className="py-3 px-5 max-w-[260px]">
                      <p className="font-medium text-[#14161D] truncate">{entry.title}</p>
                      {entry.notes && (
                        <p className="text-xs text-[#6E7485] truncate mt-0.5">{entry.notes}</p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#525766]">
                      <span>{entry.projectName || 'No project'}</span>
                      <span className="mx-1.5 text-[#D4D6E0]">·</span>
                      <span className="capitalize">{entry.mode}</span>
                      {entry.debtDeltaMinutes !== 0 && (
                        <>
                          <span className="mx-1.5 text-[#D4D6E0]">·</span>
                          <span
                            className={
                              entry.debtDeltaMinutes > 0 ? 'text-[#B45309]' : 'text-[#15803D]'
                            }
                          >
                            {entry.debtDeltaMinutes > 0
                              ? `+${entry.debtDeltaMinutes}m debt`
                              : `${entry.debtDeltaMinutes}m repaid`}
                          </span>
                        </>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#525766] whitespace-nowrap font-mono tabular-nums">
                      {format(new Date(entry.startedAtMs), 'd MMM yyyy')}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-medium text-[#14161D] whitespace-nowrap">
                      {formatDuration(entry.durationSeconds)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                      {entry.billable ? (
                        <span className="text-[#15803D] font-medium">
                          {formatCurrency(entry.earnings, entry.currency)}
                        </span>
                      ) : (
                        <span className="text-[#6E7485]">Non-billable</span>
                      )}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(entry)}
                        className="p-1.5 text-[#525766] hover:text-[#14161D] hover:bg-[#F2F2F6] rounded-md transition-colors cursor-pointer mr-1"
                        aria-label={`Edit ${entry.title}`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(entry)}
                        className="p-1.5 text-[#6E7485] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-md transition-colors cursor-pointer"
                        aria-label={`Delete ${entry.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Entry Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-[#14161D]/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-md bg-white border border-[#E6E7EE] rounded-2xl p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#14161D]">
                {editing ? 'Edit time entry' : 'Log time entry'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-[#6E7485] hover:text-[#14161D] cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label htmlFor="entry-title" className="block text-xs font-medium text-[#525766] mb-1.5">
                Task / session label
              </label>
              <input
                id="entry-title"
                type="text"
                required
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. API integration & testing"
                className="w-full px-3.5 py-2 text-sm border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="entry-project" className="block text-xs font-medium text-[#525766] mb-1.5">
                  Project
                </label>
                <select
                  id="entry-project"
                  value={projectId}
                  onChange={(e) => handleProjectPick(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none cursor-pointer"
                >
                  <option value="">No project</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="entry-mode" className="block text-xs font-medium text-[#525766] mb-1.5">
                  Type
                </label>
                <select
                  id="entry-mode"
                  value={mode}
                  onChange={(e) => setMode(e.target.value as EntryMode)}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none cursor-pointer"
                >
                  <option value="focus">Focus</option>
                  <option value="manual">Manual</option>
                  <option value="break">Break</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="entry-date" className="block text-xs font-medium text-[#525766] mb-1.5">
                  Date
                </label>
                <input
                  id="entry-date"
                  type="date"
                  required
                  value={dateStr}
                  onChange={(e) => setDateStr(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none"
                />
              </div>

              <div>
                <label htmlFor="entry-duration" className="block text-xs font-medium text-[#525766] mb-1.5">
                  Duration (minutes)
                </label>
                <input
                  id="entry-duration"
                  type="number"
                  required
                  min={1}
                  max={1440}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 pt-1">
              <label className="inline-flex items-center gap-2 text-sm text-[#525766] cursor-pointer">
                <input
                  type="checkbox"
                  checked={billable}
                  onChange={(e) => setBillable(e.target.checked)}
                  className="w-4 h-4 accent-[#5B3FF6] rounded cursor-pointer"
                />
                <span>Billable</span>
              </label>

              {billable && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[#6E7485]">{profile.currency}/hr</span>
                  <input
                    type="number"
                    min={0}
                    max={1000000}
                    value={hourlyRate}
                    onChange={(e) => setHourlyRate(Number(e.target.value))}
                    className="w-28 px-2.5 py-1.5 text-sm font-mono tabular-nums border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none"
                  />
                </div>
              )}
            </div>

            {billable && (
              <p className="text-xs text-[#6E7485] font-mono tabular-nums">
                Calculated earnings:{' '}
                <strong className="text-[#15803D]">
                  {formatCurrency(modalEarningsPreview, editing ? editing.currency : profile.currency)}
                </strong>
              </p>
            )}

            <div>
              <label htmlFor="entry-notes" className="block text-xs font-medium text-[#525766] mb-1.5">
                Notes (optional)
              </label>
              <textarea
                id="entry-notes"
                rows={2}
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Context for client invoice or personal review"
                className="w-full px-3.5 py-2 text-sm border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E6E7EE]">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 text-sm font-medium text-[#525766] hover:text-[#14161D] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 text-sm font-medium text-white bg-[#14161D] hover:bg-[#262936] rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Saving…' : editing ? 'Save changes' : 'Add entry'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirm */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-[#14161D]/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white border border-[#E6E7EE] rounded-2xl p-6 shadow-xl">
            <h3 className="text-base font-semibold text-[#14161D] mb-2">Delete entry?</h3>
            <p className="text-sm text-[#525766] mb-5">
              Remove <strong>{confirmDelete.title}</strong> ({formatDuration(confirmDelete.durationSeconds)}) from
              your history permanently.
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 text-sm font-medium text-[#525766] hover:text-[#14161D] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const id = confirmDelete.id;
                  setConfirmDelete(null);
                  await onDeleteEntry(id);
                }}
                className="px-4 py-2 text-sm font-medium text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-lg transition-colors cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
