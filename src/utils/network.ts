import { Agent } from "undici";
import { log } from "./log.ts";

export const unreachableSites: string[] = [
  /*"etkinlikler.hacettepe.edu.tr"*/
];

// Undici's request() is expected to return a promise-like here
export async function fetchSchoolSitesWithTLSOff(url: string) {
  const urlData = new URL(url);
  const { origin, pathname: path } = urlData;
  // TODO: Reuse module-level Agent instances instead of creating new ones per call
  const insecureAgent = new Agent({ connect: { rejectUnauthorized: false } });
  const secureAgent = new Agent();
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

// TODO: Implement solid error handling later
// TODO: Return boolean instead of string|undefined; handle malformed URLs in urlOrigin
export function isUnreachable(url: string) {
  const origin = urlOrigin(url);
  return unreachableSites.find((site) => origin.includes(site));
}
