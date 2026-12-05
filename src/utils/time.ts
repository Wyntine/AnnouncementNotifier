// TODO: Misnamed - creates local-time date, not UTC
export function forceUTCTime(dateString: string): Date {
  return new Date(`${dateString}T00:00:00`);
}

export function getNewerDate(date1: Date, date2: Date): Date {
  return new Date(Math.max(date1.valueOf(), date2.valueOf()));
}
