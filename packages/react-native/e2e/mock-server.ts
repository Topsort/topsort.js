export type EventsMode = "ok" | "fail";

export type RecordedRequest = {
  path: string;
  status: number;
  headers: Record<string, string>;
  body: unknown;
};

const AUCTION_BODY = {
  results: [
    {
      resultType: "listings",
      winners: [
        {
          id: "winner-1",
          rank: 1,
          resolvedBidId: "bid-e2e",
          type: "product",
          campaignId: "campaign-e2e",
        },
      ],
      error: false,
    },
  ],
};

async function readMode(request: Request, url: URL): Promise<string | null> {
  const query = url.searchParams.get("mode");
  if (query) {
    return query;
  }
  if (request.method !== "POST") {
    return null;
  }
  try {
    const body = (await request.json()) as { mode?: unknown };
    return typeof body.mode === "string" ? body.mode : null;
  } catch {
    return null;
  }
}

function headerMap(request: Request): Record<string, string> {
  const headers: Record<string, string> = {};
  request.headers.forEach((value, key) => {
    headers[key] = value;
  });
  return headers;
}

async function readBody(request: Request): Promise<unknown> {
  const text = await request.text();
  if (!text) {
    return null;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

/** Local stand-in for POST /v2/auctions and POST /v2/events. */
export function createMockFetch(): (request: Request) => Promise<Response> {
  let eventsMode: EventsMode = "ok";
  let received: RecordedRequest[] = [];

  return async (request) => {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/health") {
      return new Response("ok");
    }

    if (url.pathname === "/__topsort_e2e/received" && request.method === "GET") {
      if (url.searchParams.get("reset") === "1") {
        received = [];
      }
      return Response.json({ requests: received });
    }

    if (url.pathname === "/__topsort_e2e/received" && request.method === "POST") {
      received = [];
      return Response.json({ requests: received });
    }

    if (
      url.pathname === "/__topsort_e2e/events" &&
      (request.method === "GET" || request.method === "POST")
    ) {
      const mode = await readMode(request, url);
      if (mode !== "ok" && mode !== "fail") {
        return Response.json({ error: "mode must be ok or fail" }, { status: 400 });
      }
      eventsMode = mode;
      return Response.json({ mode: eventsMode });
    }

    if (request.method === "POST" && url.pathname === "/v2/auctions") {
      const body = await readBody(request);
      received.push({ path: url.pathname, status: 200, headers: headerMap(request), body });
      return Response.json(AUCTION_BODY);
    }

    if (request.method === "POST" && url.pathname === "/v2/events") {
      const status = eventsMode === "fail" ? 503 : 204;
      const body = await readBody(request);
      received.push({ path: url.pathname, status, headers: headerMap(request), body });
      if (status === 503) {
        return new Response("unavailable", {
          status: 503,
          statusText: "Service Unavailable",
        });
      }
      return new Response(null, { status: 204 });
    }

    return new Response("not found", { status: 404 });
  };
}

export function startMockServer(port = 4010) {
  const fetch = createMockFetch();
  return Bun.serve({
    port,
    hostname: "0.0.0.0",
    fetch,
  });
}

if (import.meta.main) {
  const server = startMockServer(4010);
  console.log(`topsort e2e mock listening on ${server.port}`);
}
