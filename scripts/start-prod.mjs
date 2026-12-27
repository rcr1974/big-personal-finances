import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const serverEntry = path.resolve(ROOT, "dist", "server", "entry.js");

if (!fs.existsSync(serverEntry)) {
  console.error(
    "[cierre] No se encontró dist/server/entry.js. Ejecuta 'pnpm build' primero.",
  );
  process.exit(1);
}

const cleanEnv = {
  ...process.env,
  NODE_ENV: "production",
  SERVE_STATIC: "true",
};
delete cleanEnv.CIERRE_FAKE_MARKET_DATA;
delete cleanEnv.CIERRE_ALLOW_FAKE_IN_PROD;
delete cleanEnv.NODE_OPTIONS;

const child = spawn(process.execPath, [serverEntry], {
  cwd: ROOT,
  stdio: "inherit",
  env: cleanEnv,
});

const forwardSignal = (signal) => {
  if (child.exitCode === null && !child.killed) {
    child.kill(signal);
  }
};

process.on("SIGINT", () => forwardSignal("SIGINT"));
process.on("SIGTERM", () => forwardSignal("SIGTERM"));

child.once("error", (error) => {
  console.error("[cierre] No se pudo iniciar el servidor local:", error.message);
  process.exit(1);
});

child.once("exit", (code, signal) => {
  if (signal !== null) {
    process.exit(1);
  }
  process.exit(code ?? 0);
});
