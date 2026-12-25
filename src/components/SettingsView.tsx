import { useState, type FormEvent } from 'react';
import { format } from 'date-fns';
import { Check, Download } from 'lucide-react';
import { CURRENCIES } from '../lib/validation';
import { formatMinutes } from '../lib/format';
import type { ProfileSettingsInput } from '../contexts/AuthContext';
import type { PlanId } from '../lib/plans';
import type { CurrencyCode, Project, PublicPage, SubscriptionRecord, TimeEntry, UserProfile } from '../lib/types';

interface SettingsViewProps {
  profile: UserProfile;
  projects: Project[];
  entries: TimeEntry[];
  subscription: SubscriptionRecord | null;
  planActive: boolean;
  daysRemaining: number;
  onSaveSettings: (input: ProfileSettingsInput) => Promise<void>;
  onResetDebt: () => Promise<void>;
  onSelectPlan: (planId: PlanId, customAmountInr?: number) => void;
  onNavigatePublic: (page: PublicPage) => void;
  onSignOut: () => void;
}

export function SettingsView({
  profile,
  projects,
  entries,
  subscription,
  planActive,
  daysRemaining,
  onSaveSettings,
  onResetDebt,
  onSelectPlan,
  onNavigatePublic,
  onSignOut,
}: SettingsViewProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [currency, setCurrency] = useState<CurrencyCode>(profile.currency);
  const [dailyFocusGoalMinutes, setDailyFocusGoalMinutes] = useState(profile.dailyFocusGoalMinutes);
  const [defaultFocusMinutes, setDefaultFocusMinutes] = useState(profile.defaultFocusMinutes);
  const [defaultBreakMinutes, setDefaultBreakMinutes] = useState(profile.defaultBreakMinutes);
  const [longBreakMinutes, setLongBreakMinutes] = useState(profile.longBreakMinutes);
  const [defaultHourlyRate, setDefaultHourlyRate] = useState(profile.defaultHourlyRate);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      await onSaveSettings({
        displayName,
        currency,
        dailyFocusGoalMinutes,
        defaultFocusMinutes,
        defaultBreakMinutes,
        longBreakMinutes,
        defaultHourlyRate,
      });
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 3000);
    } finally {
      setSaving(false);
    }
  };

  const handleExportJson = () => {
    const dump = {
      exportedAt: new Date().toISOString(),
      service: 'taskora.in',
      profile: {
        displayName: profile.displayName,
        currency: profile.currency,
        dailyFocusGoalMinutes: profile.dailyFocusGoalMinutes,
        defaultHourlyRate: profile.defaultHourlyRate,
        focusDebtMinutes: profile.focusDebtMinutes,
        debtRepaidMinutes: profile.debtRepaidMinutes,
      },
      projects,
      timeEntries: entries,
    };
    const blob = new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `taskora-backup-${format(new Date(), 'yyyy-MM-dd')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-2xl space-y-6">
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#E6E7EE] rounded-2xl p-6 sm:p-8 space-y-6"
      >
        <div>
          <h2 className="text-lg font-semibold text-[#14161D]">Workspace defaults</h2>
          <p className="text-xs text-[#6E7485] mt-1">
            Default currency is INR for freelancers in India. Change it anytime for global client work.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="set-name" className="block text-xs font-medium text-[#525766] mb-1.5">
              Display name
            </label>
            <input
              id="set-name"
              type="text"
              required
              maxLength={100}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none"
            />
          </div>

          <div>
            <label htmlFor="set-currency" className="block text-xs font-medium text-[#525766] mb-1.5">
              Default currency
            </label>
            <select
              id="set-currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="w-full px-3.5 py-2 text-sm bg-white border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none cursor-pointer"
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.symbol} · {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="set-rate" className="block text-xs font-medium text-[#525766] mb-1.5">
              Default hourly rate ({currency})
            </label>
            <input
              id="set-rate"
              type="number"
              min={0}
              max={1000000}
              value={defaultHourlyRate}
              onChange={(e) => setDefaultHourlyRate(Number(e.target.value))}
              className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none"
            />
          </div>

          <div>
            <label htmlFor="set-goal" className="block text-xs font-medium text-[#525766] mb-1.5">
              Daily focus goal (minutes)
            </label>
            <input
              id="set-goal"
              type="number"
              min={15}
              max={720}
              value={dailyFocusGoalMinutes}
              onChange={(e) => setDailyFocusGoalMinutes(Number(e.target.value))}
              className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 pt-2 border-t border-[#F2F2F6]">
          <div>
            <label htmlFor="set-focus" className="block text-xs font-medium text-[#525766] mb-1.5">
              Focus (min)
            </label>
            <input
              id="set-focus"
              type="number"
              min={5}
              max={180}
              value={defaultFocusMinutes}
              onChange={(e) => setDefaultFocusMinutes(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none"
            />
          </div>
          <div>
            <label htmlFor="set-short" className="block text-xs font-medium text-[#525766] mb-1.5">
              Short break (min)
            </label>
            <input
              id="set-short"
              type="number"
              min={1}
              max={60}
              value={defaultBreakMinutes}
              onChange={(e) => setDefaultBreakMinutes(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none"
            />
          </div>
          <div>
            <label htmlFor="set-long" className="block text-xs font-medium text-[#525766] mb-1.5">
              Long break (min)
            </label>
            <input
              id="set-long"
              type="number"
              min={5}
              max={90}
              value={longBreakMinutes}
              onChange={(e) => setLongBreakMinutes(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none"
            />
          </div>
        </div>

        <div className="flex items-center justify-between pt-4 border-t border-[#E6E7EE]">
          <span className="text-xs text-[#15803D] inline-flex items-center gap-1.5">
            {savedNotice && (
              <>
                <Check className="w-4 h-4" />
                Changes saved
              </>
            )}
          </span>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 text-sm font-medium text-white bg-[#14161D] hover:bg-[#262936] rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Saving…' : 'Save settings'}
          </button>
        </div>
      </form>

      {/* Plan & Billing, Focus Debt Reset & Data Export */}
      <section className="bg-white border border-[#E6E7EE] rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E6E7EE]">
          <div>
            <h3 className="text-sm font-semibold text-[#14161D]">Plan &amp; billing</h3>
            <p className="text-xs text-[#6E7485] mt-0.5">
              {planActive && subscription
                ? `Taskora ${subscription.planId === 'pro' ? 'Pro' : 'Starter'} · ${daysRemaining} days left (until ${format(subscription.paidUntilMs, 'd MMM yyyy')}).`
                : 'Choose Starter (₹50 / 30d), Pro (₹99 / 30d), or add 15 / 30 more days anytime.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onSelectPlan('extend15')}
              className="px-3 py-2 text-xs font-medium text-[#14161D] bg-[#F2F2F6] hover:bg-[#E6E7EE] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              ₹29 · 15d
            </button>
            <button
              type="button"
              onClick={() => onSelectPlan('starter')}
              className="px-3 py-2 text-xs font-medium text-[#14161D] bg-[#F2F2F6] hover:bg-[#E6E7EE] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              ₹50 · 30d
            </button>
            <button
              type="button"
              onClick={() => onSelectPlan('tier59')}
              className="px-3 py-2 text-xs font-medium text-[#14161D] bg-[#F2F2F6] hover:bg-[#E6E7EE] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              ₹59 · 35d
            </button>
            <button
              type="button"
              onClick={() => onSelectPlan('tier69')}
              className="px-3 py-2 text-xs font-medium text-[#14161D] bg-[#F2F2F6] hover:bg-[#E6E7EE] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              ₹69 · 41d
            </button>
            <button
              type="button"
              onClick={() => onSelectPlan('pro')}
              className="px-3 py-2 text-xs font-medium text-white bg-[#5B3FF6] hover:bg-[#4A2FE0] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              Pro ₹99
            </button>
            <button
              type="button"
              onClick={() => onSelectPlan('custom', 59)}
              className="px-3 py-2 text-xs font-medium text-[#5B3FF6] bg-[#F2EFFF] hover:bg-[#E7E2FF] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              Custom
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E6E7EE]">
          <div>
            <h3 className="text-sm font-semibold text-[#14161D]">Focus Debt balance</h3>
            <p className="text-xs text-[#6E7485] mt-0.5">
              Current owed: <span className="font-mono tabular-nums">{formatMinutes(profile.focusDebtMinutes)}</span> · Clear to zero if starting a fresh sprint.
            </p>
          </div>
          <button
            type="button"
            disabled={profile.focusDebtMinutes === 0}
            onClick={() => void onResetDebt()}
            className="px-3.5 py-2 text-xs font-medium text-[#14161D] bg-[#F2F2F6] hover:bg-[#E6E7EE] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
          >
            Clear Focus Debt
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E6E7EE]">
          <div>
            <h3 className="text-sm font-semibold text-[#14161D]">Download your data</h3>
            <p className="text-xs text-[#6E7485] mt-0.5">
              Save a personal backup copy of your settings, {projects.length} projects, and {entries.length} time entries.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#14161D] bg-[#F2F2F6] hover:bg-[#E6E7EE] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download backup
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-[#6E7485]">
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={() => onNavigatePublic('terms')} className="hover:text-[#14161D] cursor-pointer">
              Terms &amp; Conditions
            </button>
            <button type="button" onClick={() => onNavigatePublic('privacy')} className="hover:text-[#14161D] cursor-pointer">
              Privacy Policy
            </button>
            <button type="button" onClick={() => onNavigatePublic('refunds')} className="hover:text-[#14161D] cursor-pointer">
              Cancellation &amp; Refund
            </button>
            <button type="button" onClick={() => onNavigatePublic('delivery')} className="hover:text-[#14161D] cursor-pointer">
              Digital Delivery
            </button>
            <button type="button" onClick={() => onNavigatePublic('contact')} className="hover:text-[#14161D] cursor-pointer">
              Contact Us
            </button>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="font-medium text-[#B91C1C] hover:underline cursor-pointer"
          >
            Sign out
          </button>
        </div>
      </section>
    </div>
  );
}
