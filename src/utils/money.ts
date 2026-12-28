import { DomainError, Paise } from '../domain/types';

export const ZERO_PAISE = 0 as Paise;

export function asPaise(value: number): Paise {
  if (!Number.isFinite(value) || !Number.isInteger(value) || !Number.isSafeInteger(value)) {
    throw new DomainError('INVALID_AMOUNT', `Amount must be a safe integer in paise: ${value}`);
  }
  return value as Paise;
}

export function positivePaise(value: number): Paise {
  const p = asPaise(value);
  if (p <= 0) {
    throw new DomainError('INVALID_AMOUNT', 'Amount must be greater than zero.');
  }
  return p;
}

export function nonNegativePaise(value: number): Paise {
  const p = asPaise(value);
  if (p < 0) {
    throw new DomainError('INVALID_AMOUNT', 'Amount cannot be negative.');
  }
  return p;
}

/**
 * Parses a decimal INR string or number (e.g. "125.50", "1000") into integer paise
 * without floating-point multiplication errors.
 */
export function inrToPaise(input: string | number): Paise {
  const raw = typeof input === 'number' ? String(input) : input.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) {
    throw new DomainError('INVALID_AMOUNT', `Invalid INR amount format: "${raw}"`);
  }
  const [rupeesPart, paisePart = ''] = raw.split('.');
  const rupees = Number.parseInt(rupeesPart, 10);
  const paiseDigits = paisePart.padEnd(2, '0');
  const paise = Number.parseInt(paiseDigits, 10);
  return positivePaise(rupees * 100 + paise);
}

/**
 * Formats integer paise into Indian Rupee display string (e.g. "₹1,25,000.50").
 */
export function formatInr(amount: Paise): string {
  const isNegative = amount < 0;
  const abs = Math.abs(amount);
  const rupees = Math.floor(abs / 100);
  const paise = abs % 100;
  const formattedRupees = rupees.toLocaleString('en-IN');
  const formattedPaise = String(paise).padStart(2, '0');
  return `${isNegative ? '-' : ''}₹${formattedRupees}.${formattedPaise}`;
}
