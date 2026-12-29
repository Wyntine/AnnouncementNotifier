export const ONE_MINUTE_IN_MILISECONDS = 1000 * 60;
export const ONE_HOUR_IN_MILISECONDS = ONE_MINUTE_IN_MILISECONDS * 60;
export const ONE_DAY_IN_MILISECONDS = ONE_HOUR_IN_MILISECONDS * 24;

/** Announcements older than this are ignored on non-initial refreshes. */
export const ANNOUNCEMENT_AGE_DAYS = 5;

/** Maximum number of parser sites fetched in parallel. */
export const FETCH_CONCURRENCY = 4;

/** How long a single site request may take before it is aborted. */
export const REQUEST_TIMEOUT_IN_MILISECONDS = 30 * 1000;

/** Default number of announcements to be fetched in database queries */
export const DEFAULT_FETCH_LIMIT = 100;
