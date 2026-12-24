import { useState } from 'react';
import { ArrowRight, Check, X } from 'lucide-react';
import { Logo } from './Logo';
import { formatCurrency } from '../lib/format';
import type { PublicPage } from '../lib/types';

interface LandingPageProps {
  onOpenAuth: (mode?: 'signin' | 'signup') => void;
  onNavigate: (page: PublicPage) => void;
  isAuthenticated: boolean;
}

export function LandingPage({ onOpenAuth, onNavigate, isAuthenticated }: LandingPageProps) {
  // Real interactive preview controls so visitors feel Focus Debt & INR calculator immediately
  const [previewRate, setPreviewRate] = useState(1800);
  const [plannedBlocks, setPlannedBlocks] = useState(6);
  const [completedBlocks, setCompletedBlocks] = useState(5);
  const [showBillingModal, setShowBillingModal] = useState(false);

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
              onClick={() => onNavigate('refunds')}
              className="hover:text-[#14161D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Policies
            </button>
          </nav>

          <button
            type="button"
            onClick={() => onOpenAuth('signin')}
            className="px-4 py-2 text-sm font-medium text-white bg-[#14161D] rounded-lg hover:bg-[#262936] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isAuthenticated ? 'Open workspace' : 'Sign in'}
          </button>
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
                A calm workspace that keeps your timer accurate across refreshes, tracks unfinished focus as
                measurable Focus Debt, and converts every deep-work minute into INR or global client earnings.
              </p>
              <div className="flex flex-wrap items-center gap-5">
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-white bg-[#5B3FF6] rounded-lg hover:bg-[#4A2FE0] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Start free workspace
                  <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href="#focus-debt"
                  className="text-sm font-medium text-[#14161D] underline underline-offset-4 decoration-[#D4D6E0] hover:decoration-[#5B3FF6] transition-colors whitespace-nowrap shrink-0"
                >
                  See how Focus Debt works
                </a>
              </div>
              <p className="text-xs text-[#6E7485] mt-6">
                Free core plan · INR default · Synced securely via Firebase
              </p>
            </div>

            {/* Live Interactive Preview (real state, single-elevation hairline card) */}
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

        {/* Capabilities — Editorial Numbered Grid (no cliché icon-on-top triads) */}
        <section id="how-it-works" className="border-t border-[#E6E7EE] bg-[#F8F8FA]">
          <div className="max-w-6xl mx-auto px-6 py-20 md:py-24">
            <div className="max-w-xl mb-14">
              <p className="text-xs font-medium text-[#6E7485] mb-3">Workflow</p>
              <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14161D]">
                Four instruments that replace scattered spreadsheets and timers
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-px bg-[#E6E7EE] border border-[#E6E7EE] rounded-2xl overflow-hidden">
              <article className="md:col-span-7 bg-white p-8 md:p-10">
                <p className="font-mono text-xs text-[#5B3FF6] mb-3">01. Focus Timer</p>
                <h3 className="text-xl font-semibold text-[#14161D] mb-3">
                  Timestamp-persisted sessions that survive refreshes
                </h3>
                <p className="text-[15px] text-[#525766] leading-relaxed max-w-lg">
                  Instead of brittle browser intervals, Taskora anchors every focus and break block to an exact end
                  timestamp saved locally and synced with Firestore. Close the tab, switch devices, or restart—your
                  remaining time stays true to the second.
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
                  Set hourly rates, target hours, and billable flags per client. Switch default currency between INR,
                  USD, EUR, GBP, SGD, AED, CAD, or AUD anytime.
                </p>
              </article>

              <article className="md:col-span-7 bg-white p-8 md:p-10">
                <p className="font-mono text-xs text-[#15803D] mb-3">04. History &amp; Analytics</p>
                <h3 className="text-xl font-semibold text-[#14161D] mb-3">
                  Editable ledger with filters, charts, and CSV export
                </h3>
                <p className="text-[15px] text-[#525766] leading-relaxed max-w-lg">
                  Fix a mislabeled task, adjust duration or hourly rate with instant earnings recalculation, inspect
                  daily focus versus break balance across 7 to 90 days, and export clean CSV rows for invoicing.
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
                Start free with no card required. Paid plans on taskora.in are billed securely via Razorpay.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl">
              <div className="border border-[#E6E7EE] rounded-2xl p-8 flex flex-col justify-between bg-white">
                <div>
                  <p className="text-sm font-medium text-[#525766] mb-2">For solo freelancers getting started</p>
                  <h3 className="text-2xl font-bold text-[#14161D] mb-1">Free</h3>
                  <p className="font-mono tabular-nums text-3xl font-semibold text-[#14161D] mt-4 mb-6">
                    ₹0 <span className="font-sans text-sm font-normal text-[#6E7485]">/ forever</span>
                  </p>
                  <ul className="space-y-3 text-sm text-[#525766]">
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                      <span>Timestamp-persisted focus &amp; break timer</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                      <span>Focus Debt dashboard &amp; repayment tracking</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                      <span>Projects CRUD with billable earnings calculator</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                      <span>Editable time history, filters &amp; CSV export</span>
                    </li>
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="mt-8 w-full py-2.5 px-4 text-sm font-medium text-[#14161D] bg-[#F2F2F6] hover:bg-[#E6E7EE] rounded-lg transition-colors cursor-pointer"
                >
                  Create free account
                </button>
              </div>

              <div className="border border-[#5B3FF6] rounded-2xl p-8 flex flex-col justify-between bg-[#F8F8FA]">
                <div>
                  <p className="text-sm font-medium text-[#5B3FF6] mb-2">For active consultants &amp; studios</p>
                  <h3 className="text-2xl font-bold text-[#14161D] mb-1">Pro</h3>
                  <p className="font-mono tabular-nums text-3xl font-semibold text-[#14161D] mt-4 mb-6">
                    ₹299 <span className="font-sans text-sm font-normal text-[#6E7485]">/ month via Razorpay</span>
                  </p>
                  <ul className="space-y-3 text-sm text-[#525766]">
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#5B3FF6] shrink-0 mt-0.5" />
                      <span>Everything in Free across synced devices</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#5B3FF6] shrink-0 mt-0.5" />
                      <span>Priority Razorpay billing (UPI, cards, netbanking)</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#5B3FF6] shrink-0 mt-0.5" />
                      <span>Extended 90-day client earnings &amp; debt reports</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#5B3FF6] shrink-0 mt-0.5" />
                      <span>7-day refund guarantee under our refund policy</span>
                    </li>
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => setShowBillingModal(true)}
                  className="mt-8 w-full py-2.5 px-4 text-sm font-medium text-white bg-[#5B3FF6] hover:bg-[#4A2FE0] rounded-lg transition-colors cursor-pointer"
                >
                  View Razorpay billing details
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#E6E7EE] bg-[#F8F8FA]">
        <div className="max-w-6xl mx-auto px-6 py-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
          <div className="space-y-2">
            <Logo size="sm" />
            <p className="text-xs text-[#6E7485]">
              © 2026 Taskora · taskora.in · Payments processed securely via Razorpay
            </p>
          </div>
          <nav className="flex flex-wrap items-center gap-6 text-xs font-medium text-[#525766]">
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
              Cancellation &amp; Refund Policy
            </button>
            <a href="mailto:support@taskora.in" className="hover:text-[#14161D] transition-colors">
              support@taskora.in
            </a>
          </nav>
        </div>
      </footer>

      {showBillingModal && (
        <div className="fixed inset-0 z-50 bg-[#14161D]/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-[#E6E7EE] rounded-2xl p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 mb-4">
              <h3 className="text-lg font-semibold text-[#14161D]">Pro billing on taskora.in</h3>
              <button
                type="button"
                onClick={() => setShowBillingModal(false)}
                className="text-[#6E7485] hover:text-[#14161D] p-1 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-[#525766] leading-relaxed mb-4">
              Live Razorpay checkout (UPI, cards, and netbanking) is currently configured for production release at{' '}
              <strong>taskora.in</strong>. Every feature in this workspace is unlocked right now on your free account.
            </p>
            <p className="text-xs text-[#6E7485] leading-relaxed mb-6">
              See our{' '}
              <button
                type="button"
                onClick={() => {
                  setShowBillingModal(false);
                  onNavigate('refunds');
                }}
                className="text-[#5B3FF6] underline underline-offset-2 cursor-pointer"
              >
                Cancellation &amp; Refund Policy
              </button>{' '}
              for full Razorpay settlement timelines (5–7 business days).
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowBillingModal(false)}
                className="px-4 py-2 text-sm font-medium text-[#525766] hover:text-[#14161D] cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowBillingModal(false);
                  onOpenAuth('signup');
                }}
                className="px-4 py-2 text-sm font-medium text-white bg-[#14161D] hover:bg-[#262936] rounded-lg transition-colors cursor-pointer"
              >
                Start free now
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
