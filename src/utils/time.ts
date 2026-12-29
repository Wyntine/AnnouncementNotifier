// TODO: Misnamed - creates local-time date, not UTC
export function forceUTCTime(dateString: string): Date {
  return new Date(`${dateString}T00:00:00`);
}

export function getNewerDate(date1: Date, date2: Date): Date {
  const value1 = date1.valueOf();
  const value2 = date2.valueOf();

  // Math.max with NaN yields NaN, so one invalid date (e.g. a missing
  // datetime attribute) would discard the other; fall back instead.
  if (!Number.isFinite(value1)) {
    return date2;
  }
  if (!Number.isFinite(value2)) {
    return date1;
  }
  return new Date(Math.max(value1, value2));
}
