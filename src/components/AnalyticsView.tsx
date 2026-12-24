import { useMemo, useState } from 'react';
import { format, startOfDay, subDays } from 'date-fns';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatCurrency, formatDuration } from '../lib/format';
import type { Project, TimeEntry, UserProfile } from '../lib/types';

interface AnalyticsViewProps {
  profile: UserProfile;
  projects: Project[];
  entries: TimeEntry[];
}

type RangeDays = 7 | 14 | 30 | 90;

export function AnalyticsView({ profile, projects, entries }: AnalyticsViewProps) {
  const [range, setRange] = useState<RangeDays>(14);

  const analytics = useMemo(() => {
    const startMs = startOfDay(subDays(new Date(), range - 1)).getTime();
    const scoped = entries.filter((e) => e.startedAtMs >= startMs);

    let totalFocusSeconds = 0;
    let totalBreakSeconds = 0;
    let totalEarnings = 0;
    let billableSeconds = 0;

    for (const e of scoped) {
      if (e.mode === 'break') {
        totalBreakSeconds += e.durationSeconds;
      } else {
        totalFocusSeconds += e.durationSeconds;
      }
      if (e.billable) {
        billableSeconds += e.durationSeconds;
        totalEarnings += e.earnings;
      }
    }

    const effectiveRate = billableSeconds > 0 ? totalEarnings / (billableSeconds / 3600) : 0;

    const dailySeries = Array.from({ length: range }, (_, idx) => {
      const day = startOfDay(subDays(new Date(), range - 1 - idx));
      const dayStart = day.getTime();
      const dayEnd = dayStart + 86_400_000;
      const dayEntries = scoped.filter((e) => e.startedAtMs >= dayStart && e.startedAtMs < dayEnd);
      const focusHours =
        Math.round(
          (dayEntries.filter((e) => e.mode !== 'break').reduce((s, e) => s + e.durationSeconds, 0) / 3600) * 100,
        ) / 100;
      const breakHours =
        Math.round(
          (dayEntries.filter((e) => e.mode === 'break').reduce((s, e) => s + e.durationSeconds, 0) / 3600) * 100,
        ) / 100;
      const earnings =
        Math.round(dayEntries.reduce((s, e) => s + e.earnings, 0) * 100) / 100;
      const debtAdded = dayEntries
        .filter((e) => e.debtDeltaMinutes > 0)
        .reduce((s, e) => s + e.debtDeltaMinutes, 0);
      const debtRepaid = Math.abs(
        dayEntries
          .filter((e) => e.debtDeltaMinutes < 0)
          .reduce((s, e) => s + e.debtDeltaMinutes, 0),
      );

      return {
        label: range <= 14 ? format(day, 'd MMM') : format(day, 'd/M'),
        focusHours,
        breakHours,
        earnings,
        debtAdded,
        debtRepaid,
      };
    });

    const projectColorMap = new Map(projects.map((p) => [p.id, p.color]));
    const projectMap = new Map<string, { name: string; seconds: number; earnings: number; color: string }>();
    for (const e of scoped) {
      if (e.mode === 'break') continue;
      const key = e.projectId || '__none__';
      const label = e.projectName || 'No project';
      const prev = projectMap.get(key) ?? {
        name: label,
        seconds: 0,
        earnings: 0,
        color: projectColorMap.get(key) || '#6E7485',
      };
      prev.seconds += e.durationSeconds;
      prev.earnings += e.earnings;
      projectMap.set(key, prev);
    }

    const projectBreakdown = Array.from(projectMap.values()).sort((a, b) => b.seconds - a.seconds);

    return {
      scopedCount: scoped.length,
      totalFocusSeconds,
      totalBreakSeconds,
      totalEarnings,
      effectiveRate,
      dailySeries,
      projectBreakdown,
    };
  }, [entries, projects, range]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <p className="text-sm text-[#525766]">
          Interactive breakdown of focus duration, billable revenue, and Focus Debt trends.
        </p>

        <div className="inline-flex items-center gap-1 p-1 bg-[#F2F2F6] rounded-lg self-start sm:self-auto">
          {([7, 14, 30, 90] as RangeDays[]).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setRange(d)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                range === d ? 'bg-white text-[#14161D] shadow-sm' : 'text-[#525766]'
              }`}
            >
              {d}D
            </button>
          ))}
        </div>
      </div>

      {/* KPI Row */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E6E7EE] rounded-xl p-5">
          <p className="text-xs text-[#6E7485] mb-1">Focus time ({range}D)</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#14161D]">
            {formatDuration(analytics.totalFocusSeconds)}
          </p>
        </div>

        <div className="bg-white border border-[#E6E7EE] rounded-xl p-5">
          <p className="text-xs text-[#6E7485] mb-1">Billable earnings ({range}D)</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#15803D]">
            {formatCurrency(analytics.totalEarnings, profile.currency)}
          </p>
        </div>

        <div className="bg-white border border-[#E6E7EE] rounded-xl p-5">
          <p className="text-xs text-[#6E7485] mb-1">Effective hourly rate</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#14161D]">
            {analytics.effectiveRate > 0 ? formatCurrency(analytics.effectiveRate, profile.currency) : '—'}
          </p>
        </div>

        <div className="bg-white border border-[#E6E7EE] rounded-xl p-5">
          <p className="text-xs text-[#6E7485] mb-1">Break time ({range}D)</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#14161D]">
            {formatDuration(analytics.totalBreakSeconds)}
          </p>
        </div>
      </section>

      {analytics.scopedCount === 0 ? (
        <div className="bg-white border border-[#E6E7EE] rounded-2xl p-12 text-center">
          <p className="text-base font-semibold text-[#14161D] mb-1">No data in the last {range} days</p>
          <p className="text-sm text-[#6E7485]">
            Complete focus sessions or log manual entries to see interactive charts here.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-[#E6E7EE] rounded-2xl p-6">
              <h3 className="text-base font-semibold text-[#14161D] mb-1">Focus vs. break hours</h3>
              <p className="text-xs text-[#6E7485] mb-5">Stacked daily hours across the last {range} days</p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.dailySeries} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F2F2F6" vertical={false} />
                    <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#6E7485', fontSize: 11 }} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fill: '#6E7485', fontSize: 11 }} unit="h" />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '10px',
                        border: '1px solid #E6E7EE',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="focusHours" name="Focus (h)" stackId="a" fill="#5B3FF6" radius={[0, 0, 0, 0]} />
                    <Bar dataKey="breakHours" name="Break (h)" stackId="a" fill="#0F766E" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-[#E6E7EE] rounded-2xl p-6">
              <h3 className="text-base font-semibold text-[#14161D] mb-1">Earnings trend</h3>
              <p className="text-xs text-[#6E7485] mb-5">Daily billable revenue in {profile.currency}</p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={analytics.dailySeries} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                    <defs>
                      <linearGradient id="earnGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#15803D" stopOpacity={0.22} />
                        <stop offset="95%" stopColor="#15803D" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F2F2F6" vertical={false} />
                    <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#6E7485', fontSize: 11 }} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fill: '#6E7485', fontSize: 11 }} />
                    <Tooltip
                      formatter={(value) => [formatCurrency(Number(value ?? 0), profile.currency), 'Earnings']}
                      contentStyle={{
                        borderRadius: '10px',
                        border: '1px solid #E6E7EE',
                        fontSize: '12px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="earnings"
                      stroke="#15803D"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#earnGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-[#E6E7EE] rounded-2xl p-6">
              <h3 className="text-base font-semibold text-[#14161D] mb-1">Project allocation</h3>
              <p className="text-xs text-[#6E7485] mb-5">Share of focus time and earnings by project</p>

              <div className="divide-y divide-[#E6E7EE]">
                {analytics.projectBreakdown.map((item) => {
                  const pct =
                    analytics.totalFocusSeconds > 0
                      ? Math.round((item.seconds / analytics.totalFocusSeconds) * 100)
                      : 0;
                  return (
                    <div key={item.name} className="py-3 first:pt-0 last:pb-0 space-y-2">
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-medium text-[#14161D] flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: item.color }}
                            aria-hidden="true"
                          />
                          <span className="truncate">{item.name}</span>
                        </span>
                        <span className="font-mono tabular-nums text-xs text-[#525766] shrink-0 ml-3">
                          {formatDuration(item.seconds)} · {pct}% ·{' '}
                          <span className="text-[#15803D]">{formatCurrency(item.earnings, profile.currency)}</span>
                        </span>
                      </div>
                      <div className="h-1.5 bg-[#F2F2F6] rounded-full overflow-hidden">
                        <div
                          className="h-full"
                          style={{ width: `${pct}%`, backgroundColor: item.color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-5 bg-white border border-[#E6E7EE] rounded-2xl p-6">
              <h3 className="text-base font-semibold text-[#14161D] mb-1">Focus Debt movement</h3>
              <p className="text-xs text-[#6E7485] mb-5">Minutes added vs. repaid per day</p>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.dailySeries} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F2F2F6" vertical={false} />
                    <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#6E7485', fontSize: 11 }} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fill: '#6E7485', fontSize: 11 }} unit="m" />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '10px',
                        border: '1px solid #E6E7EE',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="debtAdded" name="Added (m)" fill="#B45309" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="debtRepaid" name="Repaid (m)" fill="#5B3FF6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
