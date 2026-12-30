interface WorkerAssetsBinding {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

export interface Env {
  ASSETS: WorkerAssetsBinding;
}

export const BASE_CSP_DIRECTIVES: readonly string[] = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' https://cdn.jsdelivr.net https://raw.githubusercontent.com",
  "connect-src 'none'",
  "media-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
];

export function buildContentSecurityPolicy(isHttps: boolean): string {
  const directives = isHttps
    ? [...BASE_CSP_DIRECTIVES, "upgrade-insecure-requests"]
    : [...BASE_CSP_DIRECTIVES];
  return directives.join("; ");
}

export function applySecurityHeaders(headers: Headers, url: URL): void {
  const isHttps = url.protocol === "https:";
  headers.set("Content-Security-Policy", buildContentSecurityPolicy(isHttps));
  headers.set("X-Frame-Options", "DENY");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=(), usb=(), accelerometer=(), gyroscope=(), magnetometer=()",
  );
  headers.set("Cross-Origin-Opener-Policy", "same-origin");
  headers.set("Cross-Origin-Resource-Policy", "same-origin");
  if (isHttps) {
    headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    let url: URL;
    try {
      url = new URL(request.url);
    } catch {
      const fallbackUrl = new URL("https://invalid.local/");
      const headers = new Headers({
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      });
      applySecurityHeaders(headers, fallbackUrl);
      return new Response("Bad Request", { status: 400, headers });
    }

    try {
      if (request.method !== "GET" && request.method !== "HEAD") {
        const headers = new Headers({
          Allow: "GET, HEAD",
          "Cache-Control": "no-store",
          "Content-Type": "text/plain; charset=utf-8",
        });
        applySecurityHeaders(headers, url);
        return new Response("Method Not Allowed", { status: 405, headers });
      }

      const response = await env.ASSETS.fetch(request);
      const contentType = (response.headers.get("Content-Type") || "").toLowerCase();
      const isStaticAssetPath =
        url.pathname.startsWith("/portraits/") || url.pathname.startsWith("/assets/");

      if (isStaticAssetPath && contentType.startsWith("text/html")) {
        const headers = new Headers({
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-store",
        });
        applySecurityHeaders(headers, url);
        return new Response(request.method === "HEAD" ? null : "Not Found", {
          status: 404,
          headers,
        });
      }

      const headers = new Headers(response.headers);
      applySecurityHeaders(headers, url);

      if (response.status === 200 && isStaticAssetPath) {
        headers.set("Cache-Control", "public, max-age=31536000, immutable");
      } else if (
        response.status >= 200 &&
        response.status < 300 &&
        contentType.startsWith("text/html")
      ) {
        headers.set("Cache-Control", "public, max-age=0, must-revalidate");
      } else if (response.status >= 400) {
        headers.set("Cache-Control", "no-store");
      }

      return new Response(request.method === "HEAD" ? null : response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    } catch (error) {
      console.error(
        JSON.stringify({
          message: "worker_fetch_error",
          pathname: url.pathname,
          error: error instanceof Error ? error.message : String(error),
        }),
      );
      const headers = new Headers({
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      });
      applySecurityHeaders(headers, url);
      return new Response(request.method === "HEAD" ? null : "Internal Server Error", {
        status: 500,
        headers,
      });
    }
  },
};

