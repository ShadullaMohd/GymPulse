import { DEFAULT_CURRENCY } from '../constants/domain.js';

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function toNumberMoney(value: unknown): number {
  if (typeof value === 'number') return roundMoney(value);
  if (typeof value === 'string') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? roundMoney(parsed) : 0;
  }
  if (value && typeof value === 'object' && 'toString' in value) {
    const parsed = Number(String(value));
    return Number.isFinite(parsed) ? roundMoney(parsed) : 0;
  }
  return 0;
}

export function formatCurrency(
  amount: number | string | null | undefined,
  currency: string = DEFAULT_CURRENCY,
  options?: { showDecimals?: boolean },
): string {
  const numeric = toNumberMoney(amount ?? 0);
  const hasFraction = Math.abs(numeric - Math.round(numeric)) > 0.001;
  const maximumFractionDigits = options?.showDecimals === false ? 0 : hasFraction ? 2 : 0;
  const minimumFractionDigits = options?.showDecimals ? 2 : hasFraction ? 2 : 0;

  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: currency || DEFAULT_CURRENCY,
    minimumFractionDigits,
    maximumFractionDigits,
  }).format(numeric);
}

export function formatINR(amount: number | string | null | undefined, showDecimals = false): string {
  return formatCurrency(amount, 'INR', { showDecimals });
}
