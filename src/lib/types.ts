import type { Timestamp } from 'firebase/firestore';

export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'AUD' | 'CAD' | 'SGD' | 'AED';

export type EntryMode = 'focus' | 'break' | 'manual';

export type TimerMode = 'focus' | 'shortBreak' | 'longBreak';

export type TimerStatus = 'idle' | 'running' | 'paused';

export type AppView =
  | 'overview'
  | 'timer'
  | 'projects'
  | 'history'
  | 'analytics'
  | 'billing'
  | 'settings';

export type PublicPage =
  | 'landing'
  | 'auth'
  | 'terms'
  | 'privacy'
  | 'refunds'
  | 'delivery'
  | 'contact'
  | 'checkout'
  | 'payment-success'
  | 'payment-pending'
  | 'payment-failed';

export interface UserProfile {
  userId: string;
  displayName: string;
  email: string;
  currency: CurrencyCode;
  dailyFocusGoalMinutes: number;
  defaultFocusMinutes: number;
  defaultBreakMinutes: number;
  longBreakMinutes: number;
  defaultHourlyRate: number;
  focusDebtMinutes: number;
  debtRepaidMinutes: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Project {
  id: string;
  userId: string;
  name: string;
  client: string;
  color: string;
  hourlyRate: number;
  billable: boolean;
  archived: boolean;
  targetHours: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface TimeEntry {
  id: string;
  userId: string;
  projectId: string;
  projectName: string;
  title: string;
  mode: EntryMode;
  startedAtMs: number;
  endedAtMs: number;
  durationSeconds: number;
  billable: boolean;
  hourlyRate: number;
  earnings: number;
  currency: CurrencyCode;
  notes: string;
  debtDeltaMinutes: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface TimerState {
  userId: string;
  mode: TimerMode;
  status: TimerStatus;
  durationSeconds: number;
  remainingSeconds: number;
  startedAtMs: number;
  endAtMs: number;
  sessionTitle: string;
  projectId: string;
  updatedAt?: Timestamp | null;
}

export interface SubscriptionRecord {
  userId: string;
  planId: 'starter' | 'pro';
  status: 'active';
  paidUntilMs: number;
  totalDaysPurchased: number;
  lastPaymentId: string;
  lastOrderId: string;
  lastAmountInr: number;
  lastAddedDays: number;
  updatedAt?: Timestamp | null;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}
