import crypto from "node:crypto";
import { serve } from "@hono/node-server";
import { createContainer } from "@/infrastructure/di/container";
import { createApp } from "@/infrastructure/http/server";

async function main(): Promise<void> {
  const parsedPort = Number.parseInt(process.env.PORT ?? "3456", 10);
  const port =
    Number.isInteger(parsedPort) && parsedPort > 0 ? parsedPort : 3456;
  const databaseUrl = process.env.DATABASE_URL ?? "file:data/finanzas.db";
  const sessionToken = crypto.randomBytes(32).toString("hex");

  const container = await createContainer({ databaseUrl });
  const app = createApp({
    sessionToken,
    container,
    allowedPort: port,
    allowTestHost: false,
  });

  serve(
    {
      fetch: app.fetch,
      hostname: "127.0.0.1",
      port,
    },
    (info) => {
      console.log(
        `[cierre-api] Servidor escuchando en http://127.0.0.1:${info.port}`,
      );
    },
  );
}

void main().catch((error: unknown) => {
  console.error("[cierre-api] Error iniciando el servidor:", error);
  process.exit(1);
});
