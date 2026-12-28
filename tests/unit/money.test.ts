import { describe, expect, it } from 'vitest';
import { formatInr, inrToPaise, positivePaise } from '../../src/utils/money';

describe('Money & Paise precision', () => {
  it('converts decimal INR strings to exact integer paise', () => {
    expect(inrToPaise('10.25')).toBe(1025);
    expect(inrToPaise('19.99')).toBe(1999);
    expect(inrToPaise('20000')).toBe(2000000);
    expect(inrToPaise('0.01')).toBe(1);
    expect(inrToPaise('125.5')).toBe(12550);
  });

  it('rejects zero, negative, and malformed amounts', () => {
    expect(() => positivePaise(0)).toThrow();
    expect(() => positivePaise(-100)).toThrow();
    expect(() => positivePaise(10.5)).toThrow();
    expect(() => positivePaise(Number.NaN)).toThrow();
    expect(() => inrToPaise('0')).toThrow();
    expect(() => inrToPaise('-50')).toThrow();
    expect(() => inrToPaise('12.345')).toThrow();
    expect(() => inrToPaise('abc')).toThrow();
  });

  it('formats paise into Indian Rupee notation', () => {
    expect(formatInr(positivePaise(1025))).toBe('₹10.25');
    expect(formatInr(positivePaise(12500050))).toBe('₹1,25,000.50');
  });
});
