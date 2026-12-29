import { useState } from 'react';
import { format } from 'date-fns';
import { CalendarPlus, Check, CheckCircle2, CreditCard, ShieldCheck } from 'lucide-react';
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
import type { PublicPage, SubscriptionRecord } from '../lib/types';

const DAY_MS = 86_400_000;

interface BillingViewProps {
  subscription: SubscriptionRecord | null;
  loading: boolean;
  isActive: boolean;
  daysRemaining: number;
  onSelectPlan: (planId: PlanId, customAmountInr?: number, defocusHours?: number) => void;
  onNavigatePublic: (page: PublicPage) => void;
}

export function BillingView({
  subscription,
  loading,
  isActive,
  daysRemaining,
  onSelectPlan,
  onNavigatePublic,
}: BillingViewProps) {
  const [customInput, setCustomInput] = useState('59');
  const parsedCustom = Number(customInput);
  const customValid =
    Number.isFinite(parsedCustom) &&
    parsedCustom >= CUSTOM_AMOUNT_MIN &&
    parsedCustom <= CUSTOM_AMOUNT_MAX;
  const safeCustomAmount = clampCustomAmount(parsedCustom);
  const customDays = calculateDaysForCustomAmount(safeCustomAmount);

  const [defocusHoursInput, setDefocusHoursInput] = useState('1');
  const parsedDefocusHours = Number(defocusHoursInput);
  const defocusValid =
    Number.isFinite(parsedDefocusHours) &&
    Number.isInteger(parsedDefocusHours) &&
    parsedDefocusHours >= DEFOCUS_MIN_HOURS &&
    parsedDefocusHours <= DEFOCUS_MAX_HOURS;
  const safeDefocusHours = clampDefocusHours(parsedDefocusHours);
  const defocusPrice = calculateDefocusPriceInr(safeDefocusHours);

  const baseExpiryMs =
    subscription && subscription.paidUntilMs > Date.now()
      ? subscription.paidUntilMs
      : Date.now();
  const activePlanName =
    subscription?.planId === 'pro' ? 'Pro' : subscription?.planId === 'starter' ? 'Starter' : null;
  const customExpiryLabel = format(baseExpiryMs + customDays * DAY_MS, 'd MMM yyyy');

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse max-w-4xl">
        <div className="h-36 bg-white border border-[#E6E7EE] rounded-2xl" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="h-56 bg-white border border-[#E6E7EE] rounded-2xl" />
          <div className="h-56 bg-white border border-[#E6E7EE] rounded-2xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl space-y-8">
      {/* Current Plan Status */}
      <section className="bg-white border border-[#E6E7EE] rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[#6E7485]">Current membership</p>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-2xl font-bold tracking-tight text-[#14161D]">
                {isActive && activePlanName ? `Taskora ${activePlanName}` : 'No active paid plan'}
              </h2>
              {isActive && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] px-2.5 py-0.5 rounded-full">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Active
                </span>
              )}
            </div>
            {isActive && subscription ? (
              <p className="text-sm text-[#525766]">
                <span className="font-mono tabular-nums font-medium text-[#14161D]">
                  {daysRemaining} {daysRemaining === 1 ? 'day' : 'days'} remaining
                </span>{' '}
                · Valid until{' '}
                <strong className="text-[#14161D]">
                  {format(subscription.paidUntilMs, 'd MMM yyyy')}
                </strong>
                {subscription.lastPaymentId ? (
                  <>
                    {' '}
                    · Last receipt <span className="font-mono text-xs">{subscription.lastPaymentId}</span>
                  </>
                ) : null}
              </p>
            ) : (
              <p className="text-sm text-[#525766]">
                Pick a 30-day plan, a quick top-up (₹29, ₹50, ₹59, ₹69), or enter a custom amount anytime.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onSelectPlan('extend15')}
              className="px-3.5 py-2 text-xs font-medium text-[#14161D] bg-[#F2F2F6] hover:bg-[#E6E7EE] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              ₹29 · 15d
            </button>
            <button
              type="button"
              onClick={() => onSelectPlan('tier59')}
              className="px-3.5 py-2 text-xs font-medium text-[#14161D] bg-[#F2F2F6] hover:bg-[#E6E7EE] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              ₹59 · 35d
            </button>
            <button
              type="button"
              onClick={() => onSelectPlan('tier69')}
              className="px-3.5 py-2 text-xs font-medium text-white bg-[#5B3FF6] hover:bg-[#4A2FE0] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              ₹69 · 41d
            </button>
          </div>
        </div>
      </section>

      {/* Extend Access: ₹29 / ₹50 / ₹59 / ₹69 */}
      <section className="space-y-4">
        <div>
          <h3 className="text-lg font-semibold text-[#14161D]">Add more days</h3>
          <p className="text-sm text-[#525766] mt-0.5">
            {isActive
              ? 'Already paid? Top up early — extra days stack right onto your current expiry date.'
              : 'Need flexible access? Add days with a single Razorpay payment.'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {EXTENSION_PLANS.map((opt) => {
            const newExpiry = format(baseExpiryMs + opt.days * DAY_MS, 'd MMM yyyy');
            return (
              <div
                key={opt.id}
                className={`rounded-2xl p-6 border flex flex-col justify-between ${
                  opt.highlighted
                    ? 'border-[#5B3FF6] bg-white'
                    : 'border-[#E6E7EE] bg-white'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-3 mb-1.5">
                    <span className="inline-flex items-center gap-2 text-base font-semibold text-[#14161D]">
                      <CalendarPlus className={`w-4 h-4 ${opt.highlighted ? 'text-[#5B3FF6]' : 'text-[#525766]'}`} />
                      {opt.name}
                    </span>
                    <span className="font-mono tabular-nums text-2xl font-semibold text-[#14161D]">
                      ₹{opt.priceInr}
                    </span>
                  </div>
                  <p className="text-xs text-[#6E7485] mb-3">
                    {opt.tagline} · Extends until <strong className="text-[#14161D]">{newExpiry}</strong>
                  </p>
                  <ul className="space-y-1.5 text-xs text-[#525766]">
                    {opt.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="w-3.5 h-3.5 text-[#15803D] shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectPlan(opt.id)}
                  className={`mt-5 w-full py-2.5 px-4 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                    opt.highlighted
                      ? 'text-white bg-[#5B3FF6] hover:bg-[#4A2FE0]'
                      : 'text-[#14161D] bg-[#F2F2F6] hover:bg-[#E6E7EE]'
                  }`}
                >
                  Pay ₹{opt.priceInr} · +{opt.days} days
                </button>
              </div>
            );
          })}
        </div>

        {/* Custom Amount Calculator */}
        <div className="bg-white border border-[#E6E7EE] rounded-2xl p-6 sm:p-7">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-1.5 max-w-md">
              <h4 className="text-base font-semibold text-[#14161D]">Custom amount</h4>
              <p className="text-xs text-[#6E7485] leading-relaxed">
                Enter any whole amount from ₹{CUSTOM_AMOUNT_MIN} to ₹{CUSTOM_AMOUNT_MAX.toLocaleString('en-IN')}. Days
                are calculated automatically at ₹50 = 30 days.
              </p>
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {[29, 50, 59, 69, 100, 150].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setCustomInput(String(amt))}
                    className={`px-2.5 py-1 text-xs font-mono tabular-nums rounded-md transition-colors cursor-pointer ${
                      safeCustomAmount === amt && customValid
                        ? 'bg-[#14161D] text-white'
                        : 'bg-[#F2F2F6] text-[#525766] hover:text-[#14161D]'
                    }`}
                  >
                    ₹{amt}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-end gap-4 shrink-0">
              <div>
                <label htmlFor="billing-custom-amt" className="block text-xs font-medium text-[#525766] mb-1.5">
                  Amount (INR)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-mono text-[#6E7485]">₹</span>
                  <input
                    id="billing-custom-amt"
                    type="number"
                    min={CUSTOM_AMOUNT_MIN}
                    max={CUSTOM_AMOUNT_MAX}
                    step={1}
                    value={customInput}
                    onChange={(e) => setCustomInput(e.target.value)}
                    className="w-36 pl-7 pr-3 py-2.5 text-sm font-mono tabular-nums border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none"
                  />
                </div>
              </div>

              <div className="text-left sm:text-right min-w-[125px]">
                <p className="text-xs text-[#6E7485]">You receive</p>
                <p className="font-mono tabular-nums text-xl font-semibold text-[#15803D]">
                  +{customDays} {customDays === 1 ? 'day' : 'days'}
                </p>
                <p className="text-[11px] text-[#6E7485]">Until {customExpiryLabel}</p>
              </div>

              <button
                type="button"
                disabled={!customValid}
                onClick={() => onSelectPlan('custom', Math.round(parsedCustom))}
                className="px-5 py-2.5 text-sm font-medium text-white bg-[#5B3FF6] hover:bg-[#4A2FE0] rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                Pay ₹{safeCustomAmount}
              </button>
            </div>
          </div>
          {!customValid && (
            <p className="text-xs text-[#B91C1C] mt-3">
              Enter a whole amount between ₹{CUSTOM_AMOUNT_MIN} and ₹{CUSTOM_AMOUNT_MAX.toLocaleString('en-IN')}.
            </p>
          )}
        </div>

        {/* Defocus for Students (₹59/hour) */}
        <div className="bg-white border border-[#E6E7EE] rounded-2xl p-6 sm:p-7">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-1.5 max-w-md">
              <h4 className="text-base font-semibold text-[#14161D]">
                Defocus for Students — ₹{DEFOCUS_RATE_PER_HOUR_INR} / hour
              </h4>
              <p className="text-xs text-[#6E7485] leading-relaxed">
                Calm, distraction-free study hours with a mindful exit pause and a shareable 5-minute handoff token.
              </p>
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {[1, 2, 3, 4, 6].map((hr) => (
                  <button
                    key={hr}
                    type="button"
                    onClick={() => setDefocusHoursInput(String(hr))}
                    className={`px-2.5 py-1 text-xs font-mono tabular-nums rounded-md transition-colors cursor-pointer ${
                      safeDefocusHours === hr && defocusValid
                        ? 'bg-[#14161D] text-white'
                        : 'bg-[#F2F2F6] text-[#525766] hover:text-[#14161D]'
                    }`}
                  >
                    {hr}h
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-end gap-4 shrink-0">
              <div>
                <label htmlFor="billing-defocus-hrs" className="block text-xs font-medium text-[#525766] mb-1.5">
                  Hours ({DEFOCUS_MIN_HOURS}–{DEFOCUS_MAX_HOURS})
                </label>
                <input
                  id="billing-defocus-hrs"
                  type="number"
                  min={DEFOCUS_MIN_HOURS}
                  max={DEFOCUS_MAX_HOURS}
                  step={1}
                  value={defocusHoursInput}
                  onChange={(e) => setDefocusHoursInput(e.target.value)}
                  className="w-24 px-3 py-2.5 text-sm font-mono tabular-nums border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none"
                />
              </div>

              <div className="text-left sm:text-right min-w-[100px]">
                <p className="text-xs text-[#6E7485]">Total</p>
                <p className="font-mono tabular-nums text-xl font-semibold text-[#5B3FF6]">
                  ₹{defocusPrice}
                </p>
              </div>

              <button
                type="button"
                disabled={!defocusValid}
                onClick={() => onSelectPlan('defocus', undefined, safeDefocusHours)}
                className="px-5 py-2.5 text-sm font-medium text-white bg-[#5B3FF6] hover:bg-[#4A2FE0] rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                Book {safeDefocusHours} {safeDefocusHours === 1 ? 'hr' : 'hrs'}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Full 30-day Plans */}
      <section className="space-y-4">
        <div>
          <h3 className="text-lg font-semibold text-[#14161D]">
            {isActive ? 'Renew or switch plan (30 days)' : 'Choose a 30-day plan'}
          </h3>
          <p className="text-sm text-[#525766] mt-0.5">
            Transparent INR pricing paid securely through Razorpay. No hidden charges.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {BILLING_PLANS.map((plan) => {
            const isCurrent = isActive && subscription?.planId === plan.id;
            return (
              <div
                key={plan.id}
                className={`rounded-2xl p-6 border flex flex-col justify-between ${
                  plan.highlighted
                    ? 'border-[#14161D] bg-[#F8F8FA]'
                    : 'border-[#E6E7EE] bg-white'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <p className="text-xs font-medium text-[#525766]">{plan.tagline}</p>
                    {isCurrent && (
                      <span className="text-[11px] font-medium text-[#5B3FF6]">Current plan</span>
                    )}
                  </div>
                  <div className="flex items-baseline justify-between gap-3 mb-4">
                    <h4 className="text-xl font-bold text-[#14161D]">{plan.name}</h4>
                    <p className="font-mono tabular-nums text-2xl font-semibold text-[#14161D]">
                      ₹{plan.priceInr}
                      <span className="font-sans text-xs font-normal text-[#6E7485]"> / 30 days</span>
                    </p>
                  </div>
                  <ul className="space-y-2 text-xs text-[#525766]">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="w-3.5 h-3.5 text-[#15803D] shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectPlan(plan.id)}
                  className={`mt-6 w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                    plan.highlighted
                      ? 'text-white bg-[#14161D] hover:bg-[#262936]'
                      : 'text-[#14161D] bg-[#F2F2F6] hover:bg-[#E6E7EE]'
                  }`}
                >
                  <CreditCard className="w-4 h-4" />
                  {isCurrent
                    ? `Renew ${plan.name} (+30 days) · ₹${plan.priceInr}`
                    : `Pay ₹${plan.priceInr} for ${plan.name}`}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Quiet reassurance & policy links */}
      <footer className="pt-2 border-t border-[#E6E7EE] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#6E7485]">
        <span className="inline-flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#15803D] shrink-0" />
          Secure checkout via Razorpay (UPI, cards, netbanking &amp; wallets).
        </span>
        <div className="flex flex-wrap items-center gap-4">
          <button type="button" onClick={() => onNavigatePublic('refunds')} className="hover:text-[#14161D] cursor-pointer">
            Refund Policy
          </button>
          <button type="button" onClick={() => onNavigatePublic('delivery')} className="hover:text-[#14161D] cursor-pointer">
            Digital Delivery
          </button>
          <button type="button" onClick={() => onNavigatePublic('contact')} className="hover:text-[#14161D] cursor-pointer">
            Contact Us
          </button>
        </div>
      </footer>
    </div>
  );
}
