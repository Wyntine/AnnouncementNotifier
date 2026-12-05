export function log(...args: unknown[]): void {
  // oxlint-disable-next-line eslint/no-console -- this helper is the sanctioned logging path
  console.info(...args);
}

export function logServer(...args: unknown[]): void {
  log("[Server]", ...args);
}

export function logChecker(...args: unknown[]): void {
  log("[Checker]", ...args);
}

export function logWebsocket(...args: unknown[]): void {
  log("[WebSocket]", ...args);
}

export function logParser(...args: unknown[]): void {
  log("[Parser]", ...args);
}
