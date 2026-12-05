import { Agent } from "undici";
import { log } from "./log.ts";

// Undici's request() is expected to return a promise-like here
export async function fetchSchoolSitesWithTLSOff(url: string) {
  const urlData = new URL(url);
  // Keep the query string (e.g. `post.php?id=...`); dropping `search`
  // breaks sites that serve content based on query parameters (e.g. SKSDB).
  const { origin, pathname, search } = urlData;
  const path = `${pathname}${search}`;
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
