import { sendNotification, setVapidDetails } from "web-push";
import type { AnnouncementSchema } from "../types/announcements.ts";
import type { PushPayload, UpdatedAnnouncement } from "../types/api.ts";
import type { PushSubscription, RefreshChanges } from "../types/databases.ts";
import { logServer } from "../utils/log.ts";
import type { SqlDatabase } from "./SqlDatabase.ts";

const PUSH_CONCURRENCY = 5;
const PUSH_TTL_SECONDS = 3600;

type PushTask = {
  subscription: PushSubscription;
  payload: PushPayload;
};

export class PushService {
  private readonly database: SqlDatabase;
  /** VAPID public key, exposed to clients; undefined when unconfigured. */
  public readonly publicKey: string | undefined;

  constructor(database: SqlDatabase) {
    this.database = database;
    const publicKey = process.env["VAPID_PUBLIC_KEY"];
    const privateKey = process.env["VAPID_PRIVATE_KEY"];
    const subject = process.env["VAPID_SUBJECT"];
    if (publicKey && privateKey && subject) {
      setVapidDetails(subject, publicKey, privateKey);
      this.publicKey = publicKey;
    } else {
      logServer(
        "Web Push is disabled: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT must all be set.",
      );
    }
  }

  public get enabled(): boolean {
    return this.publicKey !== undefined;
  }

  /**
   * Sends one digest push per kind (new / updated) to each subscribed
   * device whose preferences match. Never throws: a failed push must not
   * fail the refresh that produced it.
   */
  public async notify(
    changes: RefreshChanges,
    lastChecked: number,
  ): Promise<void> {
    if (!this.enabled) {
      return;
    }
    if (changes.added.length === 0 && changes.updated.length === 0) {
      return;
    }

    try {
      const subscriptions = this.database.getPushSubscriptions();
      const tasks: PushTask[] = [];
      for (const subscription of subscriptions) {
        if (!subscription.enabled) {
          continue;
        }
        const added = changes.added.filter((announcement) =>
          matchesCategories(subscription, announcement),
        );
        const updated = changes.updated.filter((announcement) =>
          matchesCategories(subscription, announcement),
        );
        if (added.length > 0) {
          tasks.push({
            subscription,
            payload: buildPayload("new", added, subscription.lang, lastChecked),
          });
        }
        if (updated.length > 0) {
          tasks.push({
            subscription,
            payload: buildPayload(
              "updated",
              updated,
              subscription.lang,
              lastChecked,
            ),
          });
        }
      }

      await runWithConcurrency(tasks, PUSH_CONCURRENCY, (task) =>
        this.send(task),
      );
    } catch (error) {
      logServer("Failed to send push notifications:", error);
    }
  }

  private async send(task: PushTask): Promise<void> {
    try {
      await sendNotification(
        {
          endpoint: task.subscription.endpoint,
          keys: {
            p256dh: task.subscription.p256dh,
            auth: task.subscription.auth,
          },
        },
        JSON.stringify(task.payload),
        { TTL: PUSH_TTL_SECONDS, urgency: "high" },
      );
    } catch (error) {
      const statusCode =
        typeof error === "object" &&
        error !== null &&
        "statusCode" in error &&
        typeof error.statusCode === "number"
          ? error.statusCode
          : undefined;
      if (statusCode === 404 || statusCode === 410) {
        // The push service says the subscription is gone.
        this.database.removePushSubscriptionByEndpoint(
          task.subscription.endpoint,
        );
        return;
      }
      logServer(
        `Push to ${task.subscription.endpoint} failed:`,
        error instanceof Error ? error.message : error,
      );
    }
  }
}

function matchesCategories(
  subscription: PushSubscription,
  announcement: AnnouncementSchema,
): boolean {
  return (
    subscription.categories.length === 0 ||
    subscription.categories.includes(announcement.parser)
  );
}

function buildPayload(
  kind: "new" | "updated",
  items: (AnnouncementSchema | UpdatedAnnouncement)[],
  lang: "tr" | "en",
  lastChecked: number,
): PushPayload {
  const first = items[0];
  if (!first) {
    return {
      kind,
      title: "",
      body: "",
      tag: `${kind}-${String(lastChecked)}`,
      url: "/",
      announcementIds: [],
      lastChecked,
    };
  }

  const date = new Intl.DateTimeFormat(
    lang === "tr" ? "tr-TR" : "en-GB",
  ).format(new Date(first.date));
  const more =
    items.length > 1
      ? lang === "tr"
        ? ` · +${(items.length - 1).toString()} daha`
        : ` · +${(items.length - 1).toString()} more`
      : "";

  if (items.length === 1) {
    return {
      kind,
      title: first.title,
      body:
        kind === "updated"
          ? `${lang === "tr" ? "Güncellendi" : "Updated"} · ${first.parser} · ${date}`
          : `${first.parser} · ${date}`,
      tag: `${kind}-${String(lastChecked)}`,
      url: "/",
      announcementIds: [first.id].filter(
        (id): id is string => id !== undefined,
      ),
      lastChecked,
    };
  }

  return {
    kind,
    title:
      kind === "updated"
        ? lang === "tr"
          ? "Duyurular güncellendi"
          : "Announcements updated"
        : lang === "tr"
          ? "Yeni duyurular"
          : "New announcements",
    body: `${first.title}${more}`,
    tag: `${kind}-${String(lastChecked)}`,
    url: "/",
    announcementIds: items
      .map((item) => item.id)
      .filter((id): id is string => id !== undefined),
    lastChecked,
  };
}

async function runWithConcurrency<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  let nextIndex = 0;
  const runWorker = async (): Promise<void> => {
    while (nextIndex < items.length) {
      const item = items[nextIndex++];
      if (item === undefined) {
        continue;
      }
      await worker(item);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, () => runWorker()),
  );
}
