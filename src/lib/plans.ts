export type PlanId = 'starter' | 'pro';

export interface BillingPlan {
  id: PlanId;
  name: string;
  tagline: string;
  priceInr: number;
  intervalLabel: string;
  summary: string;
  features: string[];
  highlighted?: boolean;
}

export const BILLING_PLANS: BillingPlan[] = [
  {
    id: 'starter',
    name: 'Starter',
    tagline: 'For solo freelancers starting out',
    priceInr: 50,
    intervalLabel: 'per month',
    summary: 'Everything an independent worker needs to focus deeply, track hours, and bill accurately in INR.',
    features: [
      'Focus & break timer that stays accurate after refreshes',
      'Focus Debt ledger to finish every planned block',
      'Client projects with hourly rate & billable calculator',
      'Editable time history, filters & spreadsheet export',
      'Instant digital access after payment confirmation',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    tagline: 'For active consultants & studios',
    priceInr: 99,
    intervalLabel: 'per month',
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

export function getPlanById(id: PlanId | string | null | undefined): BillingPlan {
  return BILLING_PLANS.find((p) => p.id === id) ?? BILLING_PLANS[1];
}
