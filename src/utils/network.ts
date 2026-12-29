import { Agent } from "undici";
import { REQUEST_TIMEOUT_IN_MILISECONDS } from "../constants.ts";
import { log } from "./log.ts";

// Without an explicit timeout, undici waits 300s for both response headers
// and body chunks; a single hung site would stall the whole refresh.
const insecureAgent = new Agent({
  connect: { rejectUnauthorized: false },
  headersTimeout: REQUEST_TIMEOUT_IN_MILISECONDS,
  bodyTimeout: REQUEST_TIMEOUT_IN_MILISECONDS,
});
const secureAgent = new Agent({
  headersTimeout: REQUEST_TIMEOUT_IN_MILISECONDS,
  bodyTimeout: REQUEST_TIMEOUT_IN_MILISECONDS,
});

export async function fetchSchoolSitesWithTLSOff(url: string) {
  const urlData = new URL(url);
  // Keep the query string (e.g. `post.php?id=...`); dropping `search`
  // breaks sites that serve content based on query parameters (e.g. SKSDB).
  const { origin, pathname, search } = urlData;
  const path = `${pathname}${search}`;
  const requestData = { method: "GET", origin, path };

  log(`Fetching site "${url}"...`);
  return origin.endsWith(".hacettepe.edu.tr")
    ? insecureAgent.request(requestData)
    : secureAgent.request(requestData);
}

export function isRequestOk(statusCode: number): boolean {
  return statusCode >= 200 && statusCode < 300;
}

export function urlOrigin(url: string): string {
  return new URL(url).origin;
}
