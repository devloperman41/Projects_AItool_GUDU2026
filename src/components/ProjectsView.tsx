import { useMemo, useState, type FormEvent } from 'react';
import { Archive, ArchiveRestore, Calculator, Pencil, Play, Plus, Trash2, X } from 'lucide-react';
import { formatCurrency, formatHoursDecimal } from '../lib/format';
import { PROJECT_COLORS } from '../lib/validation';
import type { ProjectInput } from '../hooks/useTaskoraData';
import type { Project, TimeEntry, UserProfile } from '../lib/types';

interface ProjectsViewProps {
  profile: UserProfile;
  projects: Project[];
  entries: TimeEntry[];
  onCreate: (input: ProjectInput) => Promise<Project | null>;
  onUpdate: (projectId: string, input: ProjectInput) => Promise<void>;
  onDelete: (projectId: string) => Promise<void>;
  onStartProjectTimer: (project: Project) => Promise<void>;
}

const EMPTY_FORM: ProjectInput = {
  name: '',
  client: '',
  color: PROJECT_COLORS[0],
  hourlyRate: 1500,
  billable: true,
  archived: false,
  targetHours: 20,
};

export function ProjectsView({
  profile,
  projects,
  entries,
  onCreate,
  onUpdate,
  onDelete,
  onStartProjectTimer,
}: ProjectsViewProps) {
  const [showArchived, setShowArchived] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [form, setForm] = useState<ProjectInput>({ ...EMPTY_FORM, hourlyRate: profile.defaultHourlyRate });
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Project | null>(null);

  // Quick interactive earnings calculator
  const [calcHours, setCalcHours] = useState(40);
  const [calcRate, setCalcRate] = useState(profile.defaultHourlyRate || 1500);
  const [calcTaxPct, setCalcTaxPct] = useState(18);

  const statsByProject = useMemo(() => {
    const map = new Map<string, { seconds: number; earnings: number; count: number }>();
    for (const e of entries) {
      if (!e.projectId) continue;
      const prev = map.get(e.projectId) ?? { seconds: 0, earnings: 0, count: 0 };
      prev.seconds += e.durationSeconds;
      prev.earnings += e.earnings;
      prev.count += 1;
      map.set(e.projectId, prev);
    }
    return map;
  }, [entries]);

  const visibleProjects = useMemo(
    () => projects.filter((p) => (showArchived ? p.archived : !p.archived)),
    [projects, showArchived],
  );

  const openNew = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, hourlyRate: profile.defaultHourlyRate });
    setModalOpen(true);
  };

  const openEdit = (p: Project) => {
    setEditing(p);
    setForm({
      name: p.name,
      client: p.client,
      color: p.color,
      hourlyRate: p.hourlyRate,
      billable: p.billable,
      archived: p.archived,
      targetHours: p.targetHours,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      if (editing) {
        await onUpdate(editing.id, form);
      } else {
        await onCreate(form);
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const calcSubtotal = Math.max(0, calcHours) * Math.max(0, calcRate);
  const calcGst = calcSubtotal * (Math.max(0, calcTaxPct) / 100);
  const calcTotal = calcSubtotal + calcGst;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-sm text-[#525766]">
            Manage client rates, budgeted hours, and real-time billable totals in {profile.currency}.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-[#F2F2F6] rounded-lg">
            <button
              type="button"
              onClick={() => setShowArchived(false)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                !showArchived ? 'bg-white text-[#14161D] shadow-sm' : 'text-[#525766]'
              }`}
            >
              Active ({projects.filter((p) => !p.archived).length})
            </button>
            <button
              type="button"
              onClick={() => setShowArchived(true)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showArchived ? 'bg-white text-[#14161D] shadow-sm' : 'text-[#525766]'
              }`}
            >
              Archived ({projects.filter((p) => p.archived).length})
            </button>
          </div>

          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#5B3FF6] hover:bg-[#4A2FE0] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New project
          </button>
        </div>
      </div>

      {/* Projects Table / Grid */}
      {visibleProjects.length === 0 ? (
        <div className="bg-white border border-[#E6E7EE] rounded-2xl p-12 text-center">
          <h3 className="text-base font-semibold text-[#14161D] mb-1.5">
            {showArchived ? 'No archived projects' : 'No active projects yet'}
          </h3>
          <p className="text-sm text-[#6E7485] mb-5 max-w-md mx-auto">
            {showArchived
              ? 'Projects you archive will appear here with all historical earnings preserved.'
              : 'Create your first client or internal project with an hourly rate to automatically calculate billable earnings.'}
          </p>
          {!showArchived && (
            <button
              type="button"
              onClick={openNew}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#14161D] hover:bg-[#262936] rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Create first project
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleProjects.map((project) => {
            const st = statsByProject.get(project.id) ?? { seconds: 0, earnings: 0, count: 0 };
            const loggedHours = st.seconds / 3600;
            const projectedTotal = project.billable ? project.targetHours * project.hourlyRate : 0;
            const progressPct =
              project.targetHours > 0 ? Math.min(100, Math.round((loggedHours / project.targetHours) * 100)) : 0;

            return (
              <div
                key={project.id}
                className="bg-white border border-[#E6E7EE] rounded-2xl p-6 flex flex-col justify-between gap-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div className="min-w-0">
                      <p className="text-xs text-[#6E7485] mb-1 flex items-center gap-2">
                        <span
                          className="inline-block w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: project.color }}
                          aria-hidden="true"
                        />
                        <span className="truncate">
                          {project.client || 'Internal'} · {project.billable ? 'Billable' : 'Non-billable'}
                        </span>
                      </p>
                      <h3 className="text-lg font-semibold text-[#14161D] truncate">{project.name}</h3>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {!project.archived && (
                        <button
                          type="button"
                          onClick={() => void onStartProjectTimer(project)}
                          className="p-2 text-[#5B3FF6] hover:bg-[#F2EFFF] rounded-lg transition-colors cursor-pointer"
                          title="Start timer on this project"
                          aria-label={`Start timer for ${project.name}`}
                        >
                          <Play className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEdit(project)}
                        className="p-2 text-[#525766] hover:bg-[#F2F2F6] rounded-lg transition-colors cursor-pointer"
                        title="Edit project"
                        aria-label={`Edit ${project.name}`}
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void onUpdate(project.id, {
                            name: project.name,
                            client: project.client,
                            color: project.color,
                            hourlyRate: project.hourlyRate,
                            billable: project.billable,
                            archived: !project.archived,
                            targetHours: project.targetHours,
                          })
                        }
                        className="p-2 text-[#525766] hover:bg-[#F2F2F6] rounded-lg transition-colors cursor-pointer"
                        title={project.archived ? 'Restore project' : 'Archive project'}
                        aria-label={project.archived ? `Restore ${project.name}` : `Archive ${project.name}`}
                      >
                        {project.archived ? (
                          <ArchiveRestore className="w-4 h-4" />
                        ) : (
                          <Archive className="w-4 h-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(project)}
                        className="p-2 text-[#6E7485] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg transition-colors cursor-pointer"
                        title="Delete project"
                        aria-label={`Delete ${project.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-4 pt-3 border-t border-[#F2F2F6]">
                    <div>
                      <p className="text-[11px] text-[#6E7485] mb-0.5">Rate</p>
                      <p className="font-mono tabular-nums text-sm font-medium text-[#14161D]">
                        {project.billable ? `${formatCurrency(project.hourlyRate, profile.currency)}/hr` : '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#6E7485] mb-0.5">Logged</p>
                      <p className="font-mono tabular-nums text-sm font-medium text-[#14161D]">
                        {formatHoursDecimal(st.seconds)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#6E7485] mb-0.5">Earned</p>
                      <p className="font-mono tabular-nums text-sm font-semibold text-[#15803D]">
                        {formatCurrency(st.earnings, profile.currency)}
                      </p>
                    </div>
                  </div>
                </div>

                {project.targetHours > 0 && (
                  <div>
                    <div className="flex items-center justify-between text-xs text-[#6E7485] mb-1.5">
                      <span className="font-mono tabular-nums">
                        {loggedHours.toFixed(1)} / {project.targetHours}h target
                      </span>
                      <span className="font-mono tabular-nums">
                        {project.billable
                          ? `Budget ${formatCurrency(projectedTotal, profile.currency)}`
                          : `${progressPct}%`}
                      </span>
                    </div>
                    <div className="h-1.5 bg-[#F2F2F6] rounded-full overflow-hidden">
                      <div
                        className="h-full transition-all duration-300"
                        style={{ width: `${progressPct}%`, backgroundColor: project.color }}
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Billable Earnings Calculator */}
      <section className="bg-white border border-[#E6E7EE] rounded-2xl p-6 sm:p-8">
        <div className="flex items-center gap-2.5 mb-2">
          <Calculator className="w-4 h-4 text-[#5B3FF6]" />
          <h3 className="text-base font-semibold text-[#14161D]">Billable earnings calculator</h3>
        </div>
        <p className="text-xs text-[#6E7485] mb-6">
          Estimate client quotes or GST-inclusive invoice totals in {profile.currency}.
        </p>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="calc-hours" className="block text-xs font-medium text-[#525766] mb-1.5">
                Billable hours
              </label>
              <input
                id="calc-hours"
                type="number"
                min={0}
                max={10000}
                step="0.5"
                value={calcHours}
                onChange={(e) => setCalcHours(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none"
              />
            </div>

            <div>
              <label htmlFor="calc-rate" className="block text-xs font-medium text-[#525766] mb-1.5">
                Hourly rate ({profile.currency})
              </label>
              <input
                id="calc-rate"
                type="number"
                min={0}
                max={1000000}
                value={calcRate}
                onChange={(e) => setCalcRate(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none"
              />
            </div>

            <div>
              <label htmlFor="calc-tax" className="block text-xs font-medium text-[#525766] mb-1.5">
                Tax / GST (%)
              </label>
              <input
                id="calc-tax"
                type="number"
                min={0}
                max={50}
                step="0.5"
                value={calcTaxPct}
                onChange={(e) => setCalcTaxPct(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none"
              />
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-3 gap-4 pt-4 lg:pt-0 lg:pl-6 lg:border-l border-t lg:border-t-0 border-[#E6E7EE]">
            <div>
              <p className="text-[11px] text-[#6E7485] mb-1">Subtotal</p>
              <p className="font-mono tabular-nums text-sm font-medium text-[#14161D]">
                {formatCurrency(calcSubtotal, profile.currency)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#6E7485] mb-1">Tax ({calcTaxPct}%)</p>
              <p className="font-mono tabular-nums text-sm font-medium text-[#525766]">
                {formatCurrency(calcGst, profile.currency)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#6E7485] mb-1">Invoice total</p>
              <p className="font-mono tabular-nums text-base font-semibold text-[#5B3FF6]">
                {formatCurrency(calcTotal, profile.currency)}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Create / Edit Project Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-[#14161D]/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-md bg-white border border-[#E6E7EE] rounded-2xl p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#14161D]">
                {editing ? 'Edit project' : 'New project'}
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
              <label htmlFor="proj-name" className="block text-xs font-medium text-[#525766] mb-1.5">
                Project name
              </label>
              <input
                id="proj-name"
                type="text"
                required
                maxLength={80}
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Fintech Mobile Redesign"
                className="w-full px-3.5 py-2 text-sm border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none"
              />
            </div>

            <div>
              <label htmlFor="proj-client" className="block text-xs font-medium text-[#525766] mb-1.5">
                Client (optional)
              </label>
              <input
                id="proj-client"
                type="text"
                maxLength={80}
                value={form.client}
                onChange={(e) => setForm((f) => ({ ...f, client: e.target.value }))}
                placeholder="e.g. Acme Labs Bengaluru"
                className="w-full px-3.5 py-2 text-sm border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="proj-rate" className="block text-xs font-medium text-[#525766] mb-1.5">
                  Hourly rate ({profile.currency})
                </label>
                <input
                  id="proj-rate"
                  type="number"
                  min={0}
                  max={1000000}
                  step="0.01"
                  value={form.hourlyRate}
                  onChange={(e) => setForm((f) => ({ ...f, hourlyRate: Number(e.target.value) }))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none"
                />
              </div>

              <div>
                <label htmlFor="proj-target" className="block text-xs font-medium text-[#525766] mb-1.5">
                  Target hours
                </label>
                <input
                  id="proj-target"
                  type="number"
                  min={0}
                  max={10000}
                  step="0.5"
                  value={form.targetHours}
                  onChange={(e) => setForm((f) => ({ ...f, targetHours: Number(e.target.value) }))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none"
                />
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-[#525766] mb-2">Color</span>
              <div className="flex items-center gap-2">
                {PROJECT_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, color: hex }))}
                    className={`w-7 h-7 rounded-lg cursor-pointer transition-transform ${
                      form.color === hex ? 'ring-2 ring-offset-2 ring-[#14161D] scale-105' : ''
                    }`}
                    style={{ backgroundColor: hex }}
                    aria-label={`Color ${hex}`}
                  />
                ))}
              </div>
            </div>

            <label className="inline-flex items-center gap-2.5 text-sm text-[#525766] cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={form.billable}
                onChange={(e) => setForm((f) => ({ ...f, billable: e.target.checked }))}
                className="w-4 h-4 accent-[#5B3FF6] rounded cursor-pointer"
              />
              <span>Billable project</span>
            </label>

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
                {saving ? 'Saving…' : editing ? 'Save changes' : 'Create project'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirm Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-[#14161D]/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white border border-[#E6E7EE] rounded-2xl p-6 shadow-xl">
            <h3 className="text-base font-semibold text-[#14161D] mb-2">Delete {confirmDelete.name}?</h3>
            <p className="text-sm text-[#525766] leading-relaxed mb-5">
              This removes the project from your list. Existing time entries remain safely stored in history.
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
                  await onDelete(id);
                }}
                className="px-4 py-2 text-sm font-medium text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-lg transition-colors cursor-pointer"
              >
                Delete project
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
