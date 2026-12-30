import type {
  AnnouncementsResponse,
  HealthResponse,
  ParsersResponse,
  UpdatesResponse,
} from "../../../types/api.ts";

const BASE = "/api";

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${BASE}${path}`);
  if (!response.ok) {
    throw new Error(
      `Request failed: ${response.status} ${response.statusText}`,
    );
  }
  return (await response.json()) as T;
}

export function fetchHealth(): Promise<HealthResponse> {
  return getJson<HealthResponse>("/health");
}

export function fetchParsers(): Promise<ParsersResponse> {
  return getJson<ParsersResponse>("/parsers");
}

export function fetchAnnouncements(params: {
  parsers?: string[];
  q?: string;
  limit?: number;
  offset?: number;
}): Promise<AnnouncementsResponse> {
  const search = new URLSearchParams();
  for (const parser of params.parsers ?? []) {
    search.append("parsers", parser);
  }
  if (params.q) {
    search.set("q", params.q);
  }
  if (params.limit !== undefined) {
    search.set("limit", String(params.limit));
  }
  if (params.offset !== undefined) {
    search.set("offset", String(params.offset));
  }
  const query = search.toString();
  return getJson<AnnouncementsResponse>(
    `/announcements${query.length > 0 ? `?${query}` : ""}`,
  );
}

export function fetchUpdates(since: number): Promise<UpdatesResponse> {
  return getJson<UpdatesResponse>(`/updates?since=${String(since)}`);
}
