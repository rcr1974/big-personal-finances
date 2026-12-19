import crypto from "node:crypto";
import path from "node:path";
import { serve, type ServerType } from "@hono/node-server";
import { createContainer } from "@/infrastructure/di/container";
import { createApp } from "@/infrastructure/http/server";

function closeHttpServer(server: ServerType): Promise<void> {
  return new Promise((resolve) => {
    const forceCloseTimer = setTimeout(() => {
      if ("closeAllConnections" in server) {
        server.closeAllConnections();
      }
      resolve();
    }, 1_500);
    forceCloseTimer.unref();

    server.close(() => {
      clearTimeout(forceCloseTimer);
      resolve();
    });

    if ("closeIdleConnections" in server) {
      server.closeIdleConnections();
    }
  });
}

async function main(): Promise<void> {
  const parsedPort = Number.parseInt(process.env.PORT ?? "3456", 10);
  const port =
    Number.isInteger(parsedPort) && parsedPort > 0 ? parsedPort : 3456;
  const databaseUrl = process.env.DATABASE_URL ?? "file:data/finanzas.db";
  const serveStaticEnabled = process.env.SERVE_STATIC === "true";
  const staticDir = serveStaticEnabled
    ? path.resolve(process.cwd(), "dist", "web")
    : undefined;
  const sessionToken = crypto.randomBytes(32).toString("hex");

  const container = await createContainer({ databaseUrl });

  let server: ServerType | null = null;
  let isShuttingDown = false;

  async function gracefulShutdown(reason: string): Promise<void> {
    if (isShuttingDown) {
      return;
    }
    isShuttingDown = true;
    console.log(`[cierre-api] Iniciando cierre ordenado (${reason})...`);

    try {
      if (server !== null) {
        await closeHttpServer(server);
      }
    } catch (error: unknown) {
      console.error("[cierre-api] Error cerrando el servidor HTTP:", error);
    }

    try {
      await container.close();
    } catch (error: unknown) {
      console.error("[cierre-api] Error cerrando la base de datos:", error);
    }

    process.exit(0);
  }

  const app = createApp({
    sessionToken,
    container,
    allowedPort: port,
    allowTestHost: false,
    onShutdown: () => gracefulShutdown("POST /api/shutdown"),
    ...(staticDir !== undefined ? { staticDir } : {}),
  });

  server = serve(
    {
      fetch: app.fetch,
      hostname: "127.0.0.1",
      port,
    },
    (info) => {
      const modeLabel = serveStaticEnabled ? "producción (API + dist/web)" : "desarrollo (API)";
      console.log(
        `[cierre-api] Servidor escuchando en http://127.0.0.1:${info.port} [${modeLabel}]`,
      );
    },
  );

  process.once("SIGINT", () => {
    void gracefulShutdown("SIGINT");
  });
  process.once("SIGTERM", () => {
    void gracefulShutdown("SIGTERM");
  });
}

void main().catch((error: unknown) => {
  console.error("[cierre-api] Error iniciando el servidor:", error);
  process.exit(1);
});
