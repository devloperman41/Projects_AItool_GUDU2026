import { useEffect, useState, type FormEvent } from 'react';
import { format } from 'date-fns';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { Logo } from './Logo';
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
  getPlanById,
  type PlanId,
} from '../lib/plans';
import {
  createRazorpayOrder,
  fetchHandoffStatus,
  fetchPaymentConfig,
  loadRazorpayScript,
  openRazorpayCheckout,
  verifyRazorpayPayment,
  type HandoffTokenState,
} from '../lib/razorpay';
import type { PublicPage } from '../lib/types';

const DAY_MS = 86_400_000;
const WORKER_RETURN_ORIGIN = 'https://paymine456.watchbinge59.workers.dev';

function buildSafeWorkerReturnUrl(handoff: HandoffTokenState, statusOverride?: string): string {
  const url = new URL(`${WORKER_RETURN_ORIGIN}/`);
  const effectiveStatus = statusOverride || handoff.status;
  url.searchParams.set('token', handoff.token);
  url.searchParams.set('status', effectiveStatus);
  url.searchParams.set('success', String(effectiveStatus === 'paid'));
  url.searchParams.set('amountInr', String(handoff.amountInr));
  url.searchParams.set('orderId', handoff.orderId);
  if (handoff.paymentId) url.searchParams.set('paymentId', handoff.paymentId);
  if (handoff.hours !== null) url.searchParams.set('hours', String(handoff.hours));
  return url.toString();
}

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

type PaymentStatusPage = 'payment-success' | 'payment-pending' | 'payment-failed';

export interface VerifiedPaymentDetails {
  orderId?: string;
  paymentId?: string;
  amountInr?: number;
  daysAdded?: number;
  hoursAdded?: number | null;
  handoff?: HandoffTokenState;
  returnUrl?: string;
}

interface CheckoutHandoffProps {
  planId: PlanId;
  customAmountInr: number;
  defocusHours: number;
  initialName?: string;
  initialEmail?: string;
  paidUntilMs?: number;
  onChangePlan: (planId: PlanId, customAmountInr?: number, defocusHours?: number) => void;
  onNavigate: (page: PublicPage) => void;
  onPaymentResult: (
    status: PaymentStatusPage,
    planId: PlanId,
    paymentRef?: string,
    details?: VerifiedPaymentDetails,
  ) => void;
  onOpenWorkspace: () => void;
}

