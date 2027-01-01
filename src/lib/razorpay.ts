import type { PlanId } from './plans';

export interface RazorpaySuccessResponse {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

export interface RazorpayFailureResponse {
  error?: {
    code?: string;
    description?: string;
    source?: string;
    step?: string;
    reason?: string;
    metadata?: {
      order_id?: string;
      payment_id?: string;
    };
  };
}

export interface RazorpayCheckoutOptions {
  key: string;
  amount: number;
  currency: 'INR';
  name: string;
  description?: string;
  image?: string;
  order_id: string;
  prefill?: {
    name?: string;
    email?: string;
  };
  notes?: Record<string, string>;
  config?: {
    display?: {
      blocks?: Record<
        string,
        {
          name?: string;
          instruments: Array<{
            method: 'upi';
            flows?: Array<'collect' | 'intent' | 'qr'>;
          }>;
        }
      >;
      sequence?: string[];
      preferences?: {
        show_default_blocks?: boolean;
      };
    };
  };
  theme?: {
    color?: string;
  };
  modal?: {
    ondismiss?: () => void;
    escape?: boolean;
    backdropclose?: boolean;
  };
  handler: (response: RazorpaySuccessResponse) => void;
}

interface RazorpayInstance {
  open: () => void;
  on: (event: 'payment.failed', handler: (response: RazorpayFailureResponse) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayCheckoutOptions) => RazorpayInstance;
  }
}

export interface PaymentConfigResponse {
  configured: boolean;
  keyId: string | null;
  currency: 'INR';
  handoffWaitSeconds?: number;
  workerReturnUrl?: string;
}

export interface HandoffTokenState {
  valid: boolean;
  token: string;
  success: boolean;
  status: 'pending' | 'paid' | 'failed' | 'expired' | 'invalid';
  orderId: string;
  paymentId: string | null;
  planId: PlanId;
  amountInr: number;
  amountPaise: number;
  currency: 'INR';
  days: number;
  hours: number | null;
  waitTimeSeconds: number;
  remainingSeconds: number;
  expired: boolean;
  createdAt: string;
  expiresAt: string;
  expiresAtMs: number;
}

export interface CreateOrderResponse {
  orderId: string;
  amount: number;
  currency: 'INR';
  keyId: string;
  plan: {
    id: PlanId;
    name: string;
    priceInr: number;
    days: number;
    hours?: number | null;
    description: string;
  };
  handoff?: HandoffTokenState;
}

export interface VerifyPaymentResponse {
  verified: boolean;
  status: 'paid' | 'pending' | 'failed';
  paymentId?: string;
  orderId?: string;
  planId?: PlanId;
  amountInr?: number;
  daysAdded?: number;
  hoursAdded?: number | null;
  handoff?: HandoffTokenState;
  returnUrl?: string;
  error?: string;
}

const CHECKOUT_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';
let scriptPromise: Promise<boolean> | null = null;

export function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${CHECKOUT_SCRIPT_URL}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)), { once: true });
      existing.addEventListener('error', () => {
        scriptPromise = null;
        resolve(false);
      }, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = CHECKOUT_SCRIPT_URL;
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => {
      scriptPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });

  return scriptPromise;
}

export async function fetchPaymentConfig(): Promise<PaymentConfigResponse> {
  const res = await fetch('/api/payments/config', { method: 'GET' });
  if (!res.ok) {
    return { configured: false, keyId: null, currency: 'INR' };
  }
  return (await res.json()) as PaymentConfigResponse;
}

export async function createRazorpayOrder(input: {
  planId: PlanId;
  name: string;
  email: string;
  customAmountInr?: number;
  hours?: number;
}): Promise<{ ok: true; data: CreateOrderResponse } | { ok: false; code?: string; error: string }> {
  const res = await fetch('/api/payments/create-order', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });

  let payload: Record<string, unknown> = {};
  try {
    payload = (await res.json()) as Record<string, unknown>;
  } catch {
    payload = {};
  }

  if (!res.ok) {
    return {
      ok: false,
      code: typeof payload.code === 'string' ? payload.code : undefined,
      error:
        typeof payload.error === 'string'
          ? payload.error
          : 'Unable to start the payment screen right now. Please try again.',
    };
  }

  return { ok: true, data: payload as unknown as CreateOrderResponse };
}

export async function verifyRazorpayPayment(input: {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
  planId: PlanId;
}): Promise<VerifyPaymentResponse> {
  const res = await fetch('/api/payments/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });

  let payload: VerifyPaymentResponse = {
    verified: false,
    status: 'failed',
    error: 'We could not confirm this payment right now. Please contact support@taskora.in.',
  };

  try {
    payload = (await res.json()) as VerifyPaymentResponse;
  } catch {
    // keep default error payload
  }

  return payload;
}

export async function fetchHandoffStatus(token: string): Promise<HandoffTokenState | null> {
  if (!token) return null;
  try {
    const res = await fetch(`/api/v1/handoff/${encodeURIComponent(token)}`, { method: 'GET' });
    if (!res.ok) return null;
    return (await res.json()) as HandoffTokenState;
  } catch {
    return null;
  }
}

export function openRazorpayCheckout(
  options: RazorpayCheckoutOptions,
  onFailed: (response: RazorpayFailureResponse) => void,
): boolean {
  if (!window.Razorpay) return false;
  const rzp = new window.Razorpay(options);
  rzp.on('payment.failed', onFailed);
  rzp.open();
  return true;
}
