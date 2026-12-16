import crypto from "node:crypto";
import { serve } from "@hono/node-server";
import { createApp } from "@/infrastructure/http/server";

const parsedPort = Number.parseInt(process.env.PORT ?? "3456", 10);
const port = Number.isInteger(parsedPort) && parsedPort > 0 ? parsedPort : 3456;
const sessionToken = crypto.randomBytes(32).toString("hex");

const app = createApp({
  sessionToken,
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
