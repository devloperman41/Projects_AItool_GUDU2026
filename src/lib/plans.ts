export type BasePlanId = 'starter' | 'pro';
export type ExtensionPlanId = 'extend15' | 'extend30' | 'tier59' | 'tier69' | 'custom';
export type DefocusPlanId = 'defocus';
export type PlanId = BasePlanId | ExtensionPlanId | DefocusPlanId;

export const CUSTOM_AMOUNT_MIN = 10;
export const CUSTOM_AMOUNT_MAX = 10000;

export const DEFOCUS_RATE_PER_HOUR_INR = 59;
export const DEFOCUS_MIN_HOURS = 1;
export const DEFOCUS_MAX_HOURS = 24;

export function calculateDefocusPriceInr(hours: number): number {
  const safe = Number.isFinite(hours) ? Math.round(hours) : DEFOCUS_MIN_HOURS;
  const clamped = Math.min(DEFOCUS_MAX_HOURS, Math.max(DEFOCUS_MIN_HOURS, safe));
  return clamped * DEFOCUS_RATE_PER_HOUR_INR;
}

export function clampDefocusHours(hours: number): number {
  if (!Number.isFinite(hours)) return DEFOCUS_MIN_HOURS;
  return Math.min(DEFOCUS_MAX_HOURS, Math.max(DEFOCUS_MIN_HOURS, Math.round(hours)));
}

export function calculateDaysForCustomAmount(amountInr: number): number {
  const safe = Number.isFinite(amountInr) ? Math.round(amountInr) : CUSTOM_AMOUNT_MIN;
  const clamped = Math.min(CUSTOM_AMOUNT_MAX, Math.max(CUSTOM_AMOUNT_MIN, safe));
  return Math.max(1, Math.round((clamped * 30) / 50));
}

export function clampCustomAmount(amountInr: number): number {
  if (!Number.isFinite(amountInr)) return 59;
  return Math.min(CUSTOM_AMOUNT_MAX, Math.max(CUSTOM_AMOUNT_MIN, Math.round(amountInr)));
}

export interface BillingPlan {
  id: PlanId;
  name: string;
  tagline: string;
  priceInr: number;
  days: number;
  hours?: number;
  intervalLabel: string;
  summary: string;
  features: string[];
  highlighted?: boolean;
  isExtension?: boolean;
  isHourly?: boolean;
}

