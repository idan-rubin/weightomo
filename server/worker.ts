import type { AccountSession } from "../src/account.ts";

type Asset = readonly [contentType: string, body: string];
export type SiteAssets = Record<string, Asset>;

const privateHeaders = {
  "Cache-Control": "private, no-store",
  Vary: "Cookie, Authorization",
  "X-Content-Type-Options": "nosniff",
};

function accountForRequest(request: Request): AccountSession {
  const url = new URL(request.url);
  // Only Sites Dispatch verifies and supplies the identity headers. Generic/local hosts
  // remain a usable static preview and never treat client-sent identity as a session.
  if (url.protocol !== "https:" || !url.hostname.endsWith(".chatgpt.site")) {
    return { state: "unavailable" };
  }
  const id = request.headers.get("oai-authenticated-user-id")?.trim();
  const email = request.headers.get("oai-authenticated-user-email")?.trim();
  if (!id || !email) return { state: "signed-out" };

  const encoded = request.headers.get("oai-authenticated-user-full-name");
  let displayName = email;
  if (
    encoded &&
    request.headers.get("oai-authenticated-user-full-name-encoding") === "percent-encoded-utf-8"
  ) {
    try {
      displayName = decodeURIComponent(encoded).trim() || email;
    } catch {
      // Sites can still identify the user when a display name cannot be decoded.
    }
  }
  return { state: "signed-in", id, displayName };
}

/** Expose only the baked public assets and this request's own read-only profile. */
export function createSiteWorker(assets: SiteAssets) {
  return {
    fetch(request: Request): Response {
      const { pathname } = new URL(request.url);
      const path = pathname === "/" ? "/index.html" : pathname;
      const isAccount = path === "/api/account";
      if (!isAccount && !Object.hasOwn(assets, path)) return new Response(null, { status: 404 });
      if (request.method !== "GET" && request.method !== "HEAD") {
        return new Response(null, {
          status: 405,
          headers: { ...privateHeaders, Allow: "GET, HEAD" },
        });
      }
      if (isAccount) {
        const body = request.method === "GET" ? JSON.stringify(accountForRequest(request)) : null;
        return new Response(body, {
          headers: { ...privateHeaders, "Content-Type": "application/json; charset=utf-8" },
        });
      }
      const asset = assets[path];
      if (!asset) return new Response(null, { status: 404 });
      return new Response(request.method === "HEAD" ? null : asset[1], {
        headers: {
          "Content-Type": asset[0],
          "Cache-Control": "private, no-cache",
          "X-Content-Type-Options": "nosniff",
        },
      });
    },
  };
}
