import { useState } from 'react';
import { Pause, Play, RotateCcw, Square, Volume2, VolumeX } from 'lucide-react';
import { formatClock, formatCurrency, formatMinutes } from '../lib/format';
import type { Project, TimerMode, TimerStatus, UserProfile } from '../lib/types';

interface TimerViewProps {
  profile: UserProfile;
  projects: Project[];
  timer: {
    mode: TimerMode;
    status: TimerStatus;
    durationSeconds: number;
    remainingSeconds: number;
    startedAtMs: number;
    sessionTitle: string;
    projectId: string;
    repayDebt?: boolean;
  };
  displaySeconds: number;
  elapsedSeconds: number;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onStart: (overrides?: {
    durationSeconds?: number;
    mode?: TimerMode;
    sessionTitle?: string;
    projectId?: string;
    repayDebt?: boolean;
  }) => Promise<void>;
  onPause: () => Promise<void>;
  onReset: () => Promise<void>;
  onSwitchMode: (mode: TimerMode) => Promise<void>;
  onPresetMinutes: (minutes: number) => Promise<void>;
  onUpdateMeta: (patch: { sessionTitle?: string; projectId?: string; repayDebt?: boolean }) => void;
  onStopEarly: (action: 'log' | 'debt' | 'discard') => Promise<void>;
}

const PRESETS = [15, 25, 45, 60];

