import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  createPaymentsApiV1Router,
  type ApiOrderRecord,
  type ApiPlanId,
  type HandoffPublicPayload,
  type HandoffRecord,
  type HandoffStatus,
} from './server/apiV1.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type PlanId = ApiPlanId;

const CUSTOM_AMOUNT_MIN = 10;
const CUSTOM_AMOUNT_MAX = 10000;

const DEFOCUS_RATE_PER_HOUR_INR = 59;
const DEFOCUS_MIN_HOURS = 1;
const DEFOCUS_MAX_HOURS = 24;

const HANDOFF_WAIT_SECONDS = 300;
const HANDOFF_WAIT_MS = HANDOFF_WAIT_SECONDS * 1000;
const HANDOFF_TOKEN_PATTERN = /^hnd_([A-Za-z0-9_-]{10,400})\.([A-Za-z0-9_-]{43})$/;
const EPHEMERAL_HANDOFF_SECRET = crypto.randomBytes(32).toString('hex');

const DEFAULT_WORKER_RETURN_URL = 'https://paymine456.watchbinge59.workers.dev/';
const ALLOWED_WORKER_HOSTS = new Set(['paymine456.watchbinge59.workers.dev']);

function isPrivateOrLocalHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '169.254.169.254' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  if (/^10\./.test(lower) || /^192\.168\./.test(lower) || /^172\.(1[6-9]|2\d|3[01])\./.test(lower)) {
    return true;
  }
  return false;
}

function getSafeWorkerCallbackUrl(): string {
  const raw = (process.env.TASKORA_WORKER_CALLBACK_URL || DEFAULT_WORKER_RETURN_URL).trim();
  const extraAllowed = (process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((item) => {
      try {
        return new URL(item.trim()).hostname.toLowerCase();
      } catch {
        return '';
      }
    })
    .filter(Boolean);
  const allowedHosts = new Set([...ALLOWED_WORKER_HOSTS, ...extraAllowed]);
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return DEFAULT_WORKER_RETURN_URL;
    if (isPrivateOrLocalHostname(parsed.hostname)) return DEFAULT_WORKER_RETURN_URL;
    if (!allowedHosts.has(parsed.hostname.toLowerCase())) return DEFAULT_WORKER_RETURN_URL;
    return parsed.toString();
  } catch {
    return DEFAULT_WORKER_RETURN_URL;
  }
}

function getHandoffSigningSecret(): string {
  return (
    process.env.TASKORA_HANDOFF_SECRET ||
    process.env.TASKORA_API_KEY ||
    EPHEMERAL_HANDOFF_SECRET
  ).trim();
}

function calculateDaysForCustomAmount(amountInr: number): number {
  return Math.max(1, Math.round((amountInr * 30) / 50));
}

function calculateDefocusPriceInr(hours: number): number {
  return hours * DEFOCUS_RATE_PER_HOUR_INR;
}

interface PlanConfig {
  id: Exclude<PlanId, 'custom' | 'defocus'>;
  name: string;
  priceInr: number;
  amountPaise: number;
  days: number;
  description: string;
}

type PendingOrderRecord = ApiOrderRecord;

const PLAN_CATALOG: Record<Exclude<PlanId, 'custom' | 'defocus'>, PlanConfig> = {
  starter: {
    id: 'starter',
    name: 'Starter',
    priceInr: 50,
    amountPaise: 5000,
    days: 30,
    description: 'Taskora Starter — 30 Days Access',
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    priceInr: 99,
    amountPaise: 9900,
    days: 30,
    description: 'Taskora Pro — 30 Days Access',
  },
  extend15: {
    id: 'extend15',
    name: '+15 more days',
    priceInr: 29,
    amountPaise: 2900,
    days: 15,
    description: 'Taskora Extension — Add 15 More Days',
  },
  extend30: {
    id: 'extend30',
    name: '+30 more days',
    priceInr: 50,
    amountPaise: 5000,
    days: 30,
    description: 'Taskora Extension — Add 30 More Days',
  },
  tier59: {
    id: 'tier59',
    name: '+35 more days',
    priceInr: 59,
    amountPaise: 5900,
    days: 35,
    description: 'Taskora Extension — ₹59 (35 Days)',
  },
  tier69: {
    id: 'tier69',
    name: '+41 more days',
    priceInr: 69,
    amountPaise: 6900,
    days: 41,
    description: 'Taskora Extension — ₹69 (41 Days)',
  },
};

