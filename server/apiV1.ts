import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response, type Router } from 'express';

export type ApiPlanId =
  | 'starter'
  | 'pro'
  | 'extend15'
  | 'extend30'
  | 'tier59'
  | 'tier69'
  | 'custom'
  | 'defocus';

export type HandoffStatus = 'pending' | 'paid' | 'failed' | 'expired';

export interface ApiOrderRecord {
  orderId: string;
  planId: ApiPlanId;
  amountPaise: number;
  priceInr: number;
  days: number;
  hours?: number;
  currency: 'INR';
  customerEmail: string;
  customerName: string;
  receipt: string;
  createdAtMs: number;
  handoffToken?: string;
}

export interface HandoffRecord {
  token: string;
  orderId: string;
  paymentId?: string;
  planId: ApiPlanId;
  amountInr: number;
  amountPaise: number;
  currency: 'INR';
  days: number;
  hours?: number;
  status: HandoffStatus;
  createdAtMs: number;
  expiresAtMs: number;
}

export interface HandoffPublicPayload {
  valid: true;
  token: string;
  success: boolean;
  status: HandoffStatus;
  orderId: string;
  paymentId: string | null;
  planId: ApiPlanId;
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

export interface PaymentsApiDeps {
  getRazorpayCredentials: () => { keyId: string; keySecret: string; webhookSecret: string };
  basicAuthHeader: (keyId: string, keySecret: string) => string;
  pendingOrders: Map<string, ApiOrderRecord>;
  handoffRecords: Map<string, HandoffRecord>;
  verifyHandoffToken: (rawToken: string) => {
    orderId: string;
    planId: ApiPlanId;
    amountPaise: number;
    amountInr: number;
    days: number;
    hours?: number;
    createdAtMs: number;
    expiresAtMs: number;
  } | null;
  buildHandoffResponse: (record: HandoffRecord) => HandoffPublicPayload;
  handleCreateOrder: (req: Request, res: Response) => Promise<void>;
  handleVerifyPayment: (req: Request, res: Response) => Promise<void>;
  paymentRateLimiter: (req: Request, res: Response, next: NextFunction) => void;
}

const ORDER_ID_PATTERN = /^order_[A-Za-z0-9]{6,32}$/;
const PAYMENT_ID_PATTERN = /^pay_[A-Za-z0-9]{6,32}$/;
const RAZORPAY_API_BASE = 'https://api.razorpay.com/v1';

function cleanText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

function getAllowedCorsOrigins(): Set<string> {
  const configured = (process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return new Set(configured);
}

function applyRestrictedCors(req: Request, res: Response, next: NextFunction): void {
  const origin = (req.header('origin') || '').replace(/\/+$/, '');
  const allowed = getAllowedCorsOrigins();
  if (origin && allowed.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-API-Key');
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
}

function timingSafeSecretMatch(expected: string, provided: string): boolean {
  if (!expected || !provided) return false;
  const expectedDigest = crypto.createHash('sha256').update(expected, 'utf8').digest();
  const providedDigest = crypto.createHash('sha256').update(provided, 'utf8').digest();
  return crypto.timingSafeEqual(expectedDigest, providedDigest);
}

function extractBearerToken(req: Request): string {
  const authHeader = req.header('authorization') || '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  return '';
}

function requireServerApiKey(req: Request, res: Response, next: NextFunction): void {
  const expectedKey = (process.env.TASKORA_API_KEY || '').trim();
  if (!expectedKey) {
    res.status(503).json({
      code: 'API_KEY_NOT_CONFIGURED',
      error: 'Order and payment lookup API key is not configured.',
    });
    return;
  }
  const provided = (req.header('x-api-key') || extractBearerToken(req)).trim();
  if (!timingSafeSecretMatch(expectedKey, provided)) {
    res.status(401).json({
      code: 'UNAUTHORIZED',
      error: 'Missing or invalid API key.',
    });
    return;
  }
  next();
}

export function createPaymentsApiV1Router(deps: PaymentsApiDeps): Router {
  const router = express.Router();

  async function resolveHandoffStatus(rawToken: string, res: Response): Promise<void> {
    const token = cleanText(rawToken, 512);
    const verifiedClaims = deps.verifyHandoffToken(token);
    if (!verifiedClaims) {
      res.status(400).json({
        valid: false,
        success: false,
        status: 'invalid',
        error: 'Invalid or tampered handoff token.',
      });
      return;
    }

    let record = deps.handoffRecords.get(token);
    if (!record) {
      record = {
        token,
        orderId: verifiedClaims.orderId,
        planId: verifiedClaims.planId,
        amountInr: verifiedClaims.amountInr,
        amountPaise: verifiedClaims.amountPaise,
        currency: 'INR',
        days: verifiedClaims.days,
        hours: verifiedClaims.hours,
        status: 'pending',
        createdAtMs: verifiedClaims.createdAtMs,
        expiresAtMs: verifiedClaims.expiresAtMs,
      };
      deps.handoffRecords.set(token, record);
    }

    // If still pending, check Razorpay live order status so closed-tab payments still confirm
    if (record.status === 'pending') {
      const { keyId, keySecret } = deps.getRazorpayCredentials();
      if (keyId && keySecret) {
        try {
          const rzpRes = await fetch(`${RAZORPAY_API_BASE}/orders/${encodeURIComponent(record.orderId)}`, {
            method: 'GET',
            headers: { Authorization: deps.basicAuthHeader(keyId, keySecret) },
          });
          if (rzpRes.ok) {
            const order = (await rzpRes.json()) as {
              status?: string;
              amount_paid?: number;
            };
            const paidAmount = typeof order.amount_paid === 'number' ? order.amount_paid : 0;
            if ((order.status === 'paid' || paidAmount >= record.amountPaise) && paidAmount >= record.amountPaise) {
              record.status = 'paid';
            }
          }
        } catch {
          // Keep current state if transient network error
        }
      }
    }

    res.status(200).json(deps.buildHandoffResponse(record));
  }

  // Order creation & payment verification
  router.options('/payments/orders', applyRestrictedCors);
  router.post('/payments/orders', applyRestrictedCors, deps.paymentRateLimiter, deps.handleCreateOrder);

  router.options('/payments/verify', applyRestrictedCors);
  router.post('/payments/verify', applyRestrictedCors, deps.paymentRateLimiter, deps.handleVerifyPayment);

  // Signed checkout handoff token verification (5-minute wait window, zero PII)
  router.options('/handoff/:token', applyRestrictedCors);
  router.get('/handoff/:token', applyRestrictedCors, deps.paymentRateLimiter, async (req: Request, res: Response) => {
    await resolveHandoffStatus(req.params.token, res);
  });

  router.options('/handoff/verify', applyRestrictedCors);
  router.post('/handoff/verify', applyRestrictedCors, deps.paymentRateLimiter, async (req: Request, res: Response) => {
    await resolveHandoffStatus(req.body?.token, res);
  });

  // Server-to-server order & payment status lookup (requires X-API-Key)
  router.options('/orders', applyRestrictedCors);
  router.get('/orders', applyRestrictedCors, requireServerApiKey, deps.paymentRateLimiter, (req: Request, res: Response) => {
    const emailFilter = cleanText(req.query.email, 160).toLowerCase();
    const planFilter = cleanText(req.query.planId, 32).toLowerCase();
    const limitParam = Number(req.query.limit || 50);
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(1, Math.floor(limitParam)), 100) : 50;

    let orders = Array.from(deps.pendingOrders.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
    if (emailFilter) {
      orders = orders.filter((item) => item.customerEmail.toLowerCase() === emailFilter);
    }
    if (planFilter) {
      orders = orders.filter((item) => item.planId === planFilter);
    }
    res.json({
      count: orders.slice(0, limit).length,
      orders: orders.slice(0, limit).map((item) => ({
        orderId: item.orderId,
        planId: item.planId,
        priceInr: item.priceInr,
        amountPaise: item.amountPaise,
        days: item.days,
        hours: item.hours ?? null,
        currency: item.currency,
        customerName: item.customerName,
        customerEmail: item.customerEmail,
        receipt: item.receipt,
        handoffToken: item.handoffToken ?? null,
        createdAt: new Date(item.createdAtMs).toISOString(),
      })),
    });
  });

  router.options('/orders/:orderId', applyRestrictedCors);
  router.get('/orders/:orderId', applyRestrictedCors, requireServerApiKey, deps.paymentRateLimiter, async (req: Request, res: Response) => {
    const orderId = cleanText(req.params.orderId, 64);
    if (!ORDER_ID_PATTERN.test(orderId)) {
      res.status(400).json({ error: 'Invalid order ID format.' });
      return;
    }
    const localRecord = deps.pendingOrders.get(orderId) || null;
    const { keyId, keySecret } = deps.getRazorpayCredentials();

    if (!keyId || !keySecret) {
      if (!localRecord) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      res.json({ source: 'cache', order: localRecord });
      return;
    }

    try {
      const rzpRes = await fetch(`${RAZORPAY_API_BASE}/orders/${encodeURIComponent(orderId)}`, {
        method: 'GET',
        headers: { Authorization: deps.basicAuthHeader(keyId, keySecret) },
      });
      if (!rzpRes.ok) {
        if (localRecord) {
          res.json({ source: 'cache', order: localRecord });
          return;
        }
        res.status(rzpRes.status === 404 ? 404 : 502).json({
          error: rzpRes.status === 404 ? 'Order not found.' : 'Unable to fetch order right now.',
        });
        return;
      }
      const order = (await rzpRes.json()) as {
        id?: string;
        amount?: number;
        amount_paid?: number;
        amount_due?: number;
        currency?: string;
        receipt?: string;
        status?: string;
        attempts?: number;
        created_at?: number;
        notes?: Record<string, string>;
      };
      res.json({
        source: 'live',
        order: {
          orderId: order.id,
          status: order.status,
          amountPaise: order.amount,
          amountInr: typeof order.amount === 'number' ? Math.round(order.amount / 100) : null,
          amountPaidPaise: order.amount_paid,
          amountDuePaise: order.amount_due,
          currency: order.currency,
          receipt: order.receipt,
          attempts: order.attempts,
          notes: order.notes || {},
          handoffToken: localRecord?.handoffToken ?? null,
          createdAt: typeof order.created_at === 'number' ? new Date(order.created_at * 1000).toISOString() : null,
        },
      });
    } catch {
      res.status(502).json({ error: 'Unable to reach the payment provider right now.' });
    }
  });

  router.options('/payments/:paymentId', applyRestrictedCors);
  router.get('/payments/:paymentId', applyRestrictedCors, requireServerApiKey, deps.paymentRateLimiter, async (req: Request, res: Response) => {
    const paymentId = cleanText(req.params.paymentId, 64);
    if (!PAYMENT_ID_PATTERN.test(paymentId)) {
      res.status(400).json({ error: 'Invalid payment ID format.' });
      return;
    }
    const { keyId, keySecret } = deps.getRazorpayCredentials();
    if (!keyId || !keySecret) {
      res.status(503).json({ error: 'Payment gateway credentials are not configured.' });
      return;
    }

    try {
      const rzpRes = await fetch(`${RAZORPAY_API_BASE}/payments/${encodeURIComponent(paymentId)}`, {
        method: 'GET',
        headers: { Authorization: deps.basicAuthHeader(keyId, keySecret) },
      });
      if (!rzpRes.ok) {
        res.status(rzpRes.status === 404 ? 404 : 502).json({
          error: rzpRes.status === 404 ? 'Payment not found.' : 'Unable to fetch payment right now.',
        });
        return;
      }
      const payment = (await rzpRes.json()) as {
        id?: string;
        order_id?: string;
        status?: string;
        amount?: number;
        currency?: string;
        method?: string;
        captured?: boolean;
        email?: string;
        created_at?: number;
        notes?: Record<string, string>;
      };
      res.json({
        payment: {
          paymentId: payment.id,
          orderId: payment.order_id,
          status: payment.status,
          captured: Boolean(payment.captured),
          method: payment.method || null,
          amountPaise: payment.amount,
          amountInr: typeof payment.amount === 'number' ? Math.round(payment.amount / 100) : null,
          currency: payment.currency,
          email: payment.email || null,
          notes: payment.notes || {},
          createdAt: typeof payment.created_at === 'number' ? new Date(payment.created_at * 1000).toISOString() : null,
        },
      });
    } catch {
      res.status(502).json({ error: 'Unable to reach the payment provider right now.' });
    }
  });

  // Everything else inside /api/v1 is disabled
  router.use((_req: Request, res: Response) => {
    res.status(404).json({ code: 'NOT_FOUND', error: 'Not found.' });
  });

  return router;
}
