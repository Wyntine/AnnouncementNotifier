import { existsSync, mkdirSync } from "node:fs";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import { createServer } from "node:http";
import { join } from "node:path";
import type { WebSocket } from "ws";
import { WebSocketServer } from "ws";
import { parse } from "yaml";
import { logServer, logWebsocket } from "../utils/log.ts";
import { Checker } from "./Checker.js";
import { YamlDatabase } from "./YamlDatabase.ts";

const SCHEDULE_INTERVAL = 60 * 60 * 1000; // 1 hour

export class AnnouncementServer {
  private httpServer: Server | null = null;
  private wss?: WebSocketServer;
  private readonly checker: Checker;
  private readonly database: YamlDatabase;
  private intervalId: NodeJS.Timeout | null = null;

  constructor() {
    this.checker = new Checker();
    this.database = new YamlDatabase();
    this.startAutoRefresh();
  }

  public async start(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        const dbDir = join(".", "database");
        if (!existsSync(dbDir)) {
          mkdirSync(dbDir, { recursive: true });
        }

        this.httpServer = createServer((req, res) => {
          this.handleRequest(req, res);
        });

        this.wss = new WebSocketServer({
          path: "/events",
          server: this.httpServer,
        });

        this.wss.on("connection", (ws: WebSocket) => {
          this.handleWebSocket(ws);
        });

        this.httpServer.listen(3000, () => {
          logServer("HTTP server listening on :3000");
          logServer("WebSocket events endpoint at ws://localhost:3000/events");
          resolve();
        });

        this.httpServer.on("error", reject);
      } catch (error) {
        if (error instanceof Error) {
          reject(error);
        } else {
          console.error("Unknown error:", error);
          reject(new Error("Unknown error occured"));
        }
      }
    });
  }

  public async stop(): Promise<void> {
    return new Promise((resolve) => {
      if (this.intervalId) {
        clearInterval(this.intervalId);
        this.intervalId = null;
      }

      if (this.httpServer) {
        this.httpServer.close(() => {
          resolve();
        });
      } else {
        resolve();
      }
    });
  }

  private handleRequest(req: IncomingMessage, res: ServerResponse): void {
    const url = new URL(req.url ?? "/", "http://localhost");

    switch (url.pathname) {
      case "/health": {
        this.handleHealth(res);
        break;
      }

      case "/announcements": {
        this.handleGetAnnouncements(req, res);
        break;
      }

      case "/subscribe": {
        this.handleSubscribe(res);
        break;
      }

      case "/unsubscribe": {
        this.handleUnsubscribe(res);
        break;
      }

      case "/events": {
        res.writeHead(400);
        res.end("WebSocket endpoint");
        break;
      }

      default: {
        res.writeHead(404);
        res.end("Not Found");
      }
    }
  }

  private handleHealth(res: ServerResponse): void {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        lastChecked: this.database.getLastChecked(),
        status: "ok",
        uptime: process.uptime(),
      }),
    );
  }

  private handleGetAnnouncements(
    req: IncomingMessage,
    res: ServerResponse,
  ): void {
    const queryString = req.url?.split("?")[1] ?? "";
    const parsedParams: unknown = queryString ? parse(queryString) : null;
    const urlParams: Record<string, unknown> =
      typeof parsedParams === "object" &&
      parsedParams !== null &&
      !Array.isArray(parsedParams)
        ? { ...parsedParams }
        : {};
    const rawParsers = urlParams["parsers"];
    const parsers = Array.isArray(rawParsers)
      ? rawParsers.filter(
          (parser): parser is string => typeof parser === "string",
        )
      : [];
    const rawAfter = urlParams["after"];
    const after = Number.parseInt(
      typeof rawAfter === "string" ? rawAfter : "0",
      10,
    );
    const announcements = this.database.getAnnouncements({
      after,
      parsers: parsers.length > 0 ? parsers : [],
    });

    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(announcements));
  }

  private handleSubscribe(res: ServerResponse): void {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        message: "Subscription registered (requires authentication)",
      }),
    );
  }

  private handleUnsubscribe(res: ServerResponse): void {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        message: "Unsubscription registered (requires authentication)",
      }),
    );
  }

  private handleWebSocket(ws: WebSocket): void {
    let subscribedParsers: string[] = [];

    ws.on("message", (data: Buffer) => {
      try {
        const parsedMessage: unknown = JSON.parse(data.toString());
        const message: Record<string, unknown> =
          typeof parsedMessage === "object" &&
          parsedMessage !== null &&
          !Array.isArray(parsedMessage)
            ? { ...parsedMessage }
            : {};

        if (message["type"] === "subscribe") {
          const rawParsers = message["parsers"];
          subscribedParsers = Array.isArray(rawParsers)
            ? rawParsers.filter(
                (parser): parser is string => typeof parser === "string",
              )
            : [];
          logWebsocket(`Client subscribed to: ${subscribedParsers.join(", ")}`);

          const unread = this.database.getAnnouncements({
            parsers: subscribedParsers,
          });
          ws.send(
            JSON.stringify({
              announcements: unread,
              type: "sync",
            }),
          );
        } else if (message["type"] === "unsubscribe") {
          subscribedParsers = [];
          logWebsocket("Client unsubscribed");
        }
      } catch (error) {
        console.error("[WebSocket] Invalid message:", error);
      }
    });

    ws.on("close", () => {
      logWebsocket("Client disconnected");
    });

    ws.on("error", (error: Error) => {
      console.error("[WebSocket] Connection error:", error);
    });
  }

  private startAutoRefresh(): void {
    this.intervalId = setInterval(() => {
      void (async () => {
        logServer("Auto-refreshing announcements...");
        try {
          const announcements = await this.checker.refresh();
          this.database.addAnnouncements(announcements);
          this.database.updateLastChecked();
          await this.database.save();
          logServer(
            `Refreshed ${announcements.length.toString()} announcements`,
          );

          if (this.wss && this.wss.clients.size > 0) {
            const allAnnouncements = this.database.getAnnouncements();

            for (const client of this.wss.clients) {
              try {
                client.send(
                  JSON.stringify({
                    announcements: allAnnouncements,
                    type: "updates",
                  }),
                );
              } catch (error) {
                console.error("[Server] Failed to send updates:", error);
              }
            }
          }
        } catch (error) {
          console.error("[Server] Error during refresh:", error);
        }
      })();
    }, SCHEDULE_INTERVAL);
  }
}