const ORDER_ID_PATTERN = /^order_[A-Za-z0-9]{6,32}$/;
const PAYMENT_ID_PATTERN = /^pay_[A-Za-z0-9]{6,32}$/;
const SIGNATURE_HEX_PATTERN = /^[a-f0-9]{64}$/i;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const RAZORPAY_API_BASE = 'https://api.razorpay.com/v1';

// Keep a bounded in-memory ledger of recently created orders and handoff tokens
const MAX_TRACKED_ORDERS = 2000;
const ORDER_TTL_MS = 24 * 60 * 60 * 1000;
const pendingOrders = new Map<string, PendingOrderRecord>();
const handoffRecords = new Map<string, HandoffRecord>();
const orderToHandoffToken = new Map<string, string>();

interface HandoffTokenClaims {
  orderId: string;
  planId: PlanId;
  amountPaise: number;
  amountInr: number;
  days: number;
  hours?: number;
  createdAtMs: number;
  expiresAtMs: number;
}

function signHandoffToken(claims: HandoffTokenClaims): string {
  const encoded = Buffer.from(
    JSON.stringify({
      o: claims.orderId,
      p: claims.planId,
      a: claims.amountPaise,
      d: claims.days,
      h: claims.hours ?? 0,
      c: claims.createdAtMs,
      e: claims.expiresAtMs,
    }),
    'utf8',
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getHandoffSigningSecret())
    .update(encoded, 'utf8')
    .digest('base64url');
  return `hnd_${encoded}.${sig}`;
}

function verifyHandoffToken(rawToken: string): HandoffTokenClaims | null {
  const match = HANDOFF_TOKEN_PATTERN.exec(rawToken);
  if (!match) return null;
  const [, encoded, providedSig] = match;
  const expectedSig = crypto
    .createHmac('sha256', getHandoffSigningSecret())
    .update(encoded, 'utf8')
    .digest('base64url');
  const a = Buffer.from(expectedSig, 'utf8');
  const b = Buffer.from(providedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      o?: unknown;
      p?: unknown;
      a?: unknown;
      d?: unknown;
      h?: unknown;
      c?: unknown;
      e?: unknown;
    };
    const orderId = typeof parsed.o === 'string' && ORDER_ID_PATTERN.test(parsed.o) ? parsed.o : '';
    const planId = parsePlanId(parsed.p);
    const amountPaise = Number(parsed.a);
    const days = Number(parsed.d);
    const hours = Number(parsed.h);
    const createdAtMs = Number(parsed.c);
    const expiresAtMs = Number(parsed.e);
    if (
      !orderId ||
      !planId ||
      !Number.isInteger(amountPaise) ||
      amountPaise < 100 ||
      !Number.isFinite(days) ||
      days < 0 ||
      !Number.isFinite(createdAtMs) ||
      !Number.isFinite(expiresAtMs) ||
      expiresAtMs <= createdAtMs
    ) {
      return null;
    }
    return {
      orderId,
      planId,
      amountPaise,
      amountInr: Math.round(amountPaise / 100),
      days,
      hours: hours > 0 ? hours : undefined,
      createdAtMs,
      expiresAtMs,
    };
  } catch {
    return null;
  }
}

