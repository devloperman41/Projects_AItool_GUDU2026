import { useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { Logo } from './Logo';
import { formatCurrency } from '../lib/format';
import {
  BILLING_PLANS,
  CUSTOM_AMOUNT_MAX,
  CUSTOM_AMOUNT_MIN,
  DEFOCUS_MAX_HOURS,
  DEFOCUS_MIN_HOURS,
  DEFOCUS_RATE_PER_HOUR_INR,
  EXTENSION_PLANS,
  calculateDaysForCustomAmount,
  calculateDefocusPriceInr,
  clampCustomAmount,
  clampDefocusHours,
  type PlanId,
} from '../lib/plans';
import type { PublicPage } from '../lib/types';

interface LandingPageProps {
  onOpenAuth: (mode?: 'signin' | 'signup') => void;
  onNavigate: (page: PublicPage) => void;
  onSelectPlan: (planId: PlanId, customAmountInr?: number, defocusHours?: number) => void;
  isAuthenticated: boolean;
}

export function LandingPage({
  onOpenAuth,
  onNavigate,
  onSelectPlan,
  isAuthenticated,
}: LandingPageProps) {
  // Interactive day model so visitors immediately understand Focus Debt and INR earnings
  const [previewRate, setPreviewRate] = useState(1800);
  const [plannedBlocks, setPlannedBlocks] = useState(6);
  const [completedBlocks, setCompletedBlocks] = useState(5);
  const [customAmt, setCustomAmt] = useState('59');
  const parsedCustom = Number(customAmt);
  const customValid =
    Number.isFinite(parsedCustom) &&
    Number.isInteger(parsedCustom) &&
    parsedCustom >= CUSTOM_AMOUNT_MIN &&
    parsedCustom <= CUSTOM_AMOUNT_MAX;
  const safeCustom = clampCustomAmount(parsedCustom);
  const customDays = calculateDaysForCustomAmount(safeCustom);

  const [defocusHoursInput, setDefocusHoursInput] = useState('1');
  const parsedDefocusHours = Number(defocusHoursInput);
  const defocusValid =
    Number.isFinite(parsedDefocusHours) &&
    Number.isInteger(parsedDefocusHours) &&
    parsedDefocusHours >= DEFOCUS_MIN_HOURS &&
    parsedDefocusHours <= DEFOCUS_MAX_HOURS;
  const safeDefocusHours = clampDefocusHours(parsedDefocusHours);
  const defocusPrice = calculateDefocusPriceInr(safeDefocusHours);

  const focusMinutesDone = completedBlocks * 45;
  const focusMinutesMissed = Math.max(0, plannedBlocks - completedBlocks) * 45;
  const previewEarnings = (focusMinutesDone / 60) * previewRate;
  const monthlyProjected = previewEarnings * 22;

  return (
    <div className="min-h-screen bg-white text-[#14161D] flex flex-col">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#E6E7EE]">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="whitespace-nowrap shrink-0 flex items-center"
            aria-label="Taskora"
          >
            <Logo size="md" />
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#525766]">
            <a href="#how-it-works" className="hover:text-[#14161D] transition-colors whitespace-nowrap shrink-0">
              How it works
            </a>
            <a href="#focus-debt" className="hover:text-[#14161D] transition-colors whitespace-nowrap shrink-0">
              Focus Debt
            </a>
            <a href="#pricing" className="hover:text-[#14161D] transition-colors whitespace-nowrap shrink-0">
              Pricing
            </a>
            <button
              type="button"
              onClick={() => onNavigate('contact')}
              className="hover:text-[#14161D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Contact
            </button>
          </nav>

          {isAuthenticated ? (
            <button
              type="button"
              onClick={() => onOpenAuth('signin')}
              className="px-4 py-2 text-sm font-medium text-white bg-[#14161D] rounded-lg hover:bg-[#262936] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open workspace
            </button>
          ) : (
            <div className="flex items-center gap-4 shrink-0">
              <button
                type="button"
                onClick={() => onOpenAuth('signin')}
                className="text-sm font-medium text-[#525766] hover:text-[#14161D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className="px-4 py-2 text-sm font-medium text-white bg-[#14161D] rounded-lg hover:bg-[#262936] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign up
              </button>
            </div>
          )}
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero */}
        <section className="max-w-6xl mx-auto px-6 pt-16 pb-20 md:pt-24 md:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-center">
              <p className="text-xs font-medium text-[#6E7485] mb-5">
                taskora.in · Built for independent builders &amp; freelancers
              </p>
              <h1 className="text-[clamp(2.4rem,4.4vw,3.9rem)] font-bold leading-[1.06] tracking-[-0.03em] text-[#14161D] max-w-xl mb-6">
                Quiet focus. Honest time. Paid in full.
              </h1>
              <p className="text-base md:text-lg text-[#525766] leading-relaxed max-w-lg mb-9">
                A calm workspace that keeps your timer accurate even if you refresh, tracks unfinished focus as
                measurable Focus Debt, and converts every deep-work minute into INR or global client earnings.
              </p>
              <div className="flex flex-wrap items-center gap-5">
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-white bg-[#5B3FF6] rounded-lg hover:bg-[#4A2FE0] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Create your account
                  <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href="#pricing"
                  className="text-sm font-medium text-[#14161D] underline underline-offset-4 decoration-[#D4D6E0] hover:decoration-[#5B3FF6] transition-colors whitespace-nowrap shrink-0"
                >
                  View plans (₹50 / ₹99)
                </a>
              </div>
              <p className="text-xs text-[#6E7485] mt-6">
                Plans from ₹50/month · INR default · Cancel anytime
              </p>
            </div>

            {/* Interactive Day Model */}
            <div className="lg:col-span-5 flex flex-col justify-between bg-[#F8F8FA] border border-[#E6E7EE] rounded-2xl p-7">
              <div>
                <div className="flex items-center justify-between text-xs text-[#6E7485] pb-5 border-b border-[#E6E7EE]">
                  <span className="font-medium text-[#14161D]">Interactive day model</span>
                  <span>45 min focus blocks</span>
                </div>

                <div className="pt-6 space-y-5">
                  <div>
                    <div className="flex items-center justify-between text-sm mb-2">
                      <label htmlFor="preview-rate" className="text-[#525766]">
                        Hourly rate (INR)
                      </label>
                      <span className="font-mono tabular-nums font-medium text-[#14161D]">
                        {formatCurrency(previewRate, 'INR')}/hr
                      </span>
                    </div>
                    <input
                      id="preview-rate"
                      type="range"
                      min={500}
                      max={6000}
                      step={100}
                      value={previewRate}
                      onChange={(e) => setPreviewRate(Number(e.target.value))}
                      className="w-full accent-[#5B3FF6] cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-sm mb-2">
                      <label htmlFor="preview-planned" className="text-[#525766]">
                        Planned blocks today
                      </label>
                      <span className="font-mono tabular-nums font-medium text-[#14161D]">
                        {plannedBlocks} blocks ({(plannedBlocks * 45) / 60}h)
                      </span>
                    </div>
                    <input
                      id="preview-planned"
                      type="range"
                      min={2}
                      max={10}
                      value={plannedBlocks}
                      onChange={(e) => {
                        const next = Number(e.target.value);
                        setPlannedBlocks(next);
                        if (completedBlocks > next) setCompletedBlocks(next);
                      }}
                      className="w-full accent-[#14161D] cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-sm mb-2">
                      <label htmlFor="preview-done" className="text-[#525766]">
                        Completed blocks
                      </label>
                      <span className="font-mono tabular-nums font-medium text-[#14161D]">
                        {completedBlocks} of {plannedBlocks}
                      </span>
                    </div>
                    <input
                      id="preview-done"
                      type="range"
                      min={0}
                      max={plannedBlocks}
                      value={completedBlocks}
                      onChange={(e) => setCompletedBlocks(Number(e.target.value))}
                      className="w-full accent-[#5B3FF6] cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              <div className="mt-8 pt-6 border-t border-[#E6E7EE] grid grid-cols-2 gap-6">
                <div>
                  <p className="text-xs text-[#6E7485] mb-1">Billable today</p>
                  <p className="font-mono tabular-nums text-2xl font-semibold text-[#14161D]">
                    {formatCurrency(previewEarnings, 'INR')}
                  </p>
                  <p className="text-xs text-[#6E7485] mt-1 font-mono tabular-nums">
                    ~{formatCurrency(monthlyProjected, 'INR', true)} / 22d
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#6E7485] mb-1">Focus Debt owed</p>
                  <p
                    className={`font-mono tabular-nums text-2xl font-semibold ${
                      focusMinutesMissed > 0 ? 'text-[#B45309]' : 'text-[#15803D]'
                    }`}
                  >
                    {focusMinutesMissed === 0 ? '0m' : `${focusMinutesMissed}m`}
                  </p>
                  <p className="text-xs text-[#6E7485] mt-1">
                    {focusMinutesMissed === 0 ? 'Fully settled' : 'Carry to tomorrow'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Capabilities */}
        <section id="how-it-works" className="border-t border-[#E6E7EE] bg-[#F8F8FA]">
          <div className="max-w-6xl mx-auto px-6 py-20 md:py-24">
            <div className="max-w-xl mb-14">
              <p className="text-xs font-medium text-[#6E7485] mb-3">Workflow</p>
              <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14161D]">
                Four simple tools that replace scattered spreadsheets and timers
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-px bg-[#E6E7EE] border border-[#E6E7EE] rounded-2xl overflow-hidden">
              <article className="md:col-span-7 bg-white p-8 md:p-10">
                <p className="font-mono text-xs text-[#5B3FF6] mb-3">01. Focus Timer</p>
                <h3 className="text-xl font-semibold text-[#14161D] mb-3">
                  Sessions that stay accurate even after refreshes
                </h3>
                <p className="text-[15px] text-[#525766] leading-relaxed max-w-lg">
                  Every focus and break session remembers exactly when it ends and saves privately to your account.
                  Close the tab, switch devices, or restart—your remaining time stays completely accurate.
                </p>
              </article>

              <article id="focus-debt" className="md:col-span-5 bg-white p-8 md:p-10">
                <p className="font-mono text-xs text-[#B45309] mb-3">02. Focus Debt</p>
                <h3 className="text-xl font-semibold text-[#14161D] mb-3">
                  Honest accounting for unfinished blocks
                </h3>
                <p className="text-[15px] text-[#525766] leading-relaxed">
                  Leave a 45-minute session at minute 20? You decide: log what you finished, or move the remaining 25
                  minutes into Focus Debt and pay it back during your next deep-work sprint.
                </p>
              </article>

              <article className="md:col-span-5 bg-white p-8 md:p-10">
                <p className="font-mono text-xs text-[#14161D] mb-3">03. Projects &amp; Earnings</p>
                <h3 className="text-xl font-semibold text-[#14161D] mb-3">
                  Rate cards built around INR &amp; global clients
                </h3>
                <p className="text-[15px] text-[#525766] leading-relaxed">
                  Set hourly rates, target hours, and billable settings per client. Switch default currency between
                  INR, USD, EUR, GBP, SGD, AED, CAD, or AUD anytime.
                </p>
              </article>

              <article className="md:col-span-7 bg-white p-8 md:p-10">
                <p className="font-mono text-xs text-[#15803D] mb-3">04. History &amp; Reports</p>
                <h3 className="text-xl font-semibold text-[#14161D] mb-3">
                  Editable ledger with filters, charts, and downloads
                </h3>
                <p className="text-[15px] text-[#525766] leading-relaxed max-w-lg">
                  Fix a mislabeled task, adjust duration or hourly rate with instant earnings updates, inspect daily
                  focus versus break balance across 7 to 90 days, and download clean spreadsheet reports for invoicing.
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="border-t border-[#E6E7EE] bg-white">
          <div className="max-w-6xl mx-auto px-6 py-20 md:py-24">
            <div className="max-w-xl mb-14">
              <p className="text-xs font-medium text-[#6E7485] mb-3">Pricing</p>
              <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14161D] mb-3">
                Simple pricing in Indian Rupees
              </h2>
              <p className="text-[15px] text-[#525766]">
                Monthly digital subscriptions on taskora.in with instant online access. Payments are processed
                securely through Razorpay via UPI, cards, netbanking, or wallets.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl">
              {BILLING_PLANS.map((plan) => (
                <div
                  key={plan.id}
                  className={`rounded-2xl p-8 flex flex-col justify-between border ${
                    plan.highlighted
                      ? 'border-[#5B3FF6] bg-[#F8F8FA]'
                      : 'border-[#E6E7EE] bg-white'
                  }`}
                >
                  <div>
                    <p
                      className={`text-sm font-medium mb-2 ${
                        plan.highlighted ? 'text-[#5B3FF6]' : 'text-[#525766]'
                      }`}
                    >
                      {plan.tagline}
                    </p>
                    <h3 className="text-2xl font-bold text-[#14161D] mb-1">{plan.name}</h3>
                    <p className="font-mono tabular-nums text-3xl font-semibold text-[#14161D] mt-4 mb-6">
                      ₹{plan.priceInr}{' '}
                      <span className="font-sans text-sm font-normal text-[#6E7485]">
                        / month via Razorpay
                      </span>
                    </p>
                    <ul className="space-y-3 text-sm text-[#525766]">
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2.5">
                          <Check
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              plan.highlighted ? 'text-[#5B3FF6]' : 'text-[#15803D]'
                            }`}
                          />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectPlan(plan.id)}
                    className={`mt-8 w-full py-2.5 px-4 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                      plan.highlighted
                        ? 'text-white bg-[#5B3FF6] hover:bg-[#4A2FE0]'
                        : 'text-[#14161D] bg-[#F2F2F6] hover:bg-[#E6E7EE]'
                    }`}
                  >
                    Continue with {plan.name} (₹{plan.priceInr}/mo)
                  </button>
                </div>
              ))}
            </div>

            {/* Flexible Packs (₹29 / ₹50 / ₹59 / ₹69) & Custom Amount */}
            <div className="mt-10 max-w-4xl bg-[#F8F8FA] border border-[#E6E7EE] rounded-2xl p-6 sm:p-7 space-y-5">
              <div>
                <h3 className="text-base font-semibold text-[#14161D]">
                  Flexible top-ups &amp; custom amount
                </h3>
                <p className="text-xs text-[#6E7485] mt-1">
                  Pick a quick pack or enter any amount from ₹{CUSTOM_AMOUNT_MIN} to ₹{CUSTOM_AMOUNT_MAX.toLocaleString('en-IN')} to see how many days you get (₹50 = 30 days).
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {EXTENSION_PLANS.map((pack) => (
                  <button
                    key={pack.id}
                    type="button"
                    onClick={() => onSelectPlan(pack.id)}
                    className="text-left p-4 bg-white border border-[#E6E7EE] hover:border-[#5B3FF6] rounded-xl transition-colors cursor-pointer"
                  >
                    <p className="font-mono tabular-nums text-xl font-semibold text-[#14161D]">
                      ₹{pack.priceInr}
                    </p>
                    <p className="text-xs text-[#525766] mt-0.5">{pack.days} days</p>
                  </button>
                ))}
              </div>

              <div className="pt-4 border-t border-[#E6E7EE] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="flex items-end gap-4">
                  <div>
                    <label htmlFor="landing-custom-amount" className="block text-xs font-medium text-[#525766] mb-1.5">
                      Custom amount (INR)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-mono text-[#6E7485]">₹</span>
                      <input
                        id="landing-custom-amount"
                        type="number"
                        min={CUSTOM_AMOUNT_MIN}
                        max={CUSTOM_AMOUNT_MAX}
                        step={1}
                        value={customAmt}
                        onChange={(e) => setCustomAmt(e.target.value)}
                        className="w-36 pl-7 pr-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <p className="text-xs text-[#6E7485]">Access included</p>
                    <p className="font-mono tabular-nums text-xl font-semibold text-[#15803D]">
                      {customDays} {customDays === 1 ? 'day' : 'days'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!customValid}
                  onClick={() => onSelectPlan('custom', parsedCustom)}
                  className="px-5 py-2.5 text-sm font-medium text-white bg-[#14161D] hover:bg-[#262936] rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  Pay ₹{safeCustom} for {customDays} days
                </button>
              </div>
            </div>

            <p className="text-xs text-[#6E7485] mt-8">
              All plans renew monthly and can be cancelled anytime before renewal. Covered by our{' '}
              <button
                type="button"
                onClick={() => onNavigate('refunds')}
                className="underline underline-offset-2 hover:text-[#14161D] cursor-pointer"
              >
                7-day refund policy
              </button>{' '}
              and{' '}
              <button
                type="button"
                onClick={() => onNavigate('delivery')}
                className="underline underline-offset-2 hover:text-[#14161D] cursor-pointer"
              >
                instant digital delivery
              </button>
              .
            </p>
          </div>
        </section>

        {/* Defocus for Students (₹59/hour) & FAQ */}
        <section id="defocus" className="border-t border-[#E6E7EE] bg-[#F8F8FA]">
          <div className="max-w-6xl mx-auto px-6 py-20 md:py-24 space-y-12">
            <div className="max-w-4xl bg-white border border-[#E6E7EE] rounded-2xl p-6 sm:p-10 space-y-7">
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
                <div className="space-y-2 max-w-xl">
                  <p className="font-mono text-xs text-[#5B3FF6]">Student Focus Pass</p>
                  <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14161D]">
                    Defocus for Students — ₹{DEFOCUS_RATE_PER_HOUR_INR} / hour
                  </h2>
                  <p className="text-sm text-[#525766] leading-relaxed">
                    Stay locked into study blocks without distracting sites, ads, or clutter. Choose how many hours you
                    need (₹59 for 1 hr, ₹118 for 2 hrs, ₹177 for 3 hrs, and so on) and get an instant session pass token
                    with a 5-minute confirmation window.
                  </p>
                </div>
                <div className="text-left md:text-right shrink-0">
                  <p className="text-xs text-[#6E7485]">Total for {safeDefocusHours} {safeDefocusHours === 1 ? 'hour' : 'hours'}</p>
                  <p className="font-mono tabular-nums text-3xl font-semibold text-[#14161D]">
                    ₹{defocusPrice}
                  </p>
                  <p className="text-xs text-[#6E7485] mt-0.5">₹{DEFOCUS_RATE_PER_HOUR_INR} × {safeDefocusHours} hr</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm text-[#525766]">
                <div className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                  <span>Calm, distraction-free study sessions with zero ads</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                  <span>Mindful early-exit pause before stopping a block early</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                  <span>Private study stats kept simple and clutter-free</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                  <span>Shareable handoff token with a 5-minute payment wait window</span>
                </div>
              </div>

              <div className="pt-5 border-t border-[#E6E7EE] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="space-y-2.5">
                  <span className="block text-xs font-medium text-[#525766]">Choose study duration (hours)</span>
                  <div className="flex flex-wrap items-center gap-2">
                    {[1, 2, 3, 4, 6].map((hr) => (
                      <button
                        key={hr}
                        type="button"
                        onClick={() => setDefocusHoursInput(String(hr))}
                        className={`px-3 py-2 text-xs font-mono tabular-nums rounded-lg border transition-colors cursor-pointer ${
                          safeDefocusHours === hr && defocusValid
                            ? 'bg-[#14161D] text-white border-[#14161D]'
                            : 'bg-white text-[#525766] border-[#D4D6E0] hover:border-[#14161D]'
                        }`}
                      >
                        {hr}h · ₹{hr * DEFOCUS_RATE_PER_HOUR_INR}
                      </button>
                    ))}
                    <div className="flex items-center gap-1.5 pl-1">
                      <input
                        aria-label="Custom Defocus hours"
                        type="number"
                        min={DEFOCUS_MIN_HOURS}
                        max={DEFOCUS_MAX_HOURS}
                        step={1}
                        value={defocusHoursInput}
                        onChange={(e) => setDefocusHoursInput(e.target.value)}
                        className="w-16 px-2.5 py-2 text-xs font-mono tabular-nums bg-white border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none"
                      />
                      <span className="text-xs text-[#6E7485]">hrs</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!defocusValid}
                  onClick={() => onSelectPlan('defocus', undefined, safeDefocusHours)}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#5B3FF6] hover:bg-[#4A2FE0] rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  Book {safeDefocusHours} {safeDefocusHours === 1 ? 'hr' : 'hrs'} · ₹{defocusPrice}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="max-w-4xl">
              <p className="text-xs font-medium text-[#6E7485] mb-3">Frequently asked questions</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-white border border-[#E6E7EE] rounded-xl p-5 space-y-1.5">
                  <h3 className="text-sm font-semibold text-[#14161D]">How does Defocus pricing work?</h3>
                  <p className="text-xs text-[#525766] leading-relaxed">
                    Flat ₹{DEFOCUS_RATE_PER_HOUR_INR} per hour of focused study. Book 1 hour for ₹59, 2 hours for ₹118,
                    3 hours for ₹177, up to {DEFOCUS_MAX_HOURS} hours in one checkout.
                  </p>
                </div>
                <div className="bg-white border border-[#E6E7EE] rounded-xl p-5 space-y-1.5">
                  <h3 className="text-sm font-semibold text-[#14161D]">Can I stop a focus session early?</h3>
                  <p className="text-xs text-[#525766] leading-relaxed">
                    Yes — with a calm mindfulness pause: answer one honest prompt and type your confirmation by hand to
                    avoid impulsive quits.
                  </p>
                </div>
                <div className="bg-white border border-[#E6E7EE] rounded-xl p-5 space-y-1.5">
                  <h3 className="text-sm font-semibold text-[#14161D]">What happens with my checkout handoff token?</h3>
                  <p className="text-xs text-[#525766] leading-relaxed">
                    Every checkout issues a unique handoff token showing your payment status (confirmed or not) and
                    amount, with a 5-minute confirmation wait window.
                  </p>
                </div>
                <div className="bg-white border border-[#E6E7EE] rounded-xl p-5 space-y-1.5">
                  <h3 className="text-sm font-semibold text-[#14161D]">Does it stay private and ad-free?</h3>
                  <p className="text-xs text-[#525766] leading-relaxed">
                    Yes. Defocus sessions are completely ad-free and your handoff token never contains your personal
                    email or name.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer with all required verification links */}
      <footer className="border-t border-[#E6E7EE] bg-[#F8F8FA]">
        <div className="max-w-6xl mx-auto px-6 py-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
          <div className="space-y-2">
            <Logo size="sm" />
            <p className="text-xs text-[#6E7485]">
              © 2026 Taskora · taskora.in · Secure payments via Razorpay
            </p>
          </div>
          <nav className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-[#525766]">
            <button
              type="button"
              onClick={() => onNavigate('terms')}
              className="hover:text-[#14161D] transition-colors cursor-pointer"
            >
              Terms &amp; Conditions
            </button>
            <button
              type="button"
              onClick={() => onNavigate('privacy')}
              className="hover:text-[#14161D] transition-colors cursor-pointer"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => onNavigate('refunds')}
              className="hover:text-[#14161D] transition-colors cursor-pointer"
            >
              Cancellation &amp; Refund
            </button>
            <button
              type="button"
              onClick={() => onNavigate('delivery')}
              className="hover:text-[#14161D] transition-colors cursor-pointer"
            >
              Digital Delivery
            </button>
            <button
              type="button"
              onClick={() => onNavigate('contact')}
              className="hover:text-[#14161D] transition-colors cursor-pointer"
            >
              Contact Us
            </button>
            <a href="mailto:support@taskora.in" className="hover:text-[#14161D] transition-colors">
              support@taskora.in
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
