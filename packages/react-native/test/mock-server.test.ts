import { beforeEach, describe, expect, it } from "bun:test";
import { createMockFetch } from "../e2e/mock-server";

const handle = createMockFetch();

function call(pathname: string, init?: RequestInit): Promise<Response> {
  return handle(new Request(`http://127.0.0.1${pathname}`, init));
}

beforeEach(async () => {
  const reset = await call("/__topsort_e2e/received?reset=1");
  expect(reset.status).toBe(200);
  const response = await call("/__topsort_e2e/events?mode=ok");
  expect(response.status).toBe(200);
});

describe("e2e mock server", () => {
  it("returns a listings winner", async () => {
    const response = await call("/v2/auctions", { method: "POST", body: "{}" });
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      results: Array<{ winners: Array<{ id: string; resolvedBidId: string }> }>;
    };
    expect(body.results[0]?.winners[0]?.id).toBe("winner-1");
    expect(body.results[0]?.winners[0]?.resolvedBidId).toBe("bid-e2e");
  });

  it("accepts events, then returns 503 while the mode is fail", async () => {
    const ok = await call("/v2/events", { method: "POST", body: "{}" });
    expect(ok.status).toBe(204);

    const fail = await call("/__topsort_e2e/events", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mode: "fail" }),
    });
    expect(fail.status).toBe(200);

    const rejected = await call("/v2/events", { method: "POST", body: "{}" });
    expect(rejected.status).toBe(503);

    const reset = await call("/__topsort_e2e/events?mode=ok");
    expect(reset.status).toBe(200);
    const again = await call("/v2/events", { method: "POST", body: "{}" });
    expect(again.status).toBe(204);
  });

  it("records event requests and resets them", async () => {
    const sent = await call("/v2/events", {
      method: "POST",
      headers: {
        Authorization: "Bearer e2e-token",
        "X-UA": "@topsort/react-native-sdk 0.5.0 MaestroHarness/1",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        impressions: [{ resolvedBidId: "bid-e2e", deviceType: "mobile" }],
      }),
    });
    expect(sent.status).toBe(204);

    await call("/__topsort_e2e/events?mode=fail");
    const rejected = await call("/v2/events", {
      method: "POST",
      headers: {
        Authorization: "Bearer e2e-token",
        "X-UA": "@topsort/react-native-sdk 0.5.0 MaestroHarness/1",
      },
      body: JSON.stringify({
        impressions: [{ resolvedBidId: "bid-e2e", deviceType: "mobile" }],
      }),
    });
    expect(rejected.status).toBe(503);

    const recorded = await call("/__topsort_e2e/received");
    const body = (await recorded.json()) as {
      requests: Array<{
        path: string;
        status: number;
        headers: Record<string, string>;
        body: { impressions: Array<{ resolvedBidId: string; deviceType: string }> };
      }>;
    };
    expect(body.requests.map((item) => item.status)).toEqual([204, 503]);
    expect(body.requests[0]?.path).toBe("/v2/events");
    expect(body.requests[0]?.headers.authorization).toBe("Bearer e2e-token");
    expect(body.requests[0]?.headers["x-ua"]).toBe(
      "@topsort/react-native-sdk 0.5.0 MaestroHarness/1",
    );
    expect(body.requests[0]?.body.impressions[0]?.resolvedBidId).toBe("bid-e2e");
    expect(body.requests[0]?.body.impressions[0]?.deviceType).toBe("mobile");

    const cleared = await call("/__topsort_e2e/received", { method: "POST" });
    expect(cleared.status).toBe(200);
    const after = (await (await call("/__topsort_e2e/received")).json()) as {
      requests: unknown[];
    };
    expect(after.requests).toEqual([]);
  });

  it("rejects an unknown events mode", async () => {
    const response = await call("/__topsort_e2e/events?mode=later");
    expect(response.status).toBe(400);
  });
});
