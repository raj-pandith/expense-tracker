import { ISODateTime, YearMonth } from '../domain/types';

export function toYearMonth(isoDate: ISODateTime): YearMonth {
  return isoDate.slice(0, 7);
}

export function getMonthBounds(month: YearMonth): { start: string; endExclusive: string } {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) {
    throw new Error(`Invalid YearMonth format: ${month}`);
  }
  const year = Number.parseInt(match[1], 10);
  const monthNum = Number.parseInt(match[2], 10);
  if (monthNum < 1 || monthNum > 12) {
    throw new Error(`Invalid month number in: ${month}`);
  }

  const start = `${match[1]}-${match[2]}-01T00:00:00.000`;
  const nextYear = monthNum === 12 ? year + 1 : year;
  const nextMonth = monthNum === 12 ? 1 : monthNum + 1;
  const endExclusive = `${String(nextYear).padStart(4, '0')}-${String(nextMonth).padStart(2, '0')}-01T00:00:00.000`;
  return { start, endExclusive };
}

export function isIsoBefore(a: ISODateTime, b: ISODateTime): boolean {
  return new Date(a).getTime() < new Date(b).getTime();
}

export function nowIso(): ISODateTime {
  return new Date().toISOString();
}