export function CheckoutHandoff({
  planId,
  customAmountInr,
  defocusHours,
  initialName = '',
  initialEmail = '',
  paidUntilMs,
  onChangePlan,
  onNavigate,
  onPaymentResult,
  onOpenWorkspace,
}: CheckoutHandoffProps) {
  const [customInput, setCustomInput] = useState(String(clampCustomAmount(customAmountInr)));
  const [hoursInput, setHoursInput] = useState(String(clampDefocusHours(defocusHours)));
  const parsedCustom = Number(customInput);
  const customValid =
    Number.isFinite(parsedCustom) &&
    Number.isInteger(parsedCustom) &&
    parsedCustom >= CUSTOM_AMOUNT_MIN &&
    parsedCustom <= CUSTOM_AMOUNT_MAX;
  const effectiveCustomAmount = customValid ? parsedCustom : clampCustomAmount(customAmountInr);
  const customDays = calculateDaysForCustomAmount(effectiveCustomAmount);

  const parsedHours = Number(hoursInput);
  const hoursValid =
    Number.isFinite(parsedHours) &&
    Number.isInteger(parsedHours) &&
    parsedHours >= DEFOCUS_MIN_HOURS &&
    parsedHours <= DEFOCUS_MAX_HOURS;
  const effectiveHours = hoursValid ? parsedHours : clampDefocusHours(defocusHours);
  const defocusPrice = calculateDefocusPriceInr(effectiveHours);

  const plan = getPlanById(planId, effectiveCustomAmount, effectiveHours);
  const baseExpiryMs = paidUntilMs && paidUntilMs > Date.now() ? paidUntilMs : Date.now();
  const projectedExpiryLabel = format(baseExpiryMs + plan.days * DAY_MS, 'd MMM yyyy');
  const [name, setName] = useState(initialName);
  const [email, setEmail] = useState(initialEmail);
  const [acceptedPolicies, setAcceptedPolicies] = useState(false);
  const [error, setError] = useState('');
  const [busyState, setBusyState] = useState<'idle' | 'starting' | 'verifying'>('idle');
  const [gatewayPendingNotice, setGatewayPendingNotice] = useState(false);
  const [activeHandoff, setActiveHandoff] = useState<HandoffTokenState | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);
  const [remainingSec, setRemainingSec] = useState<number>(300);

  useEffect(() => {
    if (!activeHandoff) return;
    const tick = () => {
      if (activeHandoff.status === 'paid') {
        setRemainingSec(0);
        return;
      }
      setRemainingSec(Math.max(0, Math.ceil((activeHandoff.expiresAtMs - Date.now()) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [activeHandoff]);

  useEffect(() => {
    let active = true;
    void fetchPaymentConfig().then((cfg) => {
      if (active && cfg.configured) {
        void loadRazorpayScript();
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busyState !== 'idle') return;
    setError('');
    setGatewayPendingNotice(false);

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    if (!trimmedName) {
      setError('Please enter your full name for your billing receipt.');
      return;
    }
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Please enter a valid email address so we can send your receipt.');
      return;
    }
    if (!acceptedPolicies) {
      setError('Please review and agree to the Terms, Privacy, Delivery, and Refund policies before continuing.');
      return;
    }

    if (plan.id === 'custom' && !customValid) {
      setError(`Please enter a whole rupee amount between ₹${CUSTOM_AMOUNT_MIN} and ₹${CUSTOM_AMOUNT_MAX}.`);
      return;
    }

    if (plan.id === 'defocus' && !hoursValid) {
      setError(`Please select whole hours between ${DEFOCUS_MIN_HOURS} and ${DEFOCUS_MAX_HOURS}.`);
      return;
    }

    setBusyState('starting');
    try {
      const orderRes = await createRazorpayOrder({
        planId: plan.id,
        name: trimmedName,
        email: trimmedEmail,
        customAmountInr: plan.id === 'custom' ? effectiveCustomAmount : undefined,
        hours: plan.id === 'defocus' ? effectiveHours : undefined,
      });

      if (!orderRes.ok) {
        if (orderRes.code === 'GATEWAY_NOT_READY') {
          setGatewayPendingNotice(true);
        } else {
          setError(orderRes.error);
        }
        setBusyState('idle');
        return;
      }

      const issuedHandoff = orderRes.data.handoff;
      if (issuedHandoff) {
        setActiveHandoff(issuedHandoff);
      }

      const scriptReady = await loadRazorpayScript();
      if (!scriptReady) {
        setError('Could not load the secure payment window. Please check your connection and try again.');
        setBusyState('idle');
        return;
      }

      const logoUrl = `${window.location.origin}/assets/aistudio/Designer__1__232bba99.png`;
      const opened = openRazorpayCheckout(
        {
          key: orderRes.data.keyId,
          amount: orderRes.data.amount,
          currency: 'INR',
          name: 'Taskora',
          description: orderRes.data.plan.description,
          image: logoUrl,
          order_id: orderRes.data.orderId,
          prefill: {
            name: trimmedName,
            email: trimmedEmail,
          },
          notes: {
            plan: orderRes.data.plan.id,
            ...(orderRes.data.plan.hours ? { hours: String(orderRes.data.plan.hours) } : {}),
          },
          theme: {
            color: '#5B3FF6',
          },
          modal: {
            ondismiss: () => {
              setBusyState((current) => (current === 'starting' ? 'idle' : current));
            },
          },
          handler: (response) => {
            setBusyState('verifying');
            void verifyRazorpayPayment({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              planId: orderRes.data.plan.id,
            })
              .then((verified) => {
                const nextHandoff = verified.handoff ?? issuedHandoff;
                if (nextHandoff) setActiveHandoff(nextHandoff);

                if (verified.status === 'paid') {
                  onPaymentResult(
                    'payment-success',
                    verified.planId ?? orderRes.data.plan.id,
                    verified.paymentId ?? response.razorpay_payment_id,
                    {
                      orderId: verified.orderId ?? response.razorpay_order_id,
                      paymentId: verified.paymentId ?? response.razorpay_payment_id,
                      amountInr: verified.amountInr ?? orderRes.data.plan.priceInr,
                      daysAdded: verified.daysAdded ?? orderRes.data.plan.days,
                      hoursAdded: verified.hoursAdded ?? orderRes.data.plan.hours ?? null,
                      handoff: nextHandoff,
                      returnUrl: verified.returnUrl,
                    },
                  );
                } else if (verified.status === 'pending') {
                  onPaymentResult(
                    'payment-pending',
                    verified.planId ?? orderRes.data.plan.id,
                    verified.paymentId ?? response.razorpay_payment_id,
                    {
                      orderId: verified.orderId ?? response.razorpay_order_id,
                      paymentId: verified.paymentId ?? response.razorpay_payment_id,
                      amountInr: verified.amountInr ?? orderRes.data.plan.priceInr,
                      hoursAdded: verified.hoursAdded ?? orderRes.data.plan.hours ?? null,
                      handoff: nextHandoff,
                      returnUrl: verified.returnUrl,
                    },
                  );
                } else {
                  onPaymentResult(
                    'payment-failed',
                    verified.planId ?? orderRes.data.plan.id,
                    verified.paymentId ?? response.razorpay_payment_id,
                    {
                      orderId: verified.orderId ?? response.razorpay_order_id,
                      paymentId: verified.paymentId ?? response.razorpay_payment_id,
                      amountInr: verified.amountInr ?? orderRes.data.plan.priceInr,
                      hoursAdded: verified.hoursAdded ?? orderRes.data.plan.hours ?? null,
                      handoff: nextHandoff,
                      returnUrl: verified.returnUrl,
                    },
                  );
                }
              })
              .catch(() => {
                onPaymentResult(
                  'payment-pending',
                  orderRes.data.plan.id,
                  response.razorpay_payment_id,
                  {
                    orderId: response.razorpay_order_id,
                    paymentId: response.razorpay_payment_id,
                    amountInr: orderRes.data.plan.priceInr,
                    hoursAdded: orderRes.data.plan.hours ?? null,
                    handoff: issuedHandoff,
                  },
                );
              })
              .finally(() => {
                setBusyState('idle');
              });
          },
        },
        (failure) => {
          setBusyState('idle');
          const failedPaymentId = failure.error?.metadata?.payment_id;
          onPaymentResult('payment-failed', orderRes.data.plan.id, failedPaymentId, {
            orderId: orderRes.data.orderId,
            paymentId: failedPaymentId,
            amountInr: orderRes.data.plan.priceInr,
            hoursAdded: orderRes.data.plan.hours ?? null,
            handoff: issuedHandoff,
          });
        },
      );

      if (!opened) {
        setError('Unable to open Razorpay right now. Please refresh and try again.');
        setBusyState('idle');
      }
    } catch {
      setError('Unable to reach the payment service right now. Please try again shortly.');
      setBusyState('idle');
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F8FA] text-[#14161D] flex flex-col">
      <header className="bg-white border-b border-[#E6E7EE]">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className="cursor-pointer flex items-center whitespace-nowrap shrink-0"
            aria-label="Taskora Home"
          >
            <Logo size="md" />
          </button>
          <div className="flex items-center gap-2 text-xs text-[#525766] whitespace-nowrap shrink-0">
            <Lock className="w-3.5 h-3.5 text-[#15803D]" />
            <span>Secure checkout via Razorpay</span>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-10 md:py-14">
        <button
          type="button"
          onClick={() => onNavigate('landing')}
          className="inline-flex items-center gap-2 text-sm text-[#525766] hover:text-[#14161D] mb-7 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to plans
        </button>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Customer details & agreement before payment */}
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="lg:col-span-7 bg-white border border-[#E6E7EE] rounded-2xl p-6 sm:p-8 space-y-6"
          >
            <div>
              <p className="text-xs font-medium text-[#6E7485] mb-1.5">Step 1 of 2 · Before payment</p>
              <h1 className="text-2xl font-bold tracking-tight text-[#14161D]">
                Review your details
              </h1>
              <p className="text-sm text-[#525766] mt-1">
                Confirm your name, receipt email, and plan before continuing to Razorpay&apos;s secure payment window.
              </p>
            </div>

            {/* Plan & Extension Switcher */}
            <div className="space-y-4">
              <div>
                <span className="block text-xs font-medium text-[#525766] mb-2">30-day plans</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {BILLING_PLANS.map((item) => {
                    const active = item.id === plan.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={busyState !== 'idle'}
                        onClick={() => {
                          onChangePlan(item.id);
                          setGatewayPendingNotice(false);
                          setError('');
                        }}
                        className={`text-left p-4 rounded-xl border transition-colors cursor-pointer disabled:opacity-60 ${
                          active
                            ? 'border-[#5B3FF6] bg-[#F2EFFF]/50'
                            : 'border-[#E6E7EE] bg-white hover:border-[#D4D6E0]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-[#14161D]">{item.name}</span>
                          <span className="font-mono tabular-nums text-sm font-semibold text-[#14161D]">
                            ₹{item.priceInr}
                            <span className="font-sans text-xs font-normal text-[#6E7485]">/30d</span>
                          </span>
                        </div>
                        <p className="text-xs text-[#6E7485] mt-1">{item.tagline}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-[#525766] mb-2">Add more days anytime</span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {EXTENSION_PLANS.map((item) => {
                    const active = item.id === plan.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={busyState !== 'idle'}
                        onClick={() => {
                          onChangePlan(item.id);
                          setGatewayPendingNotice(false);
                          setError('');
                        }}
                        className={`text-left p-3 rounded-xl border transition-colors cursor-pointer disabled:opacity-60 ${
                          active
                            ? 'border-[#5B3FF6] bg-[#F2EFFF]/50'
                            : 'border-[#E6E7EE] bg-white hover:border-[#D4D6E0]'
                        }`}
                      >
                        <div className="font-mono tabular-nums text-sm font-semibold text-[#14161D]">
                          ₹{item.priceInr}
                        </div>
                        <p className="text-[11px] text-[#525766] mt-0.5">+{item.days} days</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom Amount Option with Live Days Display */}
              <div
                onClick={() => {
                  if (plan.id !== 'custom' && busyState === 'idle') {
                    onChangePlan('custom', effectiveCustomAmount);
                  }
                }}
                className={`p-4 rounded-xl border transition-colors ${
                  plan.id === 'custom'
                    ? 'border-[#5B3FF6] bg-[#F2EFFF]/40'
                    : 'border-[#E6E7EE] bg-white hover:border-[#D4D6E0]'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#14161D]">Custom amount</p>
                    <p className="text-xs text-[#6E7485]">
                      Enter ₹{CUSTOM_AMOUNT_MIN}–₹{CUSTOM_AMOUNT_MAX.toLocaleString('en-IN')} · ₹50 = 30 days
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-mono text-[#6E7485]">₹</span>
                      <input
                        aria-label="Custom amount in INR"
                        type="number"
                        min={CUSTOM_AMOUNT_MIN}
                        max={CUSTOM_AMOUNT_MAX}
                        step={1}
                        disabled={busyState !== 'idle'}
                        value={customInput}
                        onFocus={() => onChangePlan('custom', effectiveCustomAmount)}
                        onChange={(e) => {
                          const raw = e.target.value;
                          setCustomInput(raw);
                          setGatewayPendingNotice(false);
                          setError('');
                          const num = Number(raw);
                          if (Number.isInteger(num) && num >= CUSTOM_AMOUNT_MIN && num <= CUSTOM_AMOUNT_MAX) {
                            onChangePlan('custom', num);
                          } else {
                            onChangePlan('custom');
                          }
                        }}
                        className="w-28 pl-7 pr-2.5 py-2 text-sm font-mono tabular-nums bg-white border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none disabled:opacity-60"
                      />
                    </div>
                    <div className="text-right min-w-[76px]">
                      <p className="font-mono tabular-nums text-sm font-semibold text-[#15803D]">
                        +{customDays}d
                      </p>
                      <p className="text-[11px] text-[#6E7485]">added</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Defocus for Students (₹59 / hour) */}
              <div
                onClick={() => {
                  if (plan.id !== 'defocus' && busyState === 'idle') {
                    onChangePlan('defocus', undefined, effectiveHours);
                  }
                }}
                className={`p-4 rounded-xl border transition-colors ${
                  plan.id === 'defocus'
                    ? 'border-[#5B3FF6] bg-[#F2EFFF]/40'
                    : 'border-[#E6E7EE] bg-white hover:border-[#D4D6E0]'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#14161D]">Defocus for Students</p>
                    <p className="text-xs text-[#6E7485]">
                      Distraction-free study pass · ₹{DEFOCUS_RATE_PER_HOUR_INR}/hr ({DEFOCUS_MIN_HOURS}–{DEFOCUS_MAX_HOURS} hrs)
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1.5">
                      <input
                        aria-label="Defocus study hours"
                        type="number"
                        min={DEFOCUS_MIN_HOURS}
                        max={DEFOCUS_MAX_HOURS}
                        step={1}
                        disabled={busyState !== 'idle'}
                        value={hoursInput}
                        onFocus={() => onChangePlan('defocus', undefined, effectiveHours)}
                        onChange={(e) => {
                          const raw = e.target.value;
                          setHoursInput(raw);
                          setGatewayPendingNotice(false);
                          setError('');
                          const num = Number(raw);
                          if (Number.isInteger(num) && num >= DEFOCUS_MIN_HOURS && num <= DEFOCUS_MAX_HOURS) {
                            onChangePlan('defocus', undefined, num);
                          } else {
                            onChangePlan('defocus');
                          }
                        }}
                        className="w-20 px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none disabled:opacity-60"
                      />
                      <span className="text-xs text-[#6E7485]">hr</span>
                    </div>
                    <div className="text-right min-w-[76px]">
                      <p className="font-mono tabular-nums text-sm font-semibold text-[#5B3FF6]">
                        ₹{defocusPrice}
                      </p>
                      <p className="text-[11px] text-[#6E7485]">total</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="checkout-name" className="block text-xs font-medium text-[#525766] mb-1.5">
                  Full name
                </label>
                <input
                  id="checkout-name"
                  type="text"
                  required
                  maxLength={100}
                  disabled={busyState !== 'idle'}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setGatewayPendingNotice(false);
                  }}
                  placeholder="Aarav Mehta"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none disabled:opacity-60"
                />
              </div>

              <div>
                <label htmlFor="checkout-email" className="block text-xs font-medium text-[#525766] mb-1.5">
                  Email for receipt &amp; access
                </label>
                <input
                  id="checkout-email"
                  type="email"
                  required
                  maxLength={160}
                  disabled={busyState !== 'idle'}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setGatewayPendingNotice(false);
                  }}
                  placeholder="you@domain.com"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#D4D6E0] rounded-lg focus:border-[#5B3FF6] outline-none disabled:opacity-60"
                />
              </div>
            </div>

            <label className="flex items-start gap-3 text-xs text-[#525766] leading-relaxed cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={acceptedPolicies}
                disabled={busyState !== 'idle'}
                onChange={(e) => {
                  setAcceptedPolicies(e.target.checked);
                  setError('');
                }}
                className="w-4 h-4 mt-0.5 accent-[#5B3FF6] rounded shrink-0 cursor-pointer"
              />
              <span>
                I agree to Taskora&apos;s{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('terms')}
                  className="text-[#5B3FF6] underline underline-offset-2 cursor-pointer"
                >
                  Terms &amp; Conditions
                </button>
                ,{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('privacy')}
                  className="text-[#5B3FF6] underline underline-offset-2 cursor-pointer"
                >
                  Privacy Policy
                </button>
                ,{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('delivery')}
                  className="text-[#5B3FF6] underline underline-offset-2 cursor-pointer"
                >
                  Digital Delivery Policy
                </button>
                , and{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('refunds')}
                  className="text-[#5B3FF6] underline underline-offset-2 cursor-pointer"
                >
                  Cancellation &amp; Refund Policy
                </button>
                .
              </span>
            </label>

            {error && (
              <p className="text-sm text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-4 py-3">
                {error}
              </p>
            )}

            {gatewayPendingNotice && (
              <div className="bg-[#F2EFFF] border border-[#D8D0FF] rounded-xl p-4 space-y-2.5">
                <p className="text-sm font-semibold text-[#14161D]">
                  Ready for Razorpay handoff
                </p>
                <p className="text-xs text-[#525766] leading-relaxed">
                  Online card, UPI, and netbanking checkout for <strong>{plan.name} (₹{plan.priceInr}/month)</strong>{' '}
                  is completing final activation with Razorpay. To start right away or receive a direct payment link,
                  email{' '}
                  <a
                    href={`mailto:support@taskora.in?subject=${encodeURIComponent(`Taskora ${plan.name} Plan Activation`)}&body=${encodeURIComponent(`Name: ${name}\nEmail: ${email}\nPlan: ${plan.name} (Rs. ${plan.priceInr}/month)`)}`}
                    className="text-[#5B3FF6] font-medium underline underline-offset-2"
                  >
                    support@taskora.in
                  </a>
                  .
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={onOpenWorkspace}
                    className="text-xs font-medium text-[#14161D] underline underline-offset-4 cursor-pointer"
                  >
                    Open workspace
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('payment-success')}
                    className="text-xs font-medium text-[#5B3FF6] underline underline-offset-4 cursor-pointer"
                  >
                    View after-payment screen
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={busyState !== 'idle'}
              className="w-full py-3 px-5 text-sm font-medium text-white bg-[#5B3FF6] hover:bg-[#4A2FE0] rounded-lg transition-colors cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2"
            >
              {busyState !== 'idle' && <Loader2 className="w-4 h-4 animate-spin" />}
              {busyState === 'verifying'
                ? 'Confirming your payment…'
                : busyState === 'starting'
                  ? 'Opening Razorpay…'
                  : `Pay ₹${plan.priceInr} securely with Razorpay`}
            </button>

            <p className="text-xs text-[#6E7485] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#15803D] shrink-0" />
              <span>
                You will be guided to Razorpay to pay via UPI, cards, netbanking, or wallets. Taskora never stores
                your card number or banking password.
              </span>
            </p>
          </form>

          {/* Right: Calm order summary */}
          <aside className="lg:col-span-5 bg-white border border-[#E6E7EE] rounded-2xl p-6 sm:p-7 space-y-6">
            <div>
              <p className="text-xs font-medium text-[#6E7485] mb-1">Order summary</p>
              <h2 className="text-lg font-semibold text-[#14161D]">
                Taskora {plan.name}
              </h2>
              <p className="text-xs text-[#525766] mt-1 leading-relaxed">{plan.summary}</p>
            </div>

            <div className="space-y-2.5 text-sm border-y border-[#E6E7EE] py-5">
              <div className="flex items-center justify-between text-[#525766]">
                <span>Duration</span>
                <span className="text-[#14161D]">
                  {plan.isHourly
                    ? `${plan.hours ?? effectiveHours} ${(plan.hours ?? effectiveHours) === 1 ? 'hour' : 'hours'} focus pass`
                    : plan.isExtension
                      ? `Adds ${plan.days} more days`
                      : `${plan.days} days`}
                </span>
              </div>
              {!plan.isHourly && (
                <div className="flex items-center justify-between text-[#525766]">
                  <span>Access valid until</span>
                  <span className="text-[#14161D] font-medium">{projectedExpiryLabel}</span>
                </div>
              )}
              <div className="flex items-center justify-between text-[#525766]">
                <span>Confirmation window</span>
                <span className="text-[#14161D]">5 minutes</span>
              </div>
              <div className="flex items-center justify-between text-[#525766]">
                <span>Delivery</span>
                <span className="text-[#14161D]">Instant online access</span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-[#F2F2F6] font-semibold text-[#14161D]">
                <span>Total due today</span>
                <span className="font-mono tabular-nums text-lg">₹{plan.priceInr}.00</span>
              </div>
            </div>

            {activeHandoff && (
              <div className="bg-[#F8F8FA] border border-[#E6E7EE] rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-[#14161D]">Handoff token</span>
                  <span className="font-mono tabular-nums text-[#5B3FF6]">
                    Wait {formatCountdown(remainingSec)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <code className="flex-1 text-[11px] font-mono bg-white border border-[#D4D6E0] rounded-lg px-2.5 py-1.5 text-[#14161D] truncate">
                    {activeHandoff.token}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(activeHandoff.token);
                      setCopiedToken(true);
                      window.setTimeout(() => setCopiedToken(false), 2000);
                    }}
                    className="p-1.5 text-[#525766] hover:text-[#14161D] bg-white border border-[#D4D6E0] rounded-lg cursor-pointer shrink-0"
                    aria-label="Copy handoff token"
                  >
                    {copiedToken ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            )}

            <div>
              <p className="text-xs font-medium text-[#6E7485] mb-3">What happens next</p>
              <ol className="space-y-2.5 text-xs text-[#525766] leading-relaxed">
                <li>1. Review your order and continue to Razorpay&apos;s secure payment screen.</li>
                <li>2. Choose UPI, card, netbanking, or wallet and approve the payment.</li>
                <li>3. Return immediately to Taskora with your receipt and instant workspace access.</li>
              </ol>
            </div>

            <div className="pt-4 border-t border-[#E6E7EE] text-xs text-[#6E7485] space-y-2">
              <p className="font-medium text-[#525766]">After-payment screens</p>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('payment-success')}
                  className="text-[#15803D] hover:underline cursor-pointer"
                >
                  Confirmed
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => onNavigate('payment-pending')}
                  className="text-[#B45309] hover:underline cursor-pointer"
                >
                  Processing
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => onNavigate('payment-failed')}
                  className="text-[#B91C1C] hover:underline cursor-pointer"
                >
                  Not completed
                </button>
              </div>
            </div>
          </aside>
        </div>
      </main>

      <footer className="border-t border-[#E6E7EE] bg-white">
        <div className="max-w-5xl mx-auto px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#6E7485]">
          <span>© 2026 Taskora · taskora.in</span>
          <div className="flex flex-wrap items-center gap-5">
            <button type="button" onClick={() => onNavigate('terms')} className="hover:text-[#14161D] cursor-pointer">
              Terms
            </button>
            <button type="button" onClick={() => onNavigate('privacy')} className="hover:text-[#14161D] cursor-pointer">
              Privacy
            </button>
            <button type="button" onClick={() => onNavigate('refunds')} className="hover:text-[#14161D] cursor-pointer">
              Refund Policy
            </button>
            <button type="button" onClick={() => onNavigate('delivery')} className="hover:text-[#14161D] cursor-pointer">
              Delivery
            </button>
            <button type="button" onClick={() => onNavigate('contact')} className="hover:text-[#14161D] cursor-pointer">
              Contact Us
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

interface PaymentStatusHandoffProps {
  status: 'payment-success' | 'payment-pending' | 'payment-failed';
  planId: PlanId;
  customAmountInr?: number;
  defocusHours?: number;
  paymentRef?: string;
  paidUntilMs?: number;
  handoff?: HandoffTokenState | null;
  onHandoffUpdate?: (next: HandoffTokenState) => void;
  onStatusChange?: (status: 'payment-success' | 'payment-pending' | 'payment-failed') => void;
  onNavigate: (page: PublicPage) => void;
  onExtendPlan: (planId: PlanId, customAmountInr?: number, defocusHours?: number) => void;
  onOpenWorkspace: () => void;
}

export function PaymentStatusHandoff({
  status,
  planId,
  customAmountInr,
  defocusHours,
  paymentRef,
  paidUntilMs,
  handoff,
  onHandoffUpdate,
  onStatusChange,
  onNavigate,
  onExtendPlan,
  onOpenWorkspace,
}: PaymentStatusHandoffProps) {
  const plan = getPlanById(planId, customAmountInr, defocusHours);
  const [copiedToken, setCopiedToken] = useState(false);
  const [redirectCancelled, setRedirectCancelled] = useState(false);
  const [redirectCountdown, setRedirectCountdown] = useState(5);
  const [waitRemaining, setWaitRemaining] = useState<number>(() => {
    if (!handoff) return 0;
    if (handoff.status === 'paid') return 0;
    return Math.max(0, Math.ceil((handoff.expiresAtMs - Date.now()) / 1000));
  });

  const resolvedReturnUrl = handoff
    ? buildSafeWorkerReturnUrl(
        handoff,
        status === 'payment-success'
          ? 'paid'
          : status === 'payment-failed'
            ? handoff.expired
              ? 'expired'
              : 'failed'
            : 'pending',
      )
    : null;

  useEffect(() => {
    if (!handoff) return;
    const tick = () => {
      if (handoff.status === 'paid') {
        setWaitRemaining(0);
        return;
      }
      setWaitRemaining(Math.max(0, Math.ceil((handoff.expiresAtMs - Date.now()) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [handoff]);

  useEffect(() => {
    if (status !== 'payment-pending' || !handoff?.token) return;
    let active = true;
    const poll = async () => {
      const latest = await fetchHandoffStatus(handoff.token);
      if (!active || !latest) return;
      onHandoffUpdate?.(latest);
      if (latest.status === 'paid') {
        onStatusChange?.('payment-success');
      } else if (latest.status === 'failed' || latest.status === 'expired') {
        onStatusChange?.('payment-failed');
      }
    };
    const id = window.setInterval(() => {
      void poll();
    }, 5000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [status, handoff?.token, onHandoffUpdate, onStatusChange]);

  // Automatically return to the configured partner destination once payment status settles
  useEffect(() => {
    if (
      !resolvedReturnUrl ||
      redirectCancelled ||
      status === 'payment-pending'
    ) {
      return;
    }
    setRedirectCountdown(5);
    const interval = window.setInterval(() => {
      setRedirectCountdown((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          window.location.assign(resolvedReturnUrl);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [resolvedReturnUrl, redirectCancelled, status]);

  return (
    <div className="min-h-screen bg-[#F8F8FA] text-[#14161D] flex flex-col">
      <header className="bg-white border-b border-[#E6E7EE]">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className="cursor-pointer flex items-center whitespace-nowrap shrink-0"
            aria-label="Taskora Home"
          >
            <Logo size="md" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('contact')}
            className="text-xs font-medium text-[#525766] hover:text-[#14161D] cursor-pointer whitespace-nowrap shrink-0"
          >
            Need help?
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-lg bg-white border border-[#E6E7EE] rounded-2xl p-8 sm:p-10 space-y-6">
          {status === 'payment-success' && (
            <>
              <div className="w-12 h-12 rounded-2xl bg-[#F0FDF4] text-[#15803D] flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-medium text-[#15803D] mb-1.5">Step 2 of 2 · After payment</p>
                <h1 className="text-2xl font-bold tracking-tight text-[#14161D] mb-2">
                  Payment confirmed
                </h1>
                <p className="text-sm text-[#525766] leading-relaxed">
                  Thank you for subscribing to <strong>Taskora {plan.name}</strong>. Your access is delivered digitally
                  right away, and Razorpay sends a payment receipt to your registered email address.
                </p>
              </div>
            </>
          )}

          {status === 'payment-pending' && (
            <>
              <div className="w-12 h-12 rounded-2xl bg-[#FFFBEB] text-[#B45309] flex items-center justify-center">
                <Clock className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-medium text-[#B45309] mb-1.5">Step 2 of 2 · After payment</p>
                <h1 className="text-2xl font-bold tracking-tight text-[#14161D] mb-2">
                  Confirming your payment
                </h1>
                <p className="text-sm text-[#525766] leading-relaxed">
                  Your bank or UPI app is still finalizing this transaction. Please wait a few minutes and avoid making
                  a second payment. You will receive an email receipt as soon as confirmation completes.
                </p>
              </div>
            </>
          )}

          {status === 'payment-failed' && (
            <>
              <div className="w-12 h-12 rounded-2xl bg-[#FEF2F2] text-[#B91C1C] flex items-center justify-center">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-medium text-[#B91C1C] mb-1.5">Step 2 of 2 · After payment</p>
                <h1 className="text-2xl font-bold tracking-tight text-[#14161D] mb-2">
                  Payment not completed
                </h1>
                <p className="text-sm text-[#525766] leading-relaxed">
                  This payment was cancelled or could not go through. No subscription has been activated. If an amount
                  was deducted by your bank or UPI app, it is automatically returned within{' '}
                  <strong>5 to 7 business days</strong>.
                </p>
              </div>
            </>
          )}

          <div className="border-y border-[#E6E7EE] py-4 space-y-2 text-sm">
            <div className="flex items-center justify-between text-[#525766]">
              <span>Service</span>
              <span className="text-[#14161D] font-medium">Taskora (taskora.in)</span>
            </div>
            <div className="flex items-center justify-between text-[#525766]">
              <span>Option</span>
              <span className="text-[#14161D] font-medium">
                {plan.isHourly
                  ? `${plan.name}`
                  : `${plan.name} · ${plan.days} days`}
              </span>
            </div>
            <div className="flex items-center justify-between text-[#525766]">
              <span>Amount</span>
              <span className="font-mono tabular-nums text-[#14161D] font-semibold">
                ₹{handoff?.amountInr ?? plan.priceInr}.00
              </span>
            </div>
            {paidUntilMs && status === 'payment-success' && !plan.isHourly && (
              <div className="flex items-center justify-between text-[#525766]">
                <span>Valid until</span>
                <span className="text-[#15803D] font-medium">{format(paidUntilMs, 'd MMM yyyy')}</span>
              </div>
            )}
            {paymentRef && (
              <div className="flex items-center justify-between text-[#525766]">
                <span>Payment reference</span>
                <span className="font-mono text-xs text-[#14161D]">{paymentRef}</span>
              </div>
            )}
            <div className="flex items-center justify-between text-[#525766]">
              <span>Delivery</span>
              <span className="text-[#14161D]">Instant online access</span>
            </div>
          </div>

          {handoff && (
            <div className="bg-[#F8F8FA] border border-[#E6E7EE] rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#14161D]">Checkout handoff token</span>
                <span
                  className={`font-mono tabular-nums font-medium ${
                    status === 'payment-success'
                      ? 'text-[#15803D]'
                      : status === 'payment-failed'
                        ? 'text-[#B91C1C]'
                        : 'text-[#B45309]'
                  }`}
                >
                  {status === 'payment-success'
                    ? 'Confirmed'
                    : waitRemaining > 0
                      ? `Wait ${formatCountdown(waitRemaining)}`
                      : 'Window expired'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <code className="flex-1 text-[11px] font-mono bg-white border border-[#D4D6E0] rounded-lg px-2.5 py-2 text-[#14161D] truncate">
                  {handoff.token}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(handoff.token);
                    setCopiedToken(true);
                    window.setTimeout(() => setCopiedToken(false), 2000);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#14161D] bg-white border border-[#D4D6E0] hover:border-[#14161D] rounded-lg cursor-pointer shrink-0"
                >
                  {copiedToken ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedToken ? 'Copied' : 'Copy'}
                </button>
              </div>
              <p className="text-[11px] text-[#6E7485]">
                Status: {status === 'payment-success' ? 'Success' : status === 'payment-pending' ? 'Waiting (up to 5 minutes)' : 'Not completed'} · Amount: ₹{handoff.amountInr}.00
              </p>
              {resolvedReturnUrl && (
                <div className="pt-2 border-t border-[#E6E7EE] flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-[#525766]">
                    {status === 'payment-pending'
                      ? 'You can continue back once confirmed.'
                      : redirectCancelled
                        ? 'Auto-return paused.'
                        : `Returning automatically in ${redirectCountdown}s…`}
                  </span>
                  <div className="flex items-center gap-2">
                    {status !== 'payment-pending' && !redirectCancelled && (
                      <button
                        type="button"
                        onClick={() => setRedirectCancelled(true)}
                        className="text-[11px] text-[#6E7485] hover:text-[#14161D] underline underline-offset-2 cursor-pointer"
                      >
                        Stay here
                      </button>
                    )}
                    <a
                      href={resolvedReturnUrl}
                      className="inline-flex items-center px-3 py-1.5 text-xs font-medium text-white bg-[#5B3FF6] hover:bg-[#4A2FE0] rounded-lg transition-colors"
                    >
                      Continue back now
                    </a>
                  </div>
                </div>
              )}
            </div>
          )}

          {status === 'payment-success' && (
            <div className="bg-[#F8F8FA] border border-[#E6E7EE] rounded-xl p-4 space-y-3">
              <div>
                <p className="text-xs font-semibold text-[#14161D]">Need more time?</p>
                <p className="text-xs text-[#6E7485] mt-0.5">
                  Add extra days anytime — they stack directly onto your current expiry date.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onExtendPlan('extend15')}
                  className="py-2 px-3 text-xs font-medium text-[#14161D] bg-white border border-[#D4D6E0] hover:border-[#14161D] rounded-lg transition-colors cursor-pointer"
                >
                  ₹29 · +15 days
                </button>
                <button
                  type="button"
                  onClick={() => onExtendPlan('extend30')}
                  className="py-2 px-3 text-xs font-medium text-[#14161D] bg-white border border-[#D4D6E0] hover:border-[#14161D] rounded-lg transition-colors cursor-pointer"
                >
                  ₹50 · +30 days
                </button>
                <button
                  type="button"
                  onClick={() => onExtendPlan('tier59')}
                  className="py-2 px-3 text-xs font-medium text-[#14161D] bg-white border border-[#D4D6E0] hover:border-[#14161D] rounded-lg transition-colors cursor-pointer"
                >
                  ₹59 · +35 days
                </button>
                <button
                  type="button"
                  onClick={() => onExtendPlan('tier69')}
                  className="py-2 px-3 text-xs font-medium text-white bg-[#5B3FF6] hover:bg-[#4A2FE0] rounded-lg transition-colors cursor-pointer"
                >
                  ₹69 · +41 days
                </button>
              </div>
              <button
                type="button"
                onClick={() => onExtendPlan('custom', customAmountInr ?? 59)}
                className="w-full py-2 px-3 text-xs font-medium text-[#5B3FF6] bg-white border border-[#D8D0FF] hover:border-[#5B3FF6] rounded-lg transition-colors cursor-pointer"
              >
                Choose a custom amount (shows exact days)
              </button>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3">
            {status === 'payment-failed' ? (
              <button
                type="button"
                onClick={() => onNavigate('checkout')}
                className="flex-1 py-2.5 px-4 text-sm font-medium text-white bg-[#5B3FF6] hover:bg-[#4A2FE0] rounded-lg transition-colors cursor-pointer"
              >
                Try payment again
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenWorkspace}
                className="flex-1 py-2.5 px-4 text-sm font-medium text-white bg-[#14161D] hover:bg-[#262936] rounded-lg transition-colors cursor-pointer"
              >
                Open my workspace
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate('contact')}
              className="inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium text-[#14161D] bg-[#F2F2F6] hover:bg-[#E6E7EE] rounded-lg transition-colors cursor-pointer"
            >
              <Mail className="w-4 h-4" />
              Contact support
            </button>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3 text-xs text-[#6E7485]">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('payment-success')}
                className={`cursor-pointer ${status === 'payment-success' ? 'text-[#14161D] font-medium underline underline-offset-4' : 'hover:text-[#14161D]'}`}
              >
                Confirmed
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onNavigate('payment-pending')}
                className={`cursor-pointer ${status === 'payment-pending' ? 'text-[#14161D] font-medium underline underline-offset-4' : 'hover:text-[#14161D]'}`}
              >
                Processing
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onNavigate('payment-failed')}
                className={`cursor-pointer ${status === 'payment-failed' ? 'text-[#14161D] font-medium underline underline-offset-4' : 'hover:text-[#14161D]'}`}
              >
                Not completed
              </button>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('refunds')}
              className="hover:text-[#14161D] underline underline-offset-2 cursor-pointer"
            >
              Refund policy
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
