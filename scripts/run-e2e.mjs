import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const E2E_PORT = 3457;
const E2E_BASE_URL = `http://127.0.0.1:${E2E_PORT}`;
const APP_IDENTITY = "cierre-personal-finances";
const E2E_DB_BASE = path.resolve(ROOT, "data", "e2e-test.db");
const E2E_DB_FILES = [
  E2E_DB_BASE,
  `${E2E_DB_BASE}-wal`,
  `${E2E_DB_BASE}-shm`,
];

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function cleanupE2eDatabase() {
  for (const filePath of E2E_DB_FILES) {
    for (let attempt = 0; attempt < 15; attempt += 1) {
      try {
        if (fs.existsSync(filePath)) {
          fs.rmSync(filePath, { force: true });
        }
        break;
      } catch (error) {
        if (attempt === 14) {
          console.error(
            `[e2e] No se pudo eliminar el archivo temporal ${filePath}:`,
            error,
          );
          throw error;
        }
        await delay(150);
      }
    }
  }
}

async function assertE2ePortFree() {
  try {
    const res = await fetch(`${E2E_BASE_URL}/api/health`, {
      signal: AbortSignal.timeout(1_500),
    });
    throw new Error(
      `[e2e] El puerto ${E2E_PORT} ya está ocupado (HTTP ${res.status}). Detén cualquier servidor activo en ${E2E_BASE_URL} antes de ejecutar E2E.`,
    );
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("[e2e]")) {
      throw error;
    }
    // Puerto libre (ECONNREFUSED esperado)
  }
}

async function waitForHealth(serverProc, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (serverProc.exitCode !== null) {
      throw new Error(
        `[e2e] El servidor E2E terminó prematuramente con código ${serverProc.exitCode}.`,
      );
    }
    try {
      const res = await fetch(`${E2E_BASE_URL}/api/health`);
      if (res.ok) {
        const body = await res.json();
        if (body?.status === "ok" && body?.app === APP_IDENTITY) {
          return;
        }
      }
    } catch {
      // Aún arrancando
    }
    await delay(200);
  }
  throw new Error(
    `[e2e] El servidor E2E no respondió en ${E2E_BASE_URL}/api/health tras ${timeoutMs}ms.`,
  );
}

async function requestGracefulShutdown() {
  try {
    const bootstrapRes = await fetch(`${E2E_BASE_URL}/api/auth/bootstrap`, {
      method: "POST",
      headers: {
        Origin: E2E_BASE_URL,
        "X-Cierre-Client": "web",
      },
    });
    const setCookie = bootstrapRes.headers.get("set-cookie");
    const cookiePair = setCookie ? setCookie.split(";")[0] : "";
    if (!cookiePair) {
      return false;
    }

    const shutdownRes = await fetch(`${E2E_BASE_URL}/api/shutdown`, {
      method: "POST",
      headers: {
        Origin: E2E_BASE_URL,
        "X-Cierre-Client": "web",
        Cookie: cookiePair,
      },
    });
    return shutdownRes.ok;
  } catch {
    return false;
  }
}

async function stopServerProcess(serverProc) {
  if (serverProc.exitCode !== null || serverProc.killed) {
    return;
  }

  const exitedPromise = new Promise((resolve) => {
    serverProc.once("exit", () => resolve(true));
  });

  await requestGracefulShutdown();

  const exitedGracefully = await Promise.race([
    exitedPromise,
    delay(3_000).then(() => false),
  ]);

  if (!exitedGracefully && serverProc.exitCode === null) {
    serverProc.kill();
    await Promise.race([exitedPromise, delay(2_000)]);
  }
}

function runPlaywright(playwrightCli, forwardedArgs) {
  return new Promise((resolve) => {
    const child = spawn(
      process.execPath,
      [playwrightCli, "test", ...forwardedArgs],
      {
        cwd: ROOT,
        stdio: "inherit",
        env: {
          ...process.env,
          E2E_EXTERNAL_SERVER: "true",
        },
      },
    );

    child.once("exit", (code) => {
      resolve(code ?? 1);
    });
    child.once("error", () => {
      resolve(1);
    });
  });
}

async function main() {
  const playwrightCli = path.resolve(
    ROOT,
    "node_modules",
    "@playwright",
    "test",
    "cli.js",
  );
  const serverEntry = path.resolve(ROOT, "dist", "server", "entry.js");

  if (!fs.existsSync(playwrightCli)) {
    console.error(
      "[e2e] No se encontró @playwright/test. Ejecuta 'pnpm install' primero.",
    );
    process.exit(1);
  }

  if (!fs.existsSync(serverEntry)) {
    console.error(
      "[e2e] No se encontró dist/server/entry.js. Ejecuta 'pnpm build' primero.",
    );
    process.exit(1);
  }

  await assertE2ePortFree();
  await cleanupE2eDatabase();

  const serverProc = spawn(process.execPath, [serverEntry], {
    cwd: ROOT,
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      NODE_ENV: "test",
      PORT: String(E2E_PORT),
      SERVE_STATIC: "true",
      DATABASE_URL: "file:data/e2e-test.db",
      CIERRE_DISABLE_BOOTSTRAP_NONCE: "true",
      CIERRE_FAKE_MARKET_DATA: "true",
      CIERRE_ALLOW_FAKE_IN_PROD: "true",
    },
  });

  let serverLogs = "";
  serverProc.stdout?.on("data", (chunk) => {
    serverLogs += chunk.toString();
  });
  serverProc.stderr?.on("data", (chunk) => {
    serverLogs += chunk.toString();
  });

  let exitCode = 1;
  try {
    await waitForHealth(serverProc);
    exitCode = await runPlaywright(playwrightCli, process.argv.slice(2));
  } catch (error) {
    console.error(error);
    if (serverLogs.trim().length > 0) {
      console.error("[e2e] Salida del servidor:\n" + serverLogs);
    }
    exitCode = 1;
  } finally {
    await stopServerProcess(serverProc);
    await assertE2ePortFree();
  await cleanupE2eDatabase();
  }

  process.exit(exitCode);
}

void main();
