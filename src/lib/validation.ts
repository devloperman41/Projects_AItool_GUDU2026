import type { CurrencyCode } from './types';

export const CURRENCIES: { code: CurrencyCode; label: string; symbol: string; locale: string }[] = [
  { code: 'INR', label: 'Indian Rupee (INR)', symbol: '₹', locale: 'en-IN' },
  { code: 'USD', label: 'US Dollar (USD)', symbol: '$', locale: 'en-US' },
  { code: 'EUR', label: 'Euro (EUR)', symbol: '€', locale: 'de-DE' },
  { code: 'GBP', label: 'British Pound (GBP)', symbol: '£', locale: 'en-GB' },
  { code: 'AUD', label: 'Australian Dollar (AUD)', symbol: 'A$', locale: 'en-AU' },
  { code: 'CAD', label: 'Canadian Dollar (CAD)', symbol: 'C$', locale: 'en-CA' },
  { code: 'SGD', label: 'Singapore Dollar (SGD)', symbol: 'S$', locale: 'en-SG' },
  { code: 'AED', label: 'UAE Dirham (AED)', symbol: 'AED', locale: 'en-AE' },
];

export const CURRENCY_CODES: CurrencyCode[] = CURRENCIES.map((c) => c.code);

export const PROJECT_COLORS = [
  '#5B3FF6',
  '#14161D',
  '#0F766E',
  '#2563EB',
  '#B45309',
  '#BE123C',
  '#4D7C0F',
  '#6D28D9',
];

export const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;
export const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

export const LIMITS = {
  displayNameMax: 100,
  emailMax: 160,
  projectNameMax: 80,
  clientNameMax: 80,
  entryTitleMax: 140,
  notesMax: 500,
  sessionTitleMax: 140,
  hourlyRateMax: 1_000_000,
  earningsMax: 100_000_000,
  targetHoursMax: 10_000,
  dailyGoalMin: 15,
  dailyGoalMax: 720,
  focusMin: 5,
  focusMax: 180,
  breakMin: 1,
  breakMax: 60,
  longBreakMin: 5,
  longBreakMax: 90,
  debtMax: 100_000,
  debtRepaidMax: 1_000_000,
  durationSecMin: 1,
  durationSecMax: 86_400,
  timerSecMin: 60,
  timerSecMax: 14_400,
  debtDeltaLimit: 1_440,
  minTimestampMs: 1_577_836_800_000,
};

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function cleanText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function isValidCurrencyCode(code: string): code is CurrencyCode {
  return CURRENCY_CODES.includes(code as CurrencyCode);
}

export function isValidHexColor(color: string): boolean {
  return HEX_COLOR_PATTERN.test(color);
}

export function calculateEarnings(durationSeconds: number, hourlyRate: number, billable: boolean): number {
  if (!billable || durationSeconds <= 0 || hourlyRate <= 0) return 0;
  const raw = (durationSeconds / 3600) * hourlyRate;
  return Math.round(clampNumber(raw, 0, LIMITS.earningsMax) * 100) / 100;
}
