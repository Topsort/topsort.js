import { beforeEach, describe, expect, it } from "bun:test";
import { createMockFetch } from "../e2e/mock-server";

const handle = createMockFetch();

function call(pathname: string, init?: RequestInit): Promise<Response> {
  return handle(new Request(`http://127.0.0.1${pathname}`, init));
}

beforeEach(async () => {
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

  it("rejects an unknown events mode", async () => {
    const response = await call("/__topsort_e2e/events?mode=later");
    expect(response.status).toBe(400);
  });
});
