export const LOGIN_COOKIE = 'relay_login';

/** A Login lasts this long after its last use. */
export const LOGIN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
/** Expiry is pushed forward at most this often, to avoid a write per request. */
export const LOGIN_EXTEND_AFTER_MS = 60 * 60 * 1000;
export const LOGIN_SWEEP_INTERVAL_MS = 60 * 60 * 1000;

export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;
export const DISPLAY_NAME_MAX = 50;
export const EMAIL_MAX = 254;

export const RATE_WINDOW_MS = 15 * 60 * 1000;
export const RATE_MAX_PER_IP = 10;
export const RATE_MAX_FAILURES_PER_EMAIL = 5;