export function TimerView({
  profile,
  projects,
  timer,
  displaySeconds,
  elapsedSeconds,
  soundEnabled,
  onToggleSound,
  onStart,
  onPause,
  onReset,
  onSwitchMode,
  onPresetMinutes,
  onUpdateMeta,
  onStopEarly,
}: TimerViewProps) {
  const [showEndModal, setShowEndModal] = useState(false);
  const [busy, setBusy] = useState(false);

  const activeProjects = projects.filter((p) => !p.archived);
  const selectedProject = activeProjects.find((p) => p.id === timer.projectId);
  const rate = selectedProject ? selectedProject.hourlyRate : profile.defaultHourlyRate;
  const billable = selectedProject ? selectedProject.billable : true;

  const progress =
    timer.durationSeconds > 0
      ? Math.min(1, Math.max(0, 1 - displaySeconds / timer.durationSeconds))
      : 0;
  const radius = 128;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  const projectedEarning =
    timer.mode === 'focus' && billable ? (timer.durationSeconds / 3600) * rate : 0;

  const remainingDebtMinutes = Math.max(1, Math.ceil(displaySeconds / 60));

  const handleAction = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const ringColor =
    timer.mode === 'focus' ? '#5B3FF6' : timer.mode === 'shortBreak' ? '#0F766E' : '#14161D';

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="bg-white border border-[#E6E7EE] rounded-2xl p-6 sm:p-10">
        {/* Mode Switcher & Sound toggle */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-10">
          <div className="inline-flex items-center gap-1 p-1 bg-[#F2F2F6] rounded-lg">
            {(
              [
                { id: 'focus', label: 'Focus' },
                { id: 'shortBreak', label: 'Short Break' },
                { id: 'longBreak', label: 'Long Break' },
              ] as { id: TimerMode; label: string }[]
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                disabled={busy}
                onClick={() => void handleAction(() => onSwitchMode(m.id))}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  timer.mode === m.id
                    ? 'bg-white text-[#14161D] shadow-sm'
                    : 'text-[#525766] hover:text-[#14161D]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleSound}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#525766] hover:text-[#14161D] bg-[#F2F2F6] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            {soundEnabled ? 'Chime on' : 'Muted'}
          </button>
        </div>

        {/* Circular SVG Ring + Monospace Clock */}
        <div className="flex flex-col items-center justify-center mb-10">
          <div className="relative w-[290px] h-[290px] flex items-center justify-center">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 290 290" aria-hidden="true">
              <circle
                cx="145"
                cy="145"
                r={radius}
                fill="none"
                stroke="#F2F2F6"
                strokeWidth="8"
              />
              <circle
                cx="145"
                cy="145"
                r={radius}
                fill="none"
                stroke={ringColor}
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-[stroke-dashoffset] duration-300 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
              <span className="text-xs font-medium text-[#6E7485] mb-2">
                {timer.status === 'running'
                  ? 'Running · saved by timestamp'
                  : timer.status === 'paused'
                    ? 'Paused'
                    : timer.mode === 'focus'
                      ? 'Ready to focus'
                      : 'Ready for a break'}
              </span>
              <span className="font-mono tabular-nums text-[54px] leading-none font-semibold tracking-tight text-[#14161D]">
                {formatClock(displaySeconds)}
              </span>
              {timer.mode === 'focus' && projectedEarning > 0 && (
                <span className="font-mono tabular-nums text-xs text-[#15803D] mt-3">
                  Est. {formatCurrency(projectedEarning, profile.currency)} on completion
                </span>
              )}
            </div>
          </div>

          {/* Presets */}
          {timer.status === 'idle' && timer.mode === 'focus' && (
            <div className="flex items-center gap-2 mt-6">
              {PRESETS.map((min) => {
                const active = Math.round(timer.durationSeconds / 60) === min;
                return (
                  <button
                    key={min}
                    type="button"
                    disabled={busy}
                    onClick={() => void handleAction(() => onPresetMinutes(min))}
                    className={`px-3 py-1.5 text-xs font-mono tabular-nums font-medium rounded-md transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#14161D] text-white'
                        : 'bg-[#F2F2F6] text-[#525766] hover:text-[#14161D]'
                    }`}
                  >
                    {min}m
                  </button>
                );
              })}
            </div>
          )}

          {/* Primary Controls */}
          <div className="flex items-center gap-3 mt-7">
            {timer.status !== 'running' ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleAction(() => onStart())}
                className="inline-flex items-center gap-2 px-7 py-3 text-sm font-medium text-white bg-[#5B3FF6] hover:bg-[#4A2FE0] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <Play className="w-4 h-4" />
                {timer.status === 'paused' ? 'Resume' : 'Start timer'}
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleAction(onPause)}
                className="inline-flex items-center gap-2 px-7 py-3 text-sm font-medium text-white bg-[#14161D] hover:bg-[#262936] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <Pause className="w-4 h-4" />
                Pause
              </button>
            )}

            {(timer.status === 'running' || timer.status === 'paused') && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setShowEndModal(true)}
                className="inline-flex items-center gap-2 px-4 py-3 text-sm font-medium text-[#14161D] bg-[#F2F2F6] hover:bg-[#E6E7EE] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" />
                Finish early
              </button>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleAction(onReset)}
              className="p-3 text-[#525766] hover:text-[#14161D] bg-[#F2F2F6] hover:bg-[#E6E7EE] rounded-lg transition-colors cursor-pointer"
              aria-label="Reset timer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Session Details */}
        <div className="pt-6 border-t border-[#E6E7EE] grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="session-title" className="block text-xs font-medium text-[#525766] mb-1.5">
              What are you working on?
            </label>
            <input
              id="session-title"
              type="text"
              maxLength={140}
              value={timer.sessionTitle}
              onChange={(e) => onUpdateMeta({ sessionTitle: e.target.value })}
              placeholder="e.g. Checkout UI wireframes"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none"
            />
          </div>

          <div>
            <label htmlFor="session-project" className="block text-xs font-medium text-[#525766] mb-1.5">
              Project
            </label>
            <select
              id="session-project"
              value={timer.projectId}
              onChange={(e) => onUpdateMeta({ projectId: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none cursor-pointer"
            >
              <option value="">No project ({formatCurrency(profile.defaultHourlyRate, profile.currency)}/hr default)</option>
              {activeProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.billable ? `${formatCurrency(p.hourlyRate, profile.currency)}/hr` : 'Non-billable'})
                </option>
              ))}
            </select>
          </div>
        </div>

        {timer.mode === 'focus' && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#F2F2F6]">
            <label className="inline-flex items-center gap-2.5 text-sm text-[#525766] cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(timer.repayDebt)}
                onChange={(e) => onUpdateMeta({ repayDebt: e.target.checked })}
                className="w-4 h-4 accent-[#5B3FF6] rounded cursor-pointer"
              />
              <span>Apply completed minutes toward Focus Debt repayment</span>
            </label>
            <span className="text-xs font-mono tabular-nums text-[#6E7485]">
              Current debt: {formatMinutes(profile.focusDebtMinutes)}
            </span>
          </div>
        )}
      </div>

      {/* End Early Honest Accountability Modal */}
      {showEndModal && (
        <div className="fixed inset-0 z-50 bg-[#14161D]/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-[#E6E7EE] rounded-2xl p-6 shadow-xl">
            <h3 className="text-lg font-semibold text-[#14161D] mb-2">Finish this block early?</h3>
            <p className="text-sm text-[#525766] leading-relaxed mb-5">
              You have completed <strong className="font-mono">{formatClock(elapsedSeconds)}</strong> with{' '}
              <strong className="font-mono">{formatClock(displaySeconds)}</strong> remaining. Choose how Taskora
              should record this session:
            </p>

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setShowEndModal(false);
                  void handleAction(() => onStopEarly('log'));
                }}
                className="w-full text-left px-4 py-3 border border-[#E6E7EE] hover:border-[#14161D] rounded-xl transition-colors cursor-pointer"
              >
                <p className="text-sm font-medium text-[#14161D]">Log elapsed time only</p>
                <p className="text-xs text-[#6E7485]">Save completed minutes to history without adding Focus Debt.</p>
              </button>

              {timer.mode === 'focus' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setShowEndModal(false);
                    void handleAction(() => onStopEarly('debt'));
                  }}
                  className="w-full text-left px-4 py-3 border border-[#E6E7EE] hover:border-[#B45309] rounded-xl transition-colors cursor-pointer"
                >
                  <p className="text-sm font-medium text-[#B45309]">
                    Log elapsed &amp; add {remainingDebtMinutes}m to Focus Debt
                  </p>
                  <p className="text-xs text-[#6E7485]">
                    Keep yourself accountable by carrying the unfinished minutes forward.
                  </p>
                </button>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setShowEndModal(false);
                  void handleAction(() => onStopEarly('discard'));
                }}
                className="w-full text-left px-4 py-3 border border-[#E6E7EE] hover:border-[#B91C1C] rounded-xl transition-colors cursor-pointer"
              >
                <p className="text-sm font-medium text-[#B91C1C]">Discard without saving</p>
                <p className="text-xs text-[#6E7485]">Reset the clock cleanly without creating an entry.</p>
              </button>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowEndModal(false)}
                className="px-4 py-2 text-sm font-medium text-[#525766] hover:text-[#14161D] cursor-pointer"
              >
                Keep going
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