function buildHandoffResponse(record: HandoffRecord): HandoffPublicPayload {
  const now = Date.now();
  const expired = record.status !== 'paid' && now >= record.expiresAtMs;
  const effectiveStatus: HandoffStatus = expired ? 'expired' : record.status;
  const remainingSeconds =
    effectiveStatus === 'paid' || expired
      ? 0
      : Math.max(0, Math.ceil((record.expiresAtMs - now) / 1000));
  return {
    valid: true,
    token: record.token,
    success: effectiveStatus === 'paid',
    status: effectiveStatus,
    orderId: record.orderId,
    paymentId: record.paymentId ?? null,
    planId: record.planId,
    amountInr: record.amountInr,
    amountPaise: record.amountPaise,
    currency: 'INR',
    days: record.days,
    hours: record.hours ?? null,
    waitTimeSeconds: HANDOFF_WAIT_SECONDS,
    remainingSeconds,
    expired,
    createdAt: new Date(record.createdAtMs).toISOString(),
    expiresAt: new Date(record.expiresAtMs).toISOString(),
    expiresAtMs: record.expiresAtMs,
  };
}

function updateHandoffForOrder(orderId: string, status: HandoffStatus, paymentId?: string): HandoffRecord | null {
  const token = orderToHandoffToken.get(orderId);
  if (!token) return null;
  const rec = handoffRecords.get(token);
  if (!rec) return null;
  if (rec.status !== 'paid' || status === 'paid') {
    rec.status = status;
  }
  if (paymentId) {
    rec.paymentId = paymentId;
  }
  return rec;
}

function buildWorkerReturnUrl(payload: HandoffPublicPayload): string {
  const target = new URL(getSafeWorkerCallbackUrl());
  target.searchParams.set('token', payload.token);
  target.searchParams.set('status', payload.status);
  target.searchParams.set('success', String(payload.success));
  target.searchParams.set('amountInr', String(payload.amountInr));
  target.searchParams.set('orderId', payload.orderId);
  if (payload.paymentId) {
    target.searchParams.set('paymentId', payload.paymentId);
  }
  if (payload.hours !== null) {
    target.searchParams.set('hours', String(payload.hours));
  }
  return target.toString();
}

async function notifyWorkerCallback(record: HandoffRecord): Promise<boolean> {
  const callbackUrl = getSafeWorkerCallbackUrl();
  const payload = buildHandoffResponse(record);
  const body = JSON.stringify({
    event: payload.status === 'paid' ? 'payment.succeeded' : `payment.${payload.status}`,
    ...payload,
  });
  const signature = crypto
    .createHmac('sha256', getHandoffSigningSecret())
    .update(body, 'utf8')
    .digest('hex');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(callbackUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Taskora-Signature': signature,
      },
      body,
      signal: controller.signal,
    });
    return res.ok;
  } catch (err) {
    console.warn('Worker handoff callback failed:', err instanceof Error ? err.message : 'unknown');
    return false;
  } finally {
    clearTimeout(timer);
  }
}

// Simple per-IP sliding window rate limiter for payment routes
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_REQUESTS = 20;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function getRazorpayCredentials(): { keyId: string; keySecret: string; webhookSecret: string } {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  return { keyId, keySecret, webhookSecret };
}

function isRazorpayConfigured(): boolean {
  const { keyId, keySecret } = getRazorpayCredentials();
  return Boolean(keyId && keySecret);
}

function basicAuthHeader(keyId: string, keySecret: string): string {
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`, 'utf8').toString('base64')}`;
}

function pruneOrders(): void {
  const now = Date.now();
  for (const [id, rec] of pendingOrders) {
    if (now - rec.createdAtMs > ORDER_TTL_MS) {
      pendingOrders.delete(id);
    }
  }
  while (pendingOrders.size > MAX_TRACKED_ORDERS) {
    const oldestKey = pendingOrders.keys().next().value;
    if (!oldestKey) break;
    pendingOrders.delete(oldestKey);
    const oldToken = orderToHandoffToken.get(oldestKey);
    if (oldToken) {
      handoffRecords.delete(oldToken);
      orderToHandoffToken.delete(oldestKey);
    }
  }
  for (const [token, rec] of handoffRecords) {
    if (now - rec.createdAtMs > ORDER_TTL_MS) {
      handoffRecords.delete(token);
      if (orderToHandoffToken.get(rec.orderId) === token) {
        orderToHandoffToken.delete(rec.orderId);
      }
    }
  }
}

