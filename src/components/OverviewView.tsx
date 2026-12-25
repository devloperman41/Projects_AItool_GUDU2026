import { useMemo, useState } from 'react';
import { format, startOfDay, subDays } from 'date-fns';
import { ArrowRight, Minus, Play, Plus } from 'lucide-react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatCurrency, formatDuration, formatMinutes } from '../lib/format';
import type { PlanId } from '../lib/plans';
import type { AppView, Project, SubscriptionRecord, TimeEntry, UserProfile } from '../lib/types';

interface OverviewViewProps {
  profile: UserProfile;
  projects: Project[];
  entries: TimeEntry[];
  subscription: SubscriptionRecord | null;
  planActive: boolean;
  daysRemaining: number;
  loading: boolean;
  onSelectView: (view: AppView) => void;
  onSelectPlan: (planId: PlanId, customAmountInr?: number) => void;
  onStartDebtRepay: (minutes: number) => Promise<void>;
  onAdjustDebt: (deltaMinutes: number, countAsRepaid?: boolean) => Promise<void>;
}

export function OverviewView({
  profile,
  projects,
  entries,
  subscription,
  planActive,
  daysRemaining,
  loading,
  onSelectView,
  onSelectPlan,
  onStartDebtRepay,
  onAdjustDebt,
}: OverviewViewProps) {
  const [busyDebt, setBusyDebt] = useState(false);

  const metrics = useMemo(() => {
    const todayStart = startOfDay(new Date()).getTime();
    const weekStart = startOfDay(subDays(new Date(), 6)).getTime();

    let todayFocusSeconds = 0;
    let todayEarnings = 0;
    let weekFocusSeconds = 0;
    let weekEarnings = 0;

    for (const entry of entries) {
      if (entry.startedAtMs >= todayStart) {
        if (entry.mode !== 'break') todayFocusSeconds += entry.durationSeconds;
        todayEarnings += entry.earnings;
      }
      if (entry.startedAtMs >= weekStart) {
        if (entry.mode !== 'break') weekFocusSeconds += entry.durationSeconds;
        weekEarnings += entry.earnings;
      }
    }

    const dailyBuckets = Array.from({ length: 7 }, (_, i) => {
      const day = startOfDay(subDays(new Date(), 6 - i));
      const next = day.getTime() + 86_400_000;
      const focusMinutes = Math.round(
        entries
          .filter((e) => e.mode !== 'break' && e.startedAtMs >= day.getTime() && e.startedAtMs < next)
          .reduce((acc, e) => acc + e.durationSeconds, 0) / 60,
      );
      return {
        label: format(day, 'EEE'),
        minutes: focusMinutes,
      };
    });

    return {
      todayFocusSeconds,
      todayEarnings,
      weekFocusSeconds,
      weekEarnings,
      dailyBuckets,
    };
  }, [entries]);

  const goalMinutes = Math.max(15, profile.dailyFocusGoalMinutes || 240);
  const todayFocusMinutes = Math.round(metrics.todayFocusSeconds / 60);
  const goalPct = Math.min(100, Math.round((todayFocusMinutes / goalMinutes) * 100));
  const activeProjectsCount = projects.filter((p) => !p.archived).length;
  const totalDebtPool = Math.max(1, profile.focusDebtMinutes + profile.debtRepaidMinutes);
  const repaidPct =
    profile.focusDebtMinutes === 0
      ? 100
      : Math.round((profile.debtRepaidMinutes / totalDebtPool) * 100);

  const handleDebtAdjust = async (delta: number, repaid = false) => {
    setBusyDebt(true);
    try {
      await onAdjustDebt(delta, repaid);
    } finally {
      setBusyDebt(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-44 bg-white border border-[#E6E7EE] rounded-2xl" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 bg-white border border-[#E6E7EE] rounded-xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 h-72 bg-white border border-[#E6E7EE] rounded-2xl" />
          <div className="lg:col-span-5 h-72 bg-white border border-[#E6E7EE] rounded-2xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Greeting */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#6E7485] mb-1">
            {format(new Date(), 'EEEE, d MMMM yyyy')}
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-[#14161D]">
            Welcome back, {profile.displayName.split(' ')[0]}
          </h2>
        </div>
        <button
          type="button"
          onClick={() => onSelectView('timer')}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#5B3FF6] hover:bg-[#4A2FE0] rounded-lg transition-colors self-start sm:self-auto whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Play className="w-4 h-4" />
          Start focus session
        </button>
      </div>

      {/* Membership & Quick Payment / Add Days Strip */}
      <section className="bg-white border border-[#E6E7EE] rounded-2xl px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="min-w-0">
          {planActive && subscription ? (
            <p className="text-sm text-[#14161D]">
              <strong>Taskora {subscription.planId === 'pro' ? 'Pro' : 'Starter'}</strong>{' '}
              <span className="text-[#15803D] font-medium">· {daysRemaining} {daysRemaining === 1 ? 'day' : 'days'} left</span>{' '}
              <span className="text-[#6E7485]">
                (valid until {format(subscription.paidUntilMs, 'd MMM yyyy')})
              </span>
            </p>
          ) : (
            <p className="text-sm text-[#14161D]">
              <strong>Activate your Taskora plan</strong>{' '}
              <span className="text-[#6E7485]">
                · Pay via UPI, cards, or netbanking on Razorpay
              </span>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {planActive ? (
            <>
              <button
                type="button"
                onClick={() => onSelectPlan('extend15')}
                className="px-3 py-1.5 text-xs font-medium text-[#14161D] bg-[#F2F2F6] hover:bg-[#E6E7EE] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                ₹29 · +15d
              </button>
              <button
                type="button"
                onClick={() => onSelectPlan('tier59')}
                className="px-3 py-1.5 text-xs font-medium text-[#14161D] bg-[#F2F2F6] hover:bg-[#E6E7EE] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                ₹59 · +35d
              </button>
              <button
                type="button"
                onClick={() => onSelectPlan('tier69')}
                className="px-3 py-1.5 text-xs font-medium text-white bg-[#5B3FF6] hover:bg-[#4A2FE0] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                ₹69 · +41d
              </button>
              <button
                type="button"
                onClick={() => onSelectView('billing')}
                className="px-2.5 py-1.5 text-xs font-medium text-[#525766] hover:text-[#14161D] transition-colors whitespace-nowrap cursor-pointer"
              >
                Custom
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onSelectPlan('starter')}
                className="px-3 py-1.5 text-xs font-medium text-[#14161D] bg-[#F2F2F6] hover:bg-[#E6E7EE] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                ₹50 · 30d
              </button>
              <button
                type="button"
                onClick={() => onSelectPlan('tier59')}
                className="px-3 py-1.5 text-xs font-medium text-[#14161D] bg-[#F2F2F6] hover:bg-[#E6E7EE] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                ₹59 · 35d
              </button>
              <button
                type="button"
                onClick={() => onSelectPlan('tier69')}
                className="px-3 py-1.5 text-xs font-medium text-[#14161D] bg-[#F2F2F6] hover:bg-[#E6E7EE] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                ₹69 · 41d
              </button>
              <button
                type="button"
                onClick={() => onSelectPlan('pro')}
                className="px-3 py-1.5 text-xs font-medium text-white bg-[#5B3FF6] hover:bg-[#4A2FE0] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                Pro · ₹99
              </button>
              <button
                type="button"
                onClick={() => onSelectView('billing')}
                className="px-2.5 py-1.5 text-xs font-medium text-[#525766] hover:text-[#14161D] transition-colors whitespace-nowrap cursor-pointer"
              >
                Custom
              </button>
            </>
          )}
        </div>
      </section>

      {/* Focus Debt Hero Card */}
      <section className="bg-white border border-[#E6E7EE] rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-xl">
            <p className="text-xs font-medium text-[#6E7485] mb-2">
              Focus Debt ledger · {profile.focusDebtMinutes === 0 ? 'Clear' : 'Repayment recommended'}
            </p>
            <div className="flex items-baseline gap-3 mb-2">
              <span
                className={`font-mono tabular-nums text-4xl sm:text-5xl font-semibold tracking-tight ${
                  profile.focusDebtMinutes > 0 ? 'text-[#B45309]' : 'text-[#15803D]'
                }`}
              >
                {formatMinutes(profile.focusDebtMinutes)}
              </span>
              <span className="text-sm text-[#525766]">
                {profile.focusDebtMinutes === 0 ? 'owed · all caught up' : 'owed from unfinished blocks'}
              </span>
            </div>
            <p className="text-sm text-[#525766] leading-relaxed">
              Cumulative repaid: <span className="font-mono tabular-nums font-medium text-[#14161D]">{formatMinutes(profile.debtRepaidMinutes)}</span>.
              When you exit a focus session early, remaining minutes can be added here so your weekly plan stays honest.
            </p>
          </div>

          <div className="flex flex-col gap-3 lg:items-end shrink-0">
            <button
              type="button"
              disabled={busyDebt}
              onClick={() => void onStartDebtRepay(Math.min(45, Math.max(15, profile.focusDebtMinutes || 25)))}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#14161D] hover:bg-[#262936] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <Play className="w-4 h-4" />
              {profile.focusDebtMinutes > 0
                ? `Repay ${Math.min(45, Math.max(15, profile.focusDebtMinutes))}m now`
                : 'Start 25m focus block'}
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busyDebt}
                onClick={() => void handleDebtAdjust(15, false)}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#525766] bg-[#F2F2F6] hover:bg-[#E6E7EE] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                Add 15m
              </button>
              <button
                type="button"
                disabled={busyDebt || profile.focusDebtMinutes === 0}
                onClick={() => void handleDebtAdjust(-15, true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#525766] bg-[#F2F2F6] hover:bg-[#E6E7EE] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
              >
                <Minus className="w-3.5 h-3.5" />
                Repay 15m
              </button>
            </div>
          </div>
        </div>

        <div className="mt-6 pt-5 border-t border-[#E6E7EE]">
          <div className="flex items-center justify-between text-xs text-[#6E7485] mb-2">
            <span>Lifetime repayment ratio</span>
            <span className="font-mono tabular-nums text-[#14161D]">{repaidPct}%</span>
          </div>
          <div className="h-2 w-full bg-[#F2F2F6] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#5B3FF6] transition-all duration-300"
              style={{ width: `${repaidPct}%` }}
            />
          </div>
        </div>
      </section>

      {/* Clean 4-column KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E6E7EE] rounded-xl p-5">
          <p className="text-xs text-[#6E7485] mb-1.5">Today&apos;s focus</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#14161D]">
            {formatMinutes(todayFocusMinutes)}
          </p>
          <p className="text-xs text-[#6E7485] mt-1 font-mono tabular-nums">
            {goalPct}% of {formatMinutes(goalMinutes)} goal
          </p>
        </div>

        <div className="bg-white border border-[#E6E7EE] rounded-xl p-5">
          <p className="text-xs text-[#6E7485] mb-1.5">Today&apos;s earnings</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#14161D]">
            {formatCurrency(metrics.todayEarnings, profile.currency)}
          </p>
          <p className="text-xs text-[#6E7485] mt-1">Default rate {formatCurrency(profile.defaultHourlyRate, profile.currency)}/hr</p>
        </div>

        <div className="bg-white border border-[#E6E7EE] rounded-xl p-5">
          <p className="text-xs text-[#6E7485] mb-1.5">Last 7 days</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#14161D]">
            {formatCurrency(metrics.weekEarnings, profile.currency)}
          </p>
          <p className="text-xs text-[#6E7485] mt-1 font-mono tabular-nums">
            {formatDuration(metrics.weekFocusSeconds)} deep work
          </p>
        </div>

        <div className="bg-white border border-[#E6E7EE] rounded-xl p-5">
          <p className="text-xs text-[#6E7485] mb-1.5">Active projects</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#14161D]">
            {activeProjectsCount}
          </p>
          <p className="text-xs text-[#6E7485] mt-1 font-mono tabular-nums">
            {entries.length} logged sessions
          </p>
        </div>
      </section>

      {/* 7-day focus chart + Recent Sessions */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white border border-[#E6E7EE] rounded-2xl p-6 flex flex-col">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-base font-semibold text-[#14161D]">Focus minutes (7 days)</h3>
              <p className="text-xs text-[#6E7485]">Daily deep work vs your {formatMinutes(goalMinutes)} target</p>
            </div>
            <button
              type="button"
              onClick={() => onSelectView('analytics')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#5B3FF6] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Full analytics
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-60 w-full mt-auto">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.dailyBuckets} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#6E7485', fontSize: 12 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#6E7485', fontSize: 11 }}
                  unit="m"
                />
                <Tooltip
                  cursor={{ fill: '#F2F2F6' }}
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #E6E7EE',
                    boxShadow: '0 4px 12px rgba(20,22,29,0.06)',
                    fontSize: '12px',
                  }}
                  formatter={(value) => [`${Number(value ?? 0)} min`, 'Focus']}
                />
                <Bar dataKey="minutes" fill="#5B3FF6" radius={[6, 6, 0, 0]} maxBarSize={40} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E6E7EE] rounded-2xl p-6 flex flex-col">
          <div className="flex items-center justify-between mb-5">
            <h3 className="text-base font-semibold text-[#14161D]">Recent sessions</h3>
            <button
              type="button"
              onClick={() => onSelectView('history')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#5B3FF6] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              View all
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {entries.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
              <p className="text-sm font-medium text-[#14161D] mb-1">No sessions logged yet</p>
              <p className="text-xs text-[#6E7485] mb-4 max-w-[240px]">
                Complete a focus timer block or log manual hours to populate your dashboard.
              </p>
              <button
                type="button"
                onClick={() => onSelectView('timer')}
                className="px-3.5 py-2 text-xs font-medium text-white bg-[#14161D] hover:bg-[#262936] rounded-lg transition-colors cursor-pointer"
              >
                Log first session
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#E6E7EE] flex-1">
              {entries.slice(0, 5).map((entry) => (
                <div key={entry.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#14161D] truncate">{entry.title}</p>
                    <p className="text-xs text-[#6E7485] truncate">
                      {entry.projectName || 'No project'} · {entry.mode} · {format(entry.startedAtMs, 'd MMM')}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono tabular-nums text-xs font-medium text-[#14161D]">
                      {formatDuration(entry.durationSeconds)}
                    </p>
                    {entry.billable && entry.earnings > 0 && (
                      <p className="font-mono tabular-nums text-[11px] text-[#15803D]">
                        {formatCurrency(entry.earnings, entry.currency)}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
