import type { AccountSession } from "../web/account.ts";
import { JournalStore, type JournalDB } from "./journal.ts";
import {
  isRecord,
  JournalError,
  readJsonBody,
  validDate,
  validDay,
  validMonth,
  validRevision,
} from "./journal-schema.ts";
import { handleJournalMcp } from "./mcp.ts";

type Asset = readonly [contentType: string, body: string];
export type SiteAssets = Record<string, Asset>;

const privateHeaders = {
  "Cache-Control": "private, no-store",
  Vary: "Cookie, Authorization",
  "X-Content-Type-Options": "nosniff",
};

function json(value: unknown, status = 200): Response {
  return Response.json(value, { status, headers: privateHeaders });
}

function methodNotAllowed(allow: string): Response {
  return new Response(null, { status: 405, headers: { ...privateHeaders, Allow: allow } });
}

function accountForRequest(request: Request): AccountSession {
  const url = new URL(request.url);
  // Sites Dispatch supplies the verified identity. Deploy this Worker only
  // behind that gateway. Local requests never establish a visitor session.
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

async function journalResponse(
  request: Request,
  url: URL,
  store: JournalStore,
  journalId: string,
): Promise<Response> {
  if (request.method === "GET") {
    return json({
      ...(await store.read(url.searchParams.get("from") ?? "", url.searchParams.get("to") ?? "")),
      journalId,
    });
  }
  if (request.method !== "PUT") return methodNotAllowed("GET, PUT");
  if (request.headers.get("Origin") !== url.origin)
    return json({ error: "Same-origin request required." }, 403);
  const data = await readJsonBody(request);
  if (!isRecord(data) || !validRevision(data.revision) || Object.keys(data).length !== 4)
    throw new JournalError(400, "Invalid journal update.");
  if (data.journalId !== journalId)
    throw new JournalError(409, "Your signed-in account has changed. Reload before saving.");
  if (validDate(data.date) && validDay(data.day))
    return json(await store.saveDay(data.date, data.day, data.revision));
  if (validMonth(data.month) && typeof data.goal === "number")
    return json(await store.saveGoal(data.month, data.goal, data.revision));
  throw new JournalError(400, "Invalid journal update.");
}

export function createSiteWorker(assets: SiteAssets) {
  return {
    async fetch(request: Request, env: { DB?: JournalDB } = {}): Promise<Response> {
      const url = new URL(request.url);
      const path = url.pathname;
      const account = accountForRequest(request);
      if (path === "/api/journal" || path === "/mcp") {
        const signedIn = account.state === "signed-in";
        const store = signedIn && env.DB ? new JournalStore(env.DB, account.id) : null;
        try {
          if (path === "/mcp") {
            if (signedIn && !store) return json({ error: "Journal storage unavailable." }, 503);
            return await handleJournalMcp(request, store);
          }
          if (!signedIn) return json({ error: "Sign in to open your journal." }, 401);
          if (!store) return json({ error: "Journal storage unavailable." }, 503);
          return await journalResponse(request, url, store, account.id);
        } catch (error) {
          if (error instanceof JournalError) return json({ error: error.message }, error.status);
          return json({ error: "Journal storage unavailable." }, 503);
        }
      }

      const isJournal = path === "/journal" || path === "/journal/";
      const isHome = path === "/" || path === "/index.html" || path === "/home.html";
      const assetPath = isJournal ? "/index.html" : isHome ? "/home.html" : path;
      const asset = Object.hasOwn(assets, assetPath) ? assets[assetPath] : undefined;
      if (path !== "/api/account" && !asset)
        return new Response(null, { status: 404, headers: privateHeaders });
      if (request.method !== "GET" && request.method !== "HEAD")
        return methodNotAllowed("GET, HEAD");
      if (isHome && account.state === "signed-in") {
        return new Response(null, {
          status: 302,
          headers: { ...privateHeaders, Location: "/journal" },
        });
      }
      if (path === "/api/account") {
        const body = request.method === "GET" ? JSON.stringify(account) : null;
        return new Response(body, {
          headers: { ...privateHeaders, "Content-Type": "application/json; charset=utf-8" },
        });
      }
      if (isJournal && account.state === "signed-out") {
        return new Response(null, {
          status: 302,
          headers: { ...privateHeaders, Location: "/signin-with-chatgpt?return_to=%2Fjournal" },
        });
      }
      if (!asset) return new Response(null, { status: 404 });
      return new Response(request.method === "HEAD" ? null : asset[1], {
        headers: {
          ...privateHeaders,
          "Content-Type": asset[0],
          "Cache-Control": isJournal ? "private, no-store" : "private, no-cache",
        },
      });
    },
  };
}
