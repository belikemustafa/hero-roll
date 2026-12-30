import { expect, test } from "@playwright/test";
import worker, { type Env } from "../worker/index";

function createMockEnv(
  handler: (request: Request) => Promise<Response> | Response,
): { env: Env; getCallCount: () => number } {
  let calls = 0;
  return {
    env: {
      ASSETS: {
        async fetch(input: RequestInfo | URL): Promise<Response> {
          calls++;
          const req = input instanceof Request ? input : new Request(input);
          return handler(req);
        },
      },
    },
    getCallCount: () => calls,
  };
}

test.describe("Cloudflare Worker security boundary", () => {
  test("sets strict security headers, HSTS, and upgrade-insecure-requests on HTTPS HTML", async () => {
    const { env } = createMockEnv(
      () =>
        new Response("<!doctype html><html></html>", {
          status: 200,
          headers: { "Content-Type": "text/html; charset=utf-8" },
        }),
    );

    const res = await worker.fetch(new Request("https://hero-roll.example/"), env);
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=0, must-revalidate");
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(res.headers.get("Cross-Origin-Opener-Policy")).toBe("same-origin");
    expect(res.headers.get("Cross-Origin-Resource-Policy")).toBe("same-origin");
    expect(res.headers.get("Strict-Transport-Security")).toBe(
      "max-age=31536000; includeSubDomains",
    );

    const csp = res.headers.get("Content-Security-Policy") ?? "";
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("upgrade-insecure-requests");
    expect(csp).not.toContain("'unsafe-inline'");
    expect(csp).not.toContain("'unsafe-eval'");
  });

  test("omits HSTS and upgrade-insecure-requests on plain HTTP local requests", async () => {
    const { env } = createMockEnv(
      () =>
        new Response("<!doctype html><html></html>", {
          status: 200,
          headers: { "Content-Type": "text/html; charset=utf-8" },
        }),
    );

    const res = await worker.fetch(new Request("http://127.0.0.1:4173/"), env);
    expect(res.status).toBe(200);
    expect(res.headers.get("Strict-Transport-Security")).toBeNull();
    expect(res.headers.get("Content-Security-Policy") ?? "").not.toContain(
      "upgrade-insecure-requests",
    );
  });

  test("stamps immutable caching on 200 static portraits and hashed assets", async () => {
    const { env } = createMockEnv((req) => {
      const pathname = new URL(req.url).pathname;
      if (pathname.startsWith("/portraits/")) {
        return new Response("webp-bytes", {
          status: 200,
          headers: { "Content-Type": "image/webp" },
        });
      }
      return new Response("console.log('ok');", {
        status: 200,
        headers: { "Content-Type": "application/javascript" },
      });
    });

    const portraitRes = await worker.fetch(
      new Request("https://hero-roll.example/portraits/spider-man.webp"),
      env,
    );
    expect(portraitRes.status).toBe(200);
    expect(portraitRes.headers.get("Cache-Control")).toBe(
      "public, max-age=31536000, immutable",
    );

    const assetRes = await worker.fetch(
      new Request("https://hero-roll.example/assets/index-abc123.js"),
      env,
    );
    expect(assetRes.status).toBe(200);
    expect(assetRes.headers.get("Cache-Control")).toBe(
      "public, max-age=31536000, immutable",
    );
  });

  test("blocks SPA HTML fallback cache poisoning on missing /portraits/* and /assets/*", async () => {
    const { env } = createMockEnv(
      () =>
        new Response("<!doctype html><html>spa-fallback</html>", {
          status: 200,
          headers: { "Content-Type": "text/html; charset=utf-8" },
        }),
    );

    const missingPortrait = await worker.fetch(
      new Request("https://hero-roll.example/portraits/does-not-exist.webp"),
      env,
    );
    expect(missingPortrait.status).toBe(404);
    expect(missingPortrait.headers.get("Cache-Control")).toBe("no-store");
    expect(missingPortrait.headers.get("X-Content-Type-Options")).toBe("nosniff");

    const missingAsset = await worker.fetch(
      new Request("https://hero-roll.example/assets/missing-chunk.js"),
      env,
    );
    expect(missingAsset.status).toBe(404);
    expect(missingAsset.headers.get("Cache-Control")).toBe("no-store");
  });

  test("sets Cache-Control: no-store on 4xx/5xx asset responses", async () => {
    const { env } = createMockEnv(
      () =>
        new Response("Not Found", {
          status: 404,
          headers: { "Content-Type": "text/plain" },
        }),
    );

    const res = await worker.fetch(new Request("https://hero-roll.example/assets/nope.js"), env);
    expect(res.status).toBe(404);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  test("rejects non-GET/HEAD methods with 405 without invoking ASSETS.fetch", async () => {
    const { env, getCallCount } = createMockEnv(() => new Response("should not run"));

    for (const method of ["POST", "PUT", "DELETE", "PATCH"]) {
      const res = await worker.fetch(new Request("https://hero-roll.example/", { method }), env);
      expect(res.status).toBe(405);
      expect(res.headers.get("Allow")).toBe("GET, HEAD");
      expect(res.headers.get("Cache-Control")).toBe("no-store");
      expect(res.headers.get("X-Frame-Options")).toBe("DENY");
    }
    expect(getCallCount()).toBe(0);
  });

  test("returns null body with security headers on HEAD requests", async () => {
    const { env } = createMockEnv(
      () =>
        new Response("<!doctype html><html>body</html>", {
          status: 200,
          headers: { "Content-Type": "text/html; charset=utf-8" },
        }),
    );

    const res = await worker.fetch(
      new Request("https://hero-roll.example/", { method: "HEAD" }),
      env,
    );
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("");
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=0, must-revalidate");
  });

  test("catches ASSETS.fetch errors and returns generic 500 without leaking internals", async () => {
    const { env } = createMockEnv(() => {
      throw new Error("internal-secret-binding-stack-trace");
    });

    const res = await worker.fetch(new Request("https://hero-roll.example/"), env);
    expect(res.status).toBe(500);
    const body = await res.text();
    expect(body).toBe("Internal Server Error");
    expect(body).not.toContain("internal-secret");
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
  });
});
