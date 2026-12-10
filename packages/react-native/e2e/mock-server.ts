export type EventsMode = "ok" | "fail";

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

/** Local stand-in for POST /v2/auctions and POST /v2/events. */
export function createMockFetch(): (request: Request) => Promise<Response> {
  let eventsMode: EventsMode = "ok";

  return async (request) => {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/health") {
      return new Response("ok");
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
      return Response.json(AUCTION_BODY);
    }

    if (request.method === "POST" && url.pathname === "/v2/events") {
      if (eventsMode === "fail") {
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
