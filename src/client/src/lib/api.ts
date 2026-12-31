import type {
  AnnouncementsResponse,
  HealthResponse,
  ParsersResponse,
  PushPreferencesUpdate,
  PushPublicKeyResponse,
  PushSubscriptionRequest,
  PushSubscriptionResponse,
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

async function sendJson<T>(
  path: string,
  method: string,
  body: unknown,
): Promise<T> {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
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

export function fetchVapidPublicKey(): Promise<PushPublicKeyResponse> {
  return getJson<PushPublicKeyResponse>("/push/vapid-public-key");
}

export function registerPushSubscription(
  body: PushSubscriptionRequest,
): Promise<PushSubscriptionResponse> {
  return sendJson<PushSubscriptionResponse>(
    "/push/subscriptions",
    "POST",
    body,
  );
}

export function updatePushPreferences(
  body: PushPreferencesUpdate,
): Promise<PushSubscriptionResponse> {
  return sendJson<PushSubscriptionResponse>("/push/subscriptions", "PUT", body);
}

export function removePushSubscription(body: {
  deviceId: string;
  endpoint: string;
}): Promise<PushSubscriptionResponse> {
  return sendJson<PushSubscriptionResponse>(
    "/push/subscriptions",
    "DELETE",
    body,
  );
}