export const BILLING_PLANS: BillingPlan[] = [
  {
    id: 'starter',
    name: 'Starter',
    tagline: 'For solo freelancers starting out',
    priceInr: 50,
    days: 30,
    intervalLabel: 'for 30 days',
    summary: 'Everything an independent worker needs to focus deeply, track hours, and bill accurately in INR.',
    features: [
      'Focus & break timer that stays accurate after refreshes',
      'Focus Debt ledger to finish every planned block',
      'Client projects with hourly rate & billable calculator',
      'Editable time history, filters & spreadsheet export',
      'Instant digital access for 30 days after payment',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    tagline: 'For active consultants & studios',
    priceInr: 99,
    days: 30,
    intervalLabel: 'for 30 days',
    summary: 'Full productivity and earnings workspace with extended insights and priority email support.',
    features: [
      'Everything in Starter synced across your devices',
      'Extended 90-day client earnings & Focus Debt reports',
      'Multi-currency billing (INR, USD, EUR, GBP & more)',
      'Priority support at support@taskora.in',
      '7-day refund eligibility under our refund policy',
    ],
    highlighted: true,
  },
];

export const EXTENSION_PLANS: BillingPlan[] = [
  {
    id: 'extend15',
    name: '+15 more days',
    tagline: 'Quick top-up extension',
    priceInr: 29,
    days: 15,
    intervalLabel: 'adds 15 days',
    summary: 'Adds 15 extra days right on top of your current expiry date so your workspace stays uninterrupted.',
    features: [
      'Stacks directly onto your remaining days',
      'Keeps all projects, time logs, and settings intact',
      'Instant activation after payment confirmation',
    ],
    isExtension: true,
  },
  {
    id: 'extend30',
    name: '+30 more days',
    tagline: 'Standard month extension',
    priceInr: 50,
    days: 30,
    intervalLabel: 'adds 30 days',
    summary: 'Adds a full 30 extra days right on top of your current expiry date with one simple payment.',
    features: [
      'Stacks directly onto your remaining days',
      'Matches the Starter daily rate',
      'Instant activation after payment confirmation',
    ],
    isExtension: true,
  },
  {
    id: 'tier59',
    name: '+35 more days',
    tagline: 'Value ₹59 pack',
    priceInr: 59,
    days: 35,
    intervalLabel: 'adds 35 days',
    summary: 'Adds 35 extra days right on top of your current expiry date for ₹59.',
    features: [
      'Stacks directly onto your remaining days',
      'Over five full weeks of uninterrupted access',
      'Instant activation after payment confirmation',
    ],
    isExtension: true,
  },
  {
    id: 'tier69',
    name: '+41 more days',
    tagline: 'Extended ₹69 pack',
    priceInr: 69,
    days: 41,
    intervalLabel: 'adds 41 days',
    summary: 'Adds 41 extra days right on top of your current expiry date for ₹69.',
    features: [
      'Stacks directly onto your remaining days',
      'Nearly six full weeks of access in one payment',
      'Instant activation after payment confirmation',
    ],
    highlighted: true,
    isExtension: true,
  },
];

export const CUSTOM_PLAN_META: BillingPlan = {
  id: 'custom',
  name: 'Custom amount',
  tagline: 'Choose any amount from ₹10 to ₹10,000',
  priceInr: 59,
  days: calculateDaysForCustomAmount(59),
  intervalLabel: 'custom days',
  summary: 'Pick your exact INR amount and we calculate your days automatically (₹50 = 30 days).',
  features: [
    'Instant calculation of days for any amount',
    'Stacks directly onto your current expiry date',
    'Single secure Razorpay payment',
  ],
  isExtension: true,
};

export const DEFOCUS_PLAN_META: BillingPlan = {
  id: 'defocus',
  name: 'Defocus for Students',
  tagline: 'Distraction-free deep focus pass',
  priceInr: DEFOCUS_RATE_PER_HOUR_INR,
  days: 0,
  hours: 1,
  intervalLabel: 'per hour',
  summary: 'Book calm, distraction-free study hours at ₹59 per hour with a gentle mindfulness pause if you try to quit early.',
  features: [
    'Blocks distracting sites during your study session',
    'Mindful early-exit pause: answer one honest prompt before stopping',
    'No ads and private study stats that stay on your device',
    'Instant session handoff token with a 5-minute confirmation window',
  ],
  isHourly: true,
};

export const ALL_CHECKOUT_OPTIONS: BillingPlan[] = [
  ...BILLING_PLANS,
  ...EXTENSION_PLANS,
  CUSTOM_PLAN_META,
  DEFOCUS_PLAN_META,
];

export function isExtensionPlan(id: PlanId | string | null | undefined): id is ExtensionPlanId {
  return (
    id === 'extend15' ||
    id === 'extend30' ||
    id === 'tier59' ||
    id === 'tier69' ||
    id === 'custom'
  );
}

export function getPlanById(
  id: PlanId | string | null | undefined,
  customAmountInr?: number,
  defocusHours?: number,
): BillingPlan {
  if (id === 'defocus') {
    const hours = clampDefocusHours(defocusHours ?? 1);
    const priceInr = calculateDefocusPriceInr(hours);
    return {
      ...DEFOCUS_PLAN_META,
      name: `Defocus for Students (${hours} ${hours === 1 ? 'hr' : 'hrs'})`,
      priceInr,
      hours,
      intervalLabel: `for ${hours} ${hours === 1 ? 'hour' : 'hours'}`,
      summary: `Calm, distraction-free deep focus pass for ${hours} ${hours === 1 ? 'hour' : 'hours'} at ₹${DEFOCUS_RATE_PER_HOUR_INR}/hr.`,
    };
  }
  if (id === 'custom') {
    const amount = clampCustomAmount(customAmountInr ?? CUSTOM_PLAN_META.priceInr);
    const days = calculateDaysForCustomAmount(amount);
    return {
      ...CUSTOM_PLAN_META,
      name: `Custom (₹${amount})`,
      priceInr: amount,
      days,
      intervalLabel: `adds ${days} ${days === 1 ? 'day' : 'days'}`,
      summary: `Adds ${days} ${days === 1 ? 'day' : 'days'} right on top of your current expiry date for ₹${amount}.`,
    };
  }
  return ALL_CHECKOUT_OPTIONS.find((p) => p.id === id) ?? BILLING_PLANS[1];
}
