import { useEffect, useState, type FormEvent } from 'react';
import { format } from 'date-fns';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Loader2,
  Mail,
  X,
} from 'lucide-react';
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

function formatTimeWindow(hours: number): string {
  const start = new Date();
  start.setMinutes(0, 0, 0);
  if (start.getTime() < Date.now()) {
    start.setHours(start.getHours() + 1);
  }
  const end = new Date(start.getTime() + hours * 3_600_000);
  return `${format(start, 'h:mm a')} – ${format(end, 'h:mm a')}`;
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
  const [showPlanPicker, setShowPlanPicker] = useState(false);
  const [checkingConfirmation, setCheckingConfirmation] = useState(false);
  const [confirmationNote, setConfirmationNote] = useState('');
  const [confirmationTone, setConfirmationTone] = useState<'error' | 'success'>('error');

  const handleCheckConfirmation = async () => {
    if (checkingConfirmation || busyState !== 'idle') return;
    if (!activeHandoff?.token) {
      setConfirmationTone('error');
      setConfirmationNote('Open the payment window first, then check confirmation here.');
      return;
    }

    setCheckingConfirmation(true);
    setError('');
    try {
      const latest = await fetchHandoffStatus(activeHandoff.token);
      if (!latest) {
        setConfirmationTone('error');
        setConfirmationNote('Payment has not been confirmed yet. Wait a moment, then check again.');
        return;
      }

      setActiveHandoff(latest);
      if (latest.status === 'paid') {
        setConfirmationTone('success');
        setConfirmationNote('Payment confirmed. Opening your confirmation…');
        onPaymentResult('payment-success', latest.planId ?? plan.id, latest.paymentId ?? undefined, {
          orderId: latest.orderId,
          paymentId: latest.paymentId ?? undefined,
          amountInr: latest.amountInr,
          daysAdded: plan.isHourly ? undefined : plan.days,
          hoursAdded: latest.hours ?? (plan.isHourly ? effectiveHours : null),
          handoff: latest,
          returnUrl: buildSafeWorkerReturnUrl(latest, 'paid'),
        });
      } else if (latest.status === 'failed') {
        setConfirmationTone('error');
        setConfirmationNote('This payment was not completed. You can open the payment window to try again.');
      } else if (latest.status === 'expired' || latest.expired) {
        setConfirmationTone('error');
        setConfirmationNote('The 5-minute confirmation window has expired. Please start a new payment.');
      } else {
        setConfirmationTone('error');
        setConfirmationNote('Payment has not been confirmed yet. Wait a moment, then check again.');
      }
    } catch {
      setConfirmationTone('error');
      setConfirmationNote('Could not check confirmation right now. Wait a moment, then check again.');
    } finally {
      setCheckingConfirmation(false);
    }
  };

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

  const displayDate = format(new Date(), 'EEE, MMM d');
  const displaySlotOrDuration = plan.isHourly
    ? formatTimeWindow(plan.hours ?? effectiveHours)
    : plan.isExtension
      ? `+${plan.days} days`
      : `${plan.days} days`;

  return (
    <div className="min-h-screen bg-[#0B0912] text-white flex items-center justify-center p-4 sm:p-6 relative overflow-x-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgba(139,92,246,0.14),transparent_55%),radial-gradient(ellipse_at_bottom,rgba(247,37,133,0.08),transparent_55%)]"
      />

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="relative z-10 w-full max-w-[468px] bg-[#120F1B] border border-[#2A263A] rounded-[28px] p-6 sm:p-8 shadow-2xl shadow-black/60 space-y-6"
      >
        {/* Eyebrow + Close */}
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-2">
            <p className="text-[11px] font-semibold tracking-[0.2em] uppercase text-[#8B5CF6]">
              Confirm Booking
            </p>
            <h1 className="text-[26px] sm:text-[30px] font-semibold tracking-[-0.025em] leading-[1.12] text-white">
              Complete payment to confirm your booking.
            </h1>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            aria-label="Back to plans"
            className="mt-0.5 p-2 rounded-full text-[#8A8FA6] hover:text-white hover:bg-[#1E1A2D] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary Card */}
        <div className="bg-[#181624] border border-[#2A263A] rounded-[20px] px-5 divide-y divide-[#282438]">
          <div className="py-4 flex items-center justify-between gap-4">
            <span className="text-[11px] font-medium tracking-[0.14em] uppercase text-[#8A8FA6]">
              Date
            </span>
            <span className="text-[15px] font-semibold text-white">
              {displayDate}
            </span>
          </div>
          <div className="py-4 flex items-center justify-between gap-4">
            <span className="text-[11px] font-medium tracking-[0.14em] uppercase text-[#8A8FA6]">
              {plan.isHourly ? 'Time' : 'Duration'}
            </span>
            <span className="text-[15px] font-semibold text-white tabular-nums text-right">
              {displaySlotOrDuration}
            </span>
          </div>
          <div className="py-4 flex items-center justify-between gap-4">
            <span className="text-[11px] font-medium tracking-[0.14em] uppercase text-[#8A8FA6]">
              Amount
            </span>
            <span className="text-[22px] font-semibold text-[#F2D28B] tabular-nums leading-none">
              ₹{plan.priceInr}
            </span>
          </div>
        </div>

        {/* Compact Option Switcher Toggle */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="text-[#8A8FA6]">
              Taskora <span className="text-white font-medium">{plan.name}</span>
              {!plan.isHourly && (
                <span className="text-[#6E748C]"> · valid until {projectedExpiryLabel}</span>
              )}
            </span>
            <button
              type="button"
              disabled={busyState !== 'idle'}
              onClick={() => setShowPlanPicker((prev) => !prev)}
              className="inline-flex items-center gap-1 text-[#A78BFA] hover:text-white font-medium transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              {showPlanPicker ? 'Hide options' : 'Change'}
              {showPlanPicker ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>

          {showPlanPicker && (
            <div className="bg-[#181624] border border-[#2A263A] rounded-2xl p-4 space-y-3.5">
              {/* Defocus for Students (₹59 / hour) */}
              <div
                onClick={() => {
                  if (plan.id !== 'defocus' && busyState === 'idle') {
                    onChangePlan('defocus', undefined, effectiveHours);
                  }
                }}
                className={`p-3 rounded-xl border transition-colors ${
                  plan.id === 'defocus'
                    ? 'border-[#8B5CF6] bg-[#8B5CF6]/10'
                    : 'border-[#2A263A] bg-[#13101D] hover:border-[#413A59]'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-white">Defocus for Students</p>
                    <p className="text-[11px] text-[#8A8FA6]">
                      ₹{DEFOCUS_RATE_PER_HOUR_INR}/hr ({DEFOCUS_MIN_HOURS}–{DEFOCUS_MAX_HOURS} hrs)
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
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
                      className="w-16 px-2.5 py-1.5 text-xs font-mono tabular-nums text-white bg-[#0E0B16] border border-[#322D46] rounded-lg focus:border-[#8B5CF6] outline-none disabled:opacity-60"
                    />
                    <span className="text-xs font-semibold text-[#F2D28B] tabular-nums min-w-[44px] text-right">
                      ₹{defocusPrice}
                    </span>
                  </div>
                </div>
              </div>

              {/* 30-day plans */}
              <div className="grid grid-cols-2 gap-2">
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
                      className={`text-left px-3 py-2.5 rounded-xl border transition-colors cursor-pointer disabled:opacity-60 ${
                        active
                          ? 'border-[#8B5CF6] bg-[#8B5CF6]/10'
                          : 'border-[#2A263A] bg-[#13101D] hover:border-[#413A59]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-semibold text-white">{item.name}</span>
                        <span className="text-xs font-semibold text-[#F2D28B] tabular-nums">₹{item.priceInr}</span>
                      </div>
                      <p className="text-[11px] text-[#8A8FA6] mt-0.5">30 days</p>
                    </button>
                  );
                })}
              </div>

              {/* Extensions */}
              <div className="grid grid-cols-4 gap-2">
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
                      className={`text-center px-2 py-2 rounded-xl border transition-colors cursor-pointer disabled:opacity-60 ${
                        active
                          ? 'border-[#8B5CF6] bg-[#8B5CF6]/10'
                          : 'border-[#2A263A] bg-[#13101D] hover:border-[#413A59]'
                      }`}
                    >
                      <div className="text-xs font-semibold text-white tabular-nums">₹{item.priceInr}</div>
                      <p className="text-[10px] text-[#8A8FA6]">+{item.days}d</p>
                    </button>
                  );
                })}
              </div>

              {/* Custom amount */}
              <div
                onClick={() => {
                  if (plan.id !== 'custom' && busyState === 'idle') {
                    onChangePlan('custom', effectiveCustomAmount);
                  }
                }}
                className={`p-3 rounded-xl border transition-colors ${
                  plan.id === 'custom'
                    ? 'border-[#8B5CF6] bg-[#8B5CF6]/10'
                    : 'border-[#2A263A] bg-[#13101D] hover:border-[#413A59]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-white">Custom amount</p>
                    <p className="text-[11px] text-[#8A8FA6]">
                      ₹{CUSTOM_AMOUNT_MIN}–₹{CUSTOM_AMOUNT_MAX.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="relative">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-mono text-[#8A8FA6]">₹</span>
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
                        className="w-24 pl-6 pr-2 py-1.5 text-xs font-mono tabular-nums text-white bg-[#0E0B16] border border-[#322D46] rounded-lg focus:border-[#8B5CF6] outline-none disabled:opacity-60"
                      />
                    </div>
                    <span className="text-xs font-semibold text-[#4ADE80] tabular-nums min-w-[38px] text-right">
                      +{customDays}d
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Receipt details */}
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="checkout-name" className="block text-[11px] font-medium tracking-[0.06em] uppercase text-[#8A8FA6] mb-1.5">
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
                className="w-full px-3.5 py-2.5 text-sm text-white placeholder-[#5B5F75] bg-[#181624] border border-[#2A263A] rounded-xl focus:border-[#8B5CF6] outline-none disabled:opacity-60"
              />
            </div>

            <div>
              <label htmlFor="checkout-email" className="block text-[11px] font-medium tracking-[0.06em] uppercase text-[#8A8FA6] mb-1.5">
                Receipt email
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
                className="w-full px-3.5 py-2.5 text-sm text-white placeholder-[#5B5F75] bg-[#181624] border border-[#2A263A] rounded-xl focus:border-[#8B5CF6] outline-none disabled:opacity-60"
              />
            </div>
          </div>

          <label className="flex items-start gap-2.5 text-[11px] text-[#8A8FA6] leading-relaxed cursor-pointer">
            <input
              type="checkbox"
              checked={acceptedPolicies}
              disabled={busyState !== 'idle'}
              onChange={(e) => {
                setAcceptedPolicies(e.target.checked);
                setError('');
              }}
              className="w-3.5 h-3.5 mt-0.5 accent-[#F72585] rounded shrink-0 cursor-pointer"
            />
            <span>
              I agree to Taskora&apos;s{' '}
              <button
                type="button"
                onClick={() => onNavigate('terms')}
                className="text-[#C4B5FD] hover:text-white underline underline-offset-2 cursor-pointer"
              >
                Terms
              </button>
              ,{' '}
              <button
                type="button"
                onClick={() => onNavigate('privacy')}
                className="text-[#C4B5FD] hover:text-white underline underline-offset-2 cursor-pointer"
              >
                Privacy
              </button>
              ,{' '}
              <button
                type="button"
                onClick={() => onNavigate('delivery')}
                className="text-[#C4B5FD] hover:text-white underline underline-offset-2 cursor-pointer"
              >
                Delivery
              </button>
              , and{' '}
              <button
                type="button"
                onClick={() => onNavigate('refunds')}
                className="text-[#C4B5FD] hover:text-white underline underline-offset-2 cursor-pointer"
              >
                Refund Policy
              </button>
              .
            </span>
          </label>
        </div>

        {/* Hold & Confirmation Explainer */}
        <p className="text-[13px] text-[#9A9FB5] leading-relaxed">
          Your selected booking is held for 5 minutes. The secure payment window opens while this summary stays here. We confirm payment before issuing your confirmation token.
        </p>

        {/* Active Handoff Token Strip */}
        {activeHandoff && (
          <div className="bg-[#181624] border border-[#2A263A] rounded-2xl p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-[#8A8FA6] font-medium">Confirmation token</span>
              <span className="font-mono tabular-nums text-[#F2D28B]">
                Hold {formatCountdown(remainingSec)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <code className="flex-1 text-[11px] font-mono bg-[#0E0B16] border border-[#2A263A] rounded-lg px-2.5 py-1.5 text-white truncate">
                {activeHandoff.token}
              </code>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(activeHandoff.token);
                  setCopiedToken(true);
                  window.setTimeout(() => setCopiedToken(false), 2000);
                }}
                className="p-1.5 text-[#9A9FB5] hover:text-white bg-[#0E0B16] border border-[#322D46] rounded-lg cursor-pointer shrink-0"
                aria-label="Copy confirmation token"
              >
                {copiedToken ? <Check className="w-3.5 h-3.5 text-[#4ADE80]" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        )}

        {/* Gateway Pending Notice */}
        {gatewayPendingNotice && (
          <div className="bg-[#181624] border border-[#3B3054] rounded-2xl p-4 space-y-2">
            <p className="text-xs font-semibold text-white">Online checkout finalizing</p>
            <p className="text-xs text-[#9A9FB5] leading-relaxed">
              Payment for <strong>{plan.name} (₹{plan.priceInr})</strong> is completing final activation. To start right away, email{' '}
              <a
                href={`mailto:support@taskora.in?subject=${encodeURIComponent(`Taskora ${plan.name} Plan Activation`)}&body=${encodeURIComponent(`Name: ${name}\nEmail: ${email}\nPlan: ${plan.name} (Rs. ${plan.priceInr})`)}`}
                className="text-[#C4B5FD] underline underline-offset-2"
              >
                support@taskora.in
              </a>
              .
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onOpenWorkspace}
                className="text-xs font-medium text-white underline underline-offset-4 cursor-pointer"
              >
                Open workspace
              </button>
              <button
                type="button"
                onClick={() => onNavigate('payment-success')}
                className="text-xs font-medium text-[#C4B5FD] underline underline-offset-4 cursor-pointer"
              >
                View confirmation screen
              </button>
            </div>
          </div>
        )}

        {/* Inline Status / Validation Feedback */}
        {(error || confirmationNote) && (
          <p
            className={`text-[13px] leading-snug ${
              !error && confirmationTone === 'success' ? 'text-[#4ADE80]' : 'text-[#F08080]'
            }`}
          >
            {error || confirmationNote}
          </p>
        )}

        {/* Action Pills */}
        <div className="space-y-3 pt-0.5">
          <button
            type="submit"
            disabled={busyState !== 'idle'}
            className="w-full py-3.5 px-6 text-[15px] font-semibold text-white bg-[#F72585] hover:bg-[#E01E84] rounded-full transition-colors cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2"
          >
            {busyState !== 'idle' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : null}
            <span>
              {busyState === 'verifying'
                ? 'Confirming payment…'
                : busyState === 'starting'
                  ? 'Opening payment window…'
                  : 'Open payment window'}
            </span>
            {busyState === 'idle' && <ArrowRight className="w-4 h-4" />}
          </button>

          <button
            type="button"
            disabled={checkingConfirmation || busyState !== 'idle'}
            onClick={() => void handleCheckConfirmation()}
            className="w-full py-3.5 px-6 text-[15px] font-semibold text-white bg-[#1B1928] hover:bg-[#232033] border border-[#322D46] hover:border-[#4A4366] rounded-full transition-colors cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2"
          >
            {checkingConfirmation && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{checkingConfirmation ? 'Checking payment…' : 'Check payment confirmation'}</span>
          </button>
        </div>
      </form>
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
  const [checkingConfirmation, setCheckingConfirmation] = useState(false);
  const [confirmationNote, setConfirmationNote] = useState('');
  const [waitRemaining, setWaitRemaining] = useState<number>(() => {
    if (!handoff) return 0;
    if (handoff.status === 'paid') return 0;
    return Math.max(0, Math.ceil((handoff.expiresAtMs - Date.now()) / 1000));
  });

  const handleManualCheck = async () => {
    if (checkingConfirmation || !handoff?.token) return;
    setCheckingConfirmation(true);
    setConfirmationNote('');
    try {
      const latest = await fetchHandoffStatus(handoff.token);
      if (!latest) {
        setConfirmationNote('Payment has not been confirmed yet. Wait a moment, then check again.');
        return;
      }
      onHandoffUpdate?.(latest);
      if (latest.status === 'paid') {
        onStatusChange?.('payment-success');
      } else if (latest.status === 'failed' || latest.status === 'expired') {
        onStatusChange?.('payment-failed');
      } else {
        setConfirmationNote('Payment has not been confirmed yet. Wait a moment, then check again.');
      }
    } catch {
      setConfirmationNote('Could not check confirmation right now. Wait a moment, then check again.');
    } finally {
      setCheckingConfirmation(false);
    }
  };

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

  const statusEyebrow =
    status === 'payment-success'
      ? 'Payment Confirmed'
      : status === 'payment-pending'
        ? 'Confirming Payment'
        : 'Payment Not Completed';
  const statusEyebrowColor =
    status === 'payment-success'
      ? 'text-[#4ADE80]'
      : status === 'payment-pending'
        ? 'text-[#F2D28B]'
        : 'text-[#F08080]';

  const statusHeadline =
    status === 'payment-success'
      ? 'Your booking is confirmed.'
      : status === 'payment-pending'
        ? 'Waiting for payment confirmation.'
        : 'Payment was not completed.';

  return (
    <div className="min-h-screen bg-[#0B0912] text-white flex items-center justify-center p-4 sm:p-6 relative overflow-x-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgba(139,92,246,0.14),transparent_55%),radial-gradient(ellipse_at_bottom,rgba(247,37,133,0.08),transparent_55%)]"
      />

      <div className="relative z-10 w-full max-w-[468px] bg-[#120F1B] border border-[#2A263A] rounded-[28px] p-6 sm:p-8 shadow-2xl shadow-black/60 space-y-6">
        {/* Eyebrow + icon + close */}
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              {status === 'payment-success' && <CheckCircle2 className="w-4 h-4 text-[#4ADE80]" />}
              {status === 'payment-pending' && <Clock className="w-4 h-4 text-[#F2D28B]" />}
              {status === 'payment-failed' && <AlertCircle className="w-4 h-4 text-[#F08080]" />}
              <p className={`text-[11px] font-semibold tracking-[0.2em] uppercase ${statusEyebrowColor}`}>
                {statusEyebrow}
              </p>
            </div>
            <h1 className="text-[26px] sm:text-[30px] font-semibold tracking-[-0.025em] leading-[1.12] text-white">
              {statusHeadline}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            aria-label="Back to home"
            className="mt-0.5 p-2 rounded-full text-[#8A8FA6] hover:text-white hover:bg-[#1E1A2D] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary Card */}
        <div className="bg-[#181624] border border-[#2A263A] rounded-[20px] px-5 divide-y divide-[#282438]">
          <div className="py-4 flex items-center justify-between gap-4">
            <span className="text-[11px] font-medium tracking-[0.14em] uppercase text-[#8A8FA6]">
              Date
            </span>
            <span className="text-[15px] font-semibold text-white">
              {format(new Date(), 'EEE, MMM d')}
            </span>
          </div>
          <div className="py-4 flex items-center justify-between gap-4">
            <span className="text-[11px] font-medium tracking-[0.14em] uppercase text-[#8A8FA6]">
              {plan.isHourly ? 'Time' : 'Option'}
            </span>
            <span className="text-[15px] font-semibold text-white tabular-nums text-right">
              {plan.isHourly
                ? formatTimeWindow(plan.hours ?? defocusHours ?? 1)
                : `${plan.name} · ${plan.days} days`}
            </span>
          </div>
          <div className="py-4 flex items-center justify-between gap-4">
            <span className="text-[11px] font-medium tracking-[0.14em] uppercase text-[#8A8FA6]">
              Amount
            </span>
            <span className="text-[22px] font-semibold text-[#F2D28B] tabular-nums leading-none">
              ₹{handoff?.amountInr ?? plan.priceInr}
            </span>
          </div>
          {paidUntilMs && status === 'payment-success' && !plan.isHourly && (
            <div className="py-3.5 flex items-center justify-between gap-4">
              <span className="text-[11px] font-medium tracking-[0.14em] uppercase text-[#8A8FA6]">
                Valid until
              </span>
              <span className="text-sm font-semibold text-[#4ADE80]">
                {format(paidUntilMs, 'd MMM yyyy')}
              </span>
            </div>
          )}
          {paymentRef && (
            <div className="py-3.5 flex items-center justify-between gap-4">
              <span className="text-[11px] font-medium tracking-[0.14em] uppercase text-[#8A8FA6]">
                Reference
              </span>
              <span className="text-xs font-mono text-white truncate max-w-[200px]">
                {paymentRef}
              </span>
            </div>
          )}
        </div>

        {/* Status explainer */}
        <p className="text-[13px] text-[#9A9FB5] leading-relaxed">
          {status === 'payment-success' && (
            <>
              Thank you for choosing <span className="text-white font-medium">Taskora {plan.name}</span>. Your access is active right away and your receipt is sent to your email.
            </>
          )}
          {status === 'payment-pending' && (
            <>
              Your bank or UPI app is still finalizing this transaction. Please hold for up to 5 minutes and avoid paying twice.
            </>
          )}
          {status === 'payment-failed' && (
            <>
              This payment was cancelled or could not go through. No access has been activated. Any deducted amount is returned within <span className="text-white font-medium">5 to 7 business days</span>.
            </>
          )}
        </p>

        {/* Handoff Token Strip */}
        {handoff && (
          <div className="bg-[#181624] border border-[#2A263A] rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-[#8A8FA6] font-medium">Confirmation token</span>
              <span
                className={`font-mono tabular-nums font-medium ${
                  status === 'payment-success'
                    ? 'text-[#4ADE80]'
                    : status === 'payment-failed'
                      ? 'text-[#F08080]'
                      : 'text-[#F2D28B]'
                }`}
              >
                {status === 'payment-success'
                  ? 'Confirmed'
                  : waitRemaining > 0
                    ? `Hold ${formatCountdown(waitRemaining)}`
                    : 'Window expired'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <code className="flex-1 text-[11px] font-mono bg-[#0E0B16] border border-[#2A263A] rounded-lg px-2.5 py-2 text-white truncate">
                {handoff.token}
              </code>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(handoff.token);
                  setCopiedToken(true);
                  window.setTimeout(() => setCopiedToken(false), 2000);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-[#0E0B16] border border-[#322D46] hover:border-[#4A4366] rounded-lg cursor-pointer shrink-0"
              >
                {copiedToken ? <Check className="w-3.5 h-3.5 text-[#4ADE80]" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedToken ? 'Copied' : 'Copy'}
              </button>
            </div>
            {resolvedReturnUrl && (
              <div className="pt-2 border-t border-[#282438] flex items-center justify-between gap-2 text-[11px]">
                <span className="text-[#8A8FA6]">
                  {status === 'payment-pending'
                    ? 'Auto-return starts once confirmed.'
                    : redirectCancelled
                      ? 'Auto-return paused.'
                      : `Returning in ${redirectCountdown}s…`}
                </span>
                {status !== 'payment-pending' && !redirectCancelled && (
                  <button
                    type="button"
                    onClick={() => setRedirectCancelled(true)}
                    className="text-[#C4B5FD] hover:text-white underline underline-offset-2 cursor-pointer"
                  >
                    Stay here
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Inline check feedback */}
        {confirmationNote && (
          <p className="text-[13px] text-[#F08080] leading-snug">{confirmationNote}</p>
        )}

        {/* Action Pills */}
        <div className="space-y-3">
          {resolvedReturnUrl && status !== 'payment-pending' ? (
            <a
              href={resolvedReturnUrl}
              className="w-full py-3.5 px-6 text-[15px] font-semibold text-white bg-[#F72585] hover:bg-[#E01E84] rounded-full transition-colors inline-flex items-center justify-center gap-2"
            >
              <span>Continue back now</span>
              <ArrowRight className="w-4 h-4" />
            </a>
          ) : status === 'payment-failed' ? (
            <button
              type="button"
              onClick={() => onNavigate('checkout')}
              className="w-full py-3.5 px-6 text-[15px] font-semibold text-white bg-[#F72585] hover:bg-[#E01E84] rounded-full transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
            >
              <span>Try payment again</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenWorkspace}
              className="w-full py-3.5 px-6 text-[15px] font-semibold text-white bg-[#F72585] hover:bg-[#E01E84] rounded-full transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
            >
              <span>Open my workspace</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}

          {status === 'payment-pending' && handoff ? (
            <button
              type="button"
              disabled={checkingConfirmation}
              onClick={() => void handleManualCheck()}
              className="w-full py-3.5 px-6 text-[15px] font-semibold text-white bg-[#1B1928] hover:bg-[#232033] border border-[#322D46] hover:border-[#4A4366] rounded-full transition-colors cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2"
            >
              {checkingConfirmation && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{checkingConfirmation ? 'Checking payment…' : 'Check payment confirmation'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={status === 'payment-success' ? onOpenWorkspace : () => onNavigate('contact')}
              className="w-full py-3.5 px-6 text-[15px] font-semibold text-white bg-[#1B1928] hover:bg-[#232033] border border-[#322D46] hover:border-[#4A4366] rounded-full transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
            >
              {status === 'payment-success' ? (
                <span>Open my workspace</span>
              ) : (
                <>
                  <Mail className="w-4 h-4" />
                  <span>Contact support</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Optional quick extensions on success */}
        {status === 'payment-success' && (
          <div className="pt-2 border-t border-[#282438] space-y-2.5">
            <p className="text-[11px] font-medium tracking-[0.12em] uppercase text-[#8A8FA6]">
              Add more days anytime
            </p>
            <div className="grid grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => onExtendPlan('extend15')}
                className="py-2 px-2 text-xs font-medium text-white bg-[#181624] border border-[#2A263A] hover:border-[#4A4366] rounded-xl transition-colors cursor-pointer tabular-nums"
              >
                ₹29 · +15d
              </button>
              <button
                type="button"
                onClick={() => onExtendPlan('extend30')}
                className="py-2 px-2 text-xs font-medium text-white bg-[#181624] border border-[#2A263A] hover:border-[#4A4366] rounded-xl transition-colors cursor-pointer tabular-nums"
              >
                ₹50 · +30d
              </button>
              <button
                type="button"
                onClick={() => onExtendPlan('tier59')}
                className="py-2 px-2 text-xs font-medium text-white bg-[#181624] border border-[#2A263A] hover:border-[#4A4366] rounded-xl transition-colors cursor-pointer tabular-nums"
              >
                ₹59 · +35d
              </button>
              <button
                type="button"
                onClick={() => onExtendPlan('tier69')}
                className="py-2 px-2 text-xs font-medium text-[#F2D28B] bg-[#181624] border border-[#3B3054] hover:border-[#8B5CF6] rounded-xl transition-colors cursor-pointer tabular-nums"
              >
                ₹69 · +41d
              </button>
            </div>
          </div>
        )}

        {/* Footer links */}
        <div className="pt-1 flex items-center justify-between gap-3 text-[11px] text-[#6E748C]">
          <button
            type="button"
            onClick={() => onNavigate('contact')}
            className="hover:text-white cursor-pointer"
          >
            Need help?
          </button>
          <button
            type="button"
            onClick={() => onNavigate('refunds')}
            className="hover:text-white underline underline-offset-2 cursor-pointer"
          >
            Refund policy
          </button>
        </div>
      </div>
    </div>
  );
}
