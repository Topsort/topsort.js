import { afterAll, afterEach, beforeAll, describe, expect, it } from "bun:test";
import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import type { Event, Transport } from "../src";
import { APIClient, AppError, baseURL, endpoints, TopsortClient } from "../src";

const mswServer = setupServer();

const fetchTransport: Transport = {
  async request(url, init) {
    const response = await fetch(url, {
      method: init.method,
      headers: init.headers,
      body: init.body,
      signal: init.signal,
    });
    return {
      status: response.status,
      statusText: response.statusText,
      ok: response.ok,
      json: () => response.json(),
    };
  },
};

const auctionBody = { auctions: [] };
const auctionResult = {
  results: [{ resultType: "listings", winners: [], error: false }],
};

function client(
  config: ConstructorParameters<typeof TopsortClient>[0],
  options?: Partial<ConstructorParameters<typeof TopsortClient>[1]>,
) {
  return new TopsortClient(config, {
    transport: fetchTransport,
    sdkVersion: "1.2.3",
    ...options,
  });
}

beforeAll(() => mswServer.listen());
afterEach(() => mswServer.resetHandlers());
afterAll(() => mswServer.close());

describe("core TopsortClient", () => {
  it("runs an auction against the default host", async () => {
    mswServer.use(
      http.post(`${baseURL}/${endpoints.auctions}`, () => HttpResponse.json(auctionResult)),
    );

    await expect(client({ apiKey: "apiKey" }).createAuction(auctionBody)).resolves.toEqual(
      auctionResult,
    );
  });

  it("reports an event and appends userAgent to X-UA", async () => {
    let xUa: string | null = null;
    let authorization: string | null = null;
    mswServer.use(
      http.post(`${baseURL}/${endpoints.events}`, ({ request }) => {
        xUa = request.headers.get("X-UA");
        authorization = request.headers.get("Authorization");
        return new HttpResponse(null, { status: 204 });
      }),
    );

    await expect(
      client({ apiKey: "apiKey", userAgent: "MyApp/1.0" }).reportEvent({ impressions: [] }),
    ).resolves.toEqual({ ok: true, retry: false });

    expect(xUa).toBe("@topsort/sdk 1.2.3 MyApp/1.0");
    expect(authorization).toBe("Bearer apiKey");
  });

  it("uses the default package name when sdkPackageName is omitted", async () => {
    let xUa: string | null = null;
    mswServer.use(
      http.post(`https://demo.api.topsort.com/${endpoints.events}`, ({ request }) => {
        xUa = request.headers.get("X-UA");
        return new HttpResponse(null, { status: 204 });
      }),
    );

    const topsort = new TopsortClient(
      { apiKey: "apiKey", host: "https://demo.api.topsort.com" },
      { transport: fetchTransport, sdkVersion: "9.9.9" },
    );

    await expect(topsort.reportEvent({} as Event)).resolves.toEqual({ ok: true, retry: false });
    expect(xUa).toBe("@topsort/sdk 9.9.9");
  });

  it("returns retry for a retryable HTTP status and a network failure", async () => {
    mswServer.use(
      http.post(`${baseURL}/${endpoints.events}`, () =>
        HttpResponse.json({}, { status: 429, statusText: "Too Many Requests" }),
      ),
    );
    await expect(client({ apiKey: "apiKey" }).reportEvent({} as Event)).resolves.toEqual({
      ok: false,
      retry: true,
    });

    mswServer.use(http.post(`${baseURL}/${endpoints.events}`, () => HttpResponse.error()));
    await expect(client({ apiKey: "apiKey" }).reportEvent({} as Event)).resolves.toEqual({
      ok: false,
      retry: true,
    });
  });

  it("throws a non-retryable AppError for a 401", async () => {
    mswServer.use(
      http.post(`${baseURL}/${endpoints.events}`, () =>
        HttpResponse.json({}, { status: 401, statusText: "Unauthorized" }),
      ),
    );

    await expect(client({ apiKey: "apiKey" }).reportEvent({} as Event)).rejects.toEqual({
      status: 401,
      statusText: "Unauthorized",
      retry: false,
      body: {},
    });
  });

  it("rejects an empty api key before calling the network", async () => {
    await expect(client({ apiKey: "" }).reportEvent({} as Event)).rejects.toBeInstanceOf(AppError);
    await expect(client({ apiKey: "" }).createAuction(auctionBody)).rejects.toEqual({
      status: 401,
      statusText: "API Key is required.",
      retry: false,
      body: {},
    });
  });

  it("preserves an invalid URL as a non-retryable AppError", async () => {
    await expect(
      client({ apiKey: "apiKey", host: "not a url" }).createAuction(auctionBody),
    ).rejects.toEqual({
      status: 400,
      statusText: "Invalid URL",
      retry: false,
      body: expect.objectContaining({ error: expect.stringContaining("Invalid URL") }),
    });
  });
});

describe("APIClient transport failures", () => {
  it("labels a non-Error throw as an unknown retryable failure", async () => {
    const transport: Transport = {
      async request() {
        throw "socket hangup";
      },
    };
    const apiClient = new APIClient(transport, "1.2.3");

    await expect(
      apiClient.post(`${baseURL}/${endpoints.events}`, {}, { apiKey: "apiKey" }),
    ).rejects.toEqual({
      status: 500,
      statusText: "Internal Server Error",
      retry: true,
      body: "Unknown error",
    });
  });

  it("aborts immediately when the caller signal is already aborted", async () => {
    const caller = new AbortController();
    caller.abort();
    mswServer.use(
      http.post(`${baseURL}/${endpoints.events}`, async () => {
        await new Promise((resolve) => setTimeout(resolve, 2_000));
        return new HttpResponse(null, { status: 204 });
      }),
    );

    const apiClient = new APIClient(fetchTransport, "1.2.3");
    await expect(
      apiClient.post(
        `${baseURL}/${endpoints.events}`,
        {},
        {
          apiKey: "apiKey",
          timeout: 5_000,
          fetchOptions: { signal: caller.signal },
        },
      ),
    ).rejects.toEqual({
      status: 500,
      statusText: "Internal Server Error",
      retry: true,
      body: expect.any(String),
    });
  });
});