function paymentRateLimiter(req: Request, res: Response, next: NextFunction): void {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const bucket = rateBuckets.get(clientIp);
  if (!bucket || now >= bucket.resetAt) {
    rateBuckets.set(clientIp, { count: 1, resetAt: now + RATE_WINDOW_MS });
    if (rateBuckets.size > 5000) {
      for (const [ip, entry] of rateBuckets) {
        if (now >= entry.resetAt) rateBuckets.delete(ip);
      }
    }
    next();
    return;
  }
  if (bucket.count >= RATE_MAX_REQUESTS) {
    res.status(429).json({
      error: 'Too many payment attempts. Please wait a minute and try again.',
    });
    return;
  }
  bucket.count += 1;
  next();
}

function timingSafeHexEqual(expectedHex: string, receivedHex: string): boolean {
  if (!SIGNATURE_HEX_PATTERN.test(expectedHex) || !SIGNATURE_HEX_PATTERN.test(receivedHex)) {
    return false;
  }
  const a = Buffer.from(expectedHex.toLowerCase(), 'hex');
  const b = Buffer.from(receivedHex.toLowerCase(), 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function cleanInputText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

function parsePlanId(value: unknown): PlanId | null {
  if (
    value === 'starter' ||
    value === 'pro' ||
    value === 'extend15' ||
    value === 'extend30' ||
    value === 'tier59' ||
    value === 'tier69' ||
    value === 'custom' ||
    value === 'defocus'
  ) {
    return value;
  }
  return null;
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Razorpay webhook requires raw body bytes for HMAC signature verification
app.post(
  '/api/payments/webhook',
  express.raw({ type: 'application/json', limit: '256kb' }),
  (req: Request, res: Response) => {
    const { webhookSecret } = getRazorpayCredentials();
    if (!webhookSecret) {
      res.status(503).json({ received: false });
      return;
    }

    const rawSignature = req.header('x-razorpay-signature') || '';
    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
    if (!rawBody.length || !SIGNATURE_HEX_PATTERN.test(rawSignature)) {
      res.status(400).json({ error: 'Invalid webhook signature.' });
      return;
    }

    const expectedSignature = crypto
      .createHmac('sha256', webhookSecret)
      .update(rawBody)
      .digest('hex');

    if (!timingSafeHexEqual(expectedSignature, rawSignature)) {
      res.status(401).json({ error: 'Invalid webhook signature.' });
      return;
    }

    try {
      const event = JSON.parse(rawBody.toString('utf8')) as {
        event?: string;
        payload?: { payment?: { entity?: { id?: string; order_id?: string; status?: string } } };
      };
      const eventName = typeof event.event === 'string' ? event.event : 'unknown';
      const allowedEvents = new Set([
        'payment.authorized',
        'payment.captured',
        'payment.failed',
        'order.paid',
      ]);
      if (allowedEvents.has(eventName)) {
        const entity = event.payload?.payment?.entity;
        if (entity?.order_id) {
          let updated: HandoffRecord | null = null;
          if (eventName === 'payment.captured' || eventName === 'order.paid') {
            updated = updateHandoffForOrder(entity.order_id, 'paid', entity.id);
          } else if (eventName === 'payment.failed') {
            updated = updateHandoffForOrder(entity.order_id, 'failed', entity.id);
          }
          if (updated) {
            void notifyWorkerCallback(updated);
          }
          if (pendingOrders.has(entity.order_id)) {
            console.info(`Razorpay webhook verified: ${eventName}`);
          }
        }
      }
      res.status(200).json({ received: true });
    } catch {
      res.status(400).json({ error: 'Invalid payload.' });
    }
  },
);

app.use(express.json({ limit: '100kb' }));

// Public non-secret checkout configuration
app.get('/api/payments/config', (_req: Request, res: Response) => {
  const { keyId, keySecret } = getRazorpayCredentials();
  const configured = Boolean(keyId && keySecret);
  res.json({
    configured,
    keyId: configured ? keyId : null,
    currency: 'INR',
    plans: Object.values(PLAN_CATALOG).map((plan) => ({
      id: plan.id,
      name: plan.name,
      priceInr: plan.priceInr,
      amountPaise: plan.amountPaise,
      days: plan.days,
    })),
    customAmount: {
      minInr: CUSTOM_AMOUNT_MIN,
      maxInr: CUSTOM_AMOUNT_MAX,
      daysPer50Inr: 30,
    },
    defocus: {
      id: 'defocus',
      name: 'Defocus for Students',
      ratePerHourInr: DEFOCUS_RATE_PER_HOUR_INR,
      minHours: DEFOCUS_MIN_HOURS,
      maxHours: DEFOCUS_MAX_HOURS,
    },
    handoffWaitSeconds: HANDOFF_WAIT_SECONDS,
    workerReturnUrl: getSafeWorkerCallbackUrl(),
  });
});

// Create a server-authoritative Razorpay order (never trusts client amounts)
async function handleCreateOrder(req: Request, res: Response): Promise<void> {
  if (!isRazorpayConfigured()) {
    res.status(503).json({
      code: 'GATEWAY_NOT_READY',
      error: 'Online card, UPI, and netbanking checkout is completing final activation. Please email support@taskora.in for a direct payment link.',
    });
    return;
  }

  const planId = parsePlanId(req.body?.planId);
  const customerName = cleanInputText(req.body?.name, 100);
  const customerEmail = cleanInputText(req.body?.email, 160).toLowerCase();

  if (!planId) {
    res.status(400).json({ error: 'Please select a valid subscription plan.' });
    return;
  }
  if (customerName.length < 1) {
    res.status(400).json({ error: 'Please enter your full name for your billing receipt.' });
    return;
  }
  if (!EMAIL_PATTERN.test(customerEmail)) {
    res.status(400).json({ error: 'Please enter a valid email address for your receipt.' });
    return;
  }

  let resolvedOrderPlan: {
    id: PlanId;
    name: string;
    priceInr: number;
    amountPaise: number;
    days: number;
    hours?: number;
    description: string;
  };

  if (planId === 'defocus') {
    const rawHours = req.body?.hours === undefined ? 1 : Number(req.body.hours);
    if (!Number.isInteger(rawHours) || rawHours < DEFOCUS_MIN_HOURS || rawHours > DEFOCUS_MAX_HOURS) {
      res.status(400).json({
        error: `Please select whole hours between ${DEFOCUS_MIN_HOURS} and ${DEFOCUS_MAX_HOURS} for Defocus for Students.`,
      });
      return;
    }
    const priceInr = calculateDefocusPriceInr(rawHours);
    resolvedOrderPlan = {
      id: 'defocus',
      name: `Defocus for Students (${rawHours} ${rawHours === 1 ? 'hr' : 'hrs'})`,
      priceInr,
      amountPaise: priceInr * 100,
      days: 0,
      hours: rawHours,
      description: `Taskora Defocus — ${rawHours} ${rawHours === 1 ? 'Hour' : 'Hours'} Focus Session`,
    };
  } else if (planId === 'custom') {
    const rawCustom = Number(req.body?.customAmountInr);
    if (!Number.isInteger(rawCustom) || rawCustom < CUSTOM_AMOUNT_MIN || rawCustom > CUSTOM_AMOUNT_MAX) {
      res.status(400).json({
        error: `Please enter a whole rupee amount between ₹${CUSTOM_AMOUNT_MIN} and ₹${CUSTOM_AMOUNT_MAX}.`,
      });
      return;
    }
    const days = calculateDaysForCustomAmount(rawCustom);
    resolvedOrderPlan = {
      id: 'custom',
      name: `Custom (₹${rawCustom})`,
      priceInr: rawCustom,
      amountPaise: rawCustom * 100,
      days,
      description: `Taskora Custom — ₹${rawCustom} (${days} ${days === 1 ? 'Day' : 'Days'})`,
    };
  } else {
    resolvedOrderPlan = PLAN_CATALOG[planId];
  }

  const { keyId, keySecret } = getRazorpayCredentials();
  const receipt = `tsk_${resolvedOrderPlan.id}_${crypto.randomBytes(6).toString('hex')}`;

  try {
    const rzpResponse = await fetch(`${RAZORPAY_API_BASE}/orders`, {
      method: 'POST',
      headers: {
        Authorization: basicAuthHeader(keyId, keySecret),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: resolvedOrderPlan.amountPaise,
        currency: 'INR',
        receipt,
        notes: {
          planId: resolvedOrderPlan.id,
          planName: resolvedOrderPlan.name,
          days: String(resolvedOrderPlan.days),
          hours: resolvedOrderPlan.hours ? String(resolvedOrderPlan.hours) : '',
          customerName,
          customerEmail,
          site: 'taskora.in',
        },
      }),
    });

    if (!rzpResponse.ok) {
      console.error(`Razorpay order creation failed with status ${rzpResponse.status}`);
      res.status(502).json({
        error: 'We could not start your payment window right now. Please try again in a moment.',
      });
      return;
    }

    const order = (await rzpResponse.json()) as {
      id?: string;
      amount?: number;
      currency?: string;
      receipt?: string;
    };

    if (!order.id || !ORDER_ID_PATTERN.test(order.id)) {
      res.status(502).json({
        error: 'We could not confirm your order details. Please try again.',
      });
      return;
    }

    const nowMs = Date.now();
    const expiresAtMs = nowMs + HANDOFF_WAIT_MS;
    const handoffToken = signHandoffToken({
      orderId: order.id,
      planId: resolvedOrderPlan.id,
      amountPaise: resolvedOrderPlan.amountPaise,
      amountInr: resolvedOrderPlan.priceInr,
      days: resolvedOrderPlan.days,
      hours: resolvedOrderPlan.hours,
      createdAtMs: nowMs,
      expiresAtMs,
    });

    const handoffRecord: HandoffRecord = {
      token: handoffToken,
      orderId: order.id,
      planId: resolvedOrderPlan.id,
      amountInr: resolvedOrderPlan.priceInr,
      amountPaise: resolvedOrderPlan.amountPaise,
      currency: 'INR',
      days: resolvedOrderPlan.days,
      hours: resolvedOrderPlan.hours,
      status: 'pending',
      createdAtMs: nowMs,
      expiresAtMs,
    };

    pruneOrders();
    pendingOrders.set(order.id, {
      orderId: order.id,
      planId: resolvedOrderPlan.id,
      amountPaise: resolvedOrderPlan.amountPaise,
      priceInr: resolvedOrderPlan.priceInr,
      days: resolvedOrderPlan.days,
      hours: resolvedOrderPlan.hours,
      currency: 'INR',
      customerEmail,
      customerName,
      receipt,
      createdAtMs: nowMs,
      handoffToken,
    });
    handoffRecords.set(handoffToken, handoffRecord);
    orderToHandoffToken.set(order.id, handoffToken);

    res.status(200).json({
      orderId: order.id,
      amount: resolvedOrderPlan.amountPaise,
      currency: 'INR',
      keyId,
      plan: {
        id: resolvedOrderPlan.id,
        name: resolvedOrderPlan.name,
        priceInr: resolvedOrderPlan.priceInr,
        days: resolvedOrderPlan.days,
        hours: resolvedOrderPlan.hours ?? null,
        description: resolvedOrderPlan.description,
      },
      handoff: buildHandoffResponse(handoffRecord),
    });
  } catch (err) {
    console.error('Razorpay order request error:', err instanceof Error ? err.message : 'unknown');
    res.status(502).json({
      error: 'Unable to reach our payment provider right now. Please try again shortly.',
    });
  }
}

app.post('/api/payments/create-order', paymentRateLimiter, handleCreateOrder);

// Verify Razorpay payment signature and confirm final status server-side
async function handleVerifyPayment(req: Request, res: Response): Promise<void> {
  if (!isRazorpayConfigured()) {
    res.status(503).json({
      error: 'Online payment verification is currently unavailable. Please contact support@taskora.in.',
    });
    return;
  }

  const orderId = cleanInputText(req.body?.razorpay_order_id, 64);
  const paymentId = cleanInputText(req.body?.razorpay_payment_id, 64);
  const signature = cleanInputText(req.body?.razorpay_signature, 128);
  const fallbackPlan = parsePlanId(req.body?.planId);

  if (!ORDER_ID_PATTERN.test(orderId) || !PAYMENT_ID_PATTERN.test(paymentId) || !SIGNATURE_HEX_PATTERN.test(signature)) {
    res.status(400).json({ error: 'Incomplete payment confirmation details.' });
    return;
  }

  const { keyId, keySecret } = getRazorpayCredentials();
  const expectedSignature = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  if (!timingSafeHexEqual(expectedSignature, signature)) {
    res.status(400).json({
      verified: false,
      status: 'failed',
      error: 'We could not verify this payment confirmation. If money was deducted, contact support@taskora.in.',
    });
    return;
  }

  const trackedOrder = pendingOrders.get(orderId);
  const resolvedPlanId: PlanId = trackedOrder?.planId ?? fallbackPlan ?? 'pro';
  const expectedAmount =
    trackedOrder?.amountPaise ??
    (resolvedPlanId === 'custom' || resolvedPlanId === 'defocus'
      ? null
      : PLAN_CATALOG[resolvedPlanId].amountPaise);

  // Double-check actual payment status & amount directly with Razorpay
  try {
    const paymentRes = await fetch(`${RAZORPAY_API_BASE}/payments/${encodeURIComponent(paymentId)}`, {
      method: 'GET',
      headers: {
        Authorization: basicAuthHeader(keyId, keySecret),
      },
    });

    if (paymentRes.ok) {
      const payment = (await paymentRes.json()) as {
        id?: string;
        order_id?: string;
        amount?: number;
        currency?: string;
        status?: string;
      };

      const validAmount =
        typeof payment.amount === 'number' &&
        (expectedAmount !== null
          ? payment.amount === expectedAmount
          : resolvedPlanId === 'defocus'
            ? payment.amount >= DEFOCUS_MIN_HOURS * DEFOCUS_RATE_PER_HOUR_INR * 100 &&
              payment.amount <= DEFOCUS_MAX_HOURS * DEFOCUS_RATE_PER_HOUR_INR * 100 &&
              payment.amount % (DEFOCUS_RATE_PER_HOUR_INR * 100) === 0
            : payment.amount >= CUSTOM_AMOUNT_MIN * 100 &&
              payment.amount <= CUSTOM_AMOUNT_MAX * 100 &&
              payment.amount % 100 === 0);

      if (payment.order_id !== orderId || payment.currency !== 'INR' || !validAmount) {
        updateHandoffForOrder(orderId, 'failed', paymentId);
        res.status(400).json({
          verified: false,
          status: 'failed',
          error: 'Payment details did not match your order. Please contact support@taskora.in.',
        });
        return;
      }

      const paidInr = Math.round((payment.amount ?? 0) / 100);
      const rawStatus = (payment.status || '').toLowerCase();
      const hoursAdded =
        trackedOrder?.hours ??
        (resolvedPlanId === 'defocus'
          ? Math.max(1, Math.round(paidInr / DEFOCUS_RATE_PER_HOUR_INR))
          : null);
      const daysAdded =
        trackedOrder?.days ??
        (resolvedPlanId === 'defocus'
          ? 0
          : resolvedPlanId === 'custom'
            ? calculateDaysForCustomAmount(paidInr)
            : PLAN_CATALOG[resolvedPlanId].days);

      if (rawStatus === 'captured' || rawStatus === 'authorized') {
        const handoffRec = updateHandoffForOrder(orderId, 'paid', paymentId);
        const handoffPayload = handoffRec ? buildHandoffResponse(handoffRec) : undefined;
        if (handoffRec) {
          void notifyWorkerCallback(handoffRec);
        }
        res.status(200).json({
          verified: true,
          status: 'paid',
          paymentId,
          orderId,
          planId: resolvedPlanId,
          amountInr: paidInr,
          daysAdded,
          hoursAdded,
          handoff: handoffPayload,
          returnUrl: handoffPayload ? buildWorkerReturnUrl(handoffPayload) : undefined,
        });
        return;
      }

      if (rawStatus === 'failed' || rawStatus === 'refunded') {
        const handoffRec = updateHandoffForOrder(orderId, 'failed', paymentId);
        const handoffPayload = handoffRec ? buildHandoffResponse(handoffRec) : undefined;
        if (handoffRec) {
          void notifyWorkerCallback(handoffRec);
        }
        res.status(200).json({
          verified: false,
          status: 'failed',
          paymentId,
          orderId,
          planId: resolvedPlanId,
          amountInr: paidInr,
          daysAdded: 0,
          hoursAdded: 0,
          handoff: handoffPayload,
          returnUrl: handoffPayload ? buildWorkerReturnUrl(handoffPayload) : undefined,
        });
        return;
      }

      const handoffRec = updateHandoffForOrder(orderId, 'pending', paymentId);
      const handoffPayload = handoffRec ? buildHandoffResponse(handoffRec) : undefined;
      res.status(200).json({
        verified: true,
        status: 'pending',
        paymentId,
        orderId,
        planId: resolvedPlanId,
        amountInr: paidInr,
        daysAdded,
        hoursAdded,
        handoff: handoffPayload,
        returnUrl: handoffPayload ? buildWorkerReturnUrl(handoffPayload) : undefined,
      });
      return;
    }
  } catch (err) {
    console.error('Razorpay payment lookup error:', err instanceof Error ? err.message : 'unknown');
  }

  // Signature is cryptographically valid; mark pending if status check could not finish
  const fallbackInr =
    trackedOrder?.priceInr ??
    (resolvedPlanId === 'defocus'
      ? DEFOCUS_RATE_PER_HOUR_INR
      : resolvedPlanId === 'custom'
        ? CUSTOM_AMOUNT_MIN
        : PLAN_CATALOG[resolvedPlanId].priceInr);
  const handoffRec = updateHandoffForOrder(orderId, 'pending', paymentId);
  const handoffPayload = handoffRec ? buildHandoffResponse(handoffRec) : undefined;
  res.status(200).json({
    verified: true,
    status: 'pending',
    paymentId,
    orderId,
    planId: resolvedPlanId,
    amountInr: fallbackInr,
    daysAdded:
      trackedOrder?.days ??
      (resolvedPlanId === 'defocus'
        ? 0
        : resolvedPlanId === 'custom'
          ? calculateDaysForCustomAmount(fallbackInr)
          : PLAN_CATALOG[resolvedPlanId].days),
    hoursAdded:
      trackedOrder?.hours ?? (resolvedPlanId === 'defocus' ? 1 : null),
    handoff: handoffPayload,
    returnUrl: handoffPayload ? buildWorkerReturnUrl(handoffPayload) : undefined,
  });
}

app.post('/api/payments/verify', paymentRateLimiter, handleVerifyPayment);

// Mount order, payment, and signed handoff routes under /api/v1
const apiV1Router = createPaymentsApiV1Router({
  getRazorpayCredentials,
  basicAuthHeader,
  pendingOrders,
  handoffRecords,
  verifyHandoffToken,
  buildHandoffResponse,
  handleCreateOrder,
  handleVerifyPayment,
  paymentRateLimiter,
});
app.use('/api/v1', apiV1Router);

// JSON error fallback for API routes
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'Not found.' });
});

async function startServer(): Promise<void> {
  const port = Number(process.env.PORT || 3000);
  const isProduction = process.env.NODE_ENV === 'production';

  if (isProduction) {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtml = path.join(distDir, 'index.html');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(503).send('Build output not found.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(port, '0.0.0.0', () => {
    console.info(`Taskora server listening on http://localhost:${port}`);
  });
}

void startServer();
