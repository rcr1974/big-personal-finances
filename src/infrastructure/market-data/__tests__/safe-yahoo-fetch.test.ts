import { describe, expect, it, vi } from "vitest";
import { ExternalMarketDataError } from "@/domain/errors/DomainError";
import {
  MAX_YAHOO_REDIRECTS,
  MAX_YAHOO_RESPONSE_BYTES,
  assertAllowedYahooUrl,
  createSafeYahooFetch,
} from "@/infrastructure/market-data/safe-yahoo-fetch";

describe("safeYahooFetch — protección anti-SSRF y tope de respuesta (SEC-08 / SEC-22)", () => {
  it("acepta únicamente URLs HTTPS hacia hosts Yahoo allowlisted sin credenciales ni puertos no estándar", () => {
    const allowed = [
      "https://query1.finance.yahoo.com/v8/finance/chart/VWCE.DE",
      "https://query2.finance.yahoo.com/v1/finance/search?q=VWCE",
      "https://finance.yahoo.com/quote/AAPL",
      "https://fc.yahoo.com/",
      "https://consent.yahoo.com/v2/collectConsent",
      "https://guce.yahoo.com/consent",
      "https://query1.finance.yahoo.com:443/v8/finance/chart/AAPL",
    ];
    for (const url of allowed) {
      expect(assertAllowedYahooUrl(url).hostname).toContain("yahoo.com");
    }

    const blocked = [
      "http://query1.finance.yahoo.com/v8/finance/chart/VWCE.DE",
      "https://evil.com/v8/finance/chart/VWCE.DE",
      "https://finance.yahoo.com.evil.com/quote/AAPL",
      "https://127.0.0.1:3456/api/health",
      "https://user:pass@query1.finance.yahoo.com/v8/finance/chart/AAPL",
      "https://query1.finance.yahoo.com:8443/v8/finance/chart/AAPL",
      "file:///etc/passwd",
    ];
    for (const url of blocked) {
      expect(() => assertAllowedYahooUrl(url)).toThrow(ExternalMarketDataError);
    }
  });

  it("fuerza redirect='manual', sigue redirecciones allowlisted hasta el máximo y bloquea redirecciones a hosts externos o bucles", async () => {
    const calls: Array<{ url: string; redirect: RequestRedirect | undefined }> =
      [];
    const baseFetch = vi.fn<typeof fetch>(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      calls.push({ url, redirect: init?.redirect });

      if (url === "https://query1.finance.yahoo.com/step1") {
        return new Response(null, {
          status: 302,
          headers: { location: "https://query2.finance.yahoo.com/step2" },
        });
      }
      if (url === "https://query2.finance.yahoo.com/step2") {
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url === "https://query1.finance.yahoo.com/evil-redirect") {
        return new Response(null, {
          status: 302,
          headers: { location: "http://169.254.169.254/latest/meta-data/" },
        });
      }
      if (url.startsWith("https://query1.finance.yahoo.com/loop")) {
        return new Response(null, {
          status: 302,
          headers: { location: "https://query1.finance.yahoo.com/loop" },
        });
      }
      return new Response("unexpected", { status: 500 });
    });

    const safeFetch = createSafeYahooFetch({ baseFetch });

    const okRes = await safeFetch("https://query1.finance.yahoo.com/step1");
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toEqual({ ok: true });
    expect(calls.every((c) => c.redirect === "manual")).toBe(true);

    await expect(
      safeFetch("https://query1.finance.yahoo.com/evil-redirect"),
    ).rejects.toThrow(ExternalMarketDataError);

    await expect(
      safeFetch("https://query1.finance.yahoo.com/loop"),
    ).rejects.toThrow(ExternalMarketDataError);
    expect(MAX_YAHOO_REDIRECTS).toBe(3);
  });

  it("en redirect='manual' (flujo getCrumb) permite devolver 302 a host Yahoo allowlisted pero bloquea 302 a host externo", async () => {
    const baseFetch = vi.fn<typeof fetch>(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("good")) {
        const headers = new Headers();
        headers.set("location", "https://guce.yahoo.com/consent");
        headers.append("set-cookie", "A=1; Path=/");
        headers.append("set-cookie", "B=2; Path=/");
        return new Response(null, { status: 302, headers });
      }
      return new Response(null, {
        status: 302,
        headers: { location: "https://attacker.example/steal" },
      });
    });

    const safeFetch = createSafeYahooFetch({ baseFetch });

    const goodRes = await safeFetch("https://finance.yahoo.com/good", {
      redirect: "manual",
    });
    expect(goodRes.status).toBe(302);
    expect(goodRes.headers.get("location")).toBe(
      "https://guce.yahoo.com/consent",
    );
    expect(goodRes.headers.getSetCookie()).toHaveLength(2);

    await expect(
      safeFetch("https://finance.yahoo.com/bad", { redirect: "manual" }),
    ).rejects.toThrow(ExternalMarketDataError);
  });

  it("corta respuestas que superan el límite por Content-Length o en streaming", async () => {
    const smallLimit = 64;
    const baseFetch = vi.fn<typeof fetch>(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("content-length")) {
        return new Response("short", {
          status: 200,
          headers: { "content-length": String(smallLimit + 10) },
        });
      }
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new Uint8Array(40).fill(65));
          controller.enqueue(new Uint8Array(40).fill(66));
          controller.close();
        },
      });
      return new Response(stream, { status: 200 });
    });

    const safeFetch = createSafeYahooFetch({
      baseFetch,
      maxResponseBytes: smallLimit,
    });

    await expect(
      safeFetch("https://query1.finance.yahoo.com/content-length"),
    ).rejects.toThrow(ExternalMarketDataError);

    const streamRes = await safeFetch("https://query1.finance.yahoo.com/stream");
    await expect(streamRes.text()).rejects.toThrow(ExternalMarketDataError);
    expect(MAX_YAHOO_RESPONSE_BYTES).toBe(5 * 1024 * 1024);
  });
});
