import { afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { AppError, type Auction, baseURL, endpoints } from "@topsort/sdk-core";
import { HttpResponse, http } from "msw";
import { TopsortClient } from "../src";
import {
  mswServer,
  returnAuctionSuccess,
  returnError,
  returnStatus,
} from "../src/constants/handlers.constant";
import { platformMock } from "./platform-mock";

describe("createAuction", () => {
  let topsortClient: TopsortClient;
  beforeAll(() => mswServer.listen());
  afterEach(() => mswServer.resetHandlers());
  beforeEach(() => {
    platformMock.OS = "ios";
    topsortClient = new TopsortClient({ apiKey: "apiKey" });
  });

  it("should handle authentication error", async () => {
    returnStatus(401, `${baseURL}/${endpoints.auctions}`);
    await expect(topsortClient.createAuction({} as Auction)).rejects.toEqual({
      status: 401,
      retry: false,
      statusText: "Unauthorized",
      body: {},
    });
  });

  it("should handle retryable error", async () => {
    returnStatus(429, `${baseURL}/${endpoints.auctions}`);
    await expect(topsortClient.createAuction({} as Auction)).rejects.toEqual({
      status: 429,
      retry: true,
      statusText: "Too Many Requests",
      body: {},
    });
  });

  it("should handle server error", async () => {
    returnStatus(500, `${baseURL}/${endpoints.auctions}`);
    await expect(topsortClient.createAuction({} as Auction)).rejects.toEqual({
      status: 500,
      retry: true,
      statusText: "Internal Server Error",
      body: {},
    });
  });

  it("should handle custom url", async () => {
    returnAuctionSuccess(`https://demo.api.topsort.com/${endpoints.auctions}`);
    topsortClient = new TopsortClient({
      apiKey: "apiKey",
      host: "https://demo.api.topsort.com",
    });

    await expect(topsortClient.createAuction({} as Auction)).resolves.toEqual({
      results: [
        {
          resultType: "listings",
          winners: [],
          error: false,
        },
        {
          resultType: "banners",
          winners: [],
          error: false,
        },
      ],
    });
  });

  it("should handle fetch error", async () => {
    returnError(`${baseURL}/${endpoints.auctions}`);
    expect(async () => topsortClient.createAuction({} as Auction)).toThrow(AppError);
  });

  it("should handle invalid URL error", async () => {
    const invalidHost = "invalid-url";
    topsortClient = new TopsortClient({ apiKey: "apiKey", host: invalidHost });
    expect(async () => topsortClient.createAuction({} as Auction)).toThrow(AppError);
  });

  it("should handle success auction with timeout", async () => {
    returnAuctionSuccess(`${baseURL}/${endpoints.auctions}`);
    topsortClient = new TopsortClient({
      apiKey: "apiKey",
      host: baseURL,
      timeout: 50,
    });

    await expect(topsortClient.createAuction({} as Auction)).resolves.toEqual({
      results: [
        {
          resultType: "listings",
          winners: [],
          error: false,
        },
        {
          resultType: "banners",
          winners: [],
          error: false,
        },
      ],
    });
  });

  it("should handle custom fetchOptions", async () => {
    returnAuctionSuccess(`${baseURL}/${endpoints.auctions}`);
    topsortClient = new TopsortClient({
      apiKey: "apiKey",
      host: baseURL,
      fetchOptions: { cache: "no-cache" },
    });

    await expect(topsortClient.createAuction({} as Auction)).resolves.toEqual({
      results: [
        {
          resultType: "listings",
          winners: [],
          error: false,
        },
        {
          resultType: "banners",
          winners: [],
          error: false,
        },
      ],
    });
  });

  it("fills omitted auction device on the wire", async () => {
    let body: Auction | undefined;
    mswServer.use(
      http.post(`${baseURL}/${endpoints.auctions}`, async ({ request }) => {
        body = (await request.json()) as Auction;
        return HttpResponse.json({ results: [] });
      }),
    );

    const request: Auction = {
      auctions: [
        { type: "listings", slots: 1, products: { ids: ["p-1"] } },
        { type: "banners", slots: 1, slotId: "home", device: "desktop" },
      ],
    };

    await topsortClient.createAuction(request);

    expect((body?.auctions[0] as { device?: string } | undefined)?.device).toBe("mobile");
    expect(body?.auctions[1]?.device).toBe("desktop");
    expect((request.auctions[0] as { device?: string }).device).toBeUndefined();
    expect(request.auctions[1]?.device).toBe("desktop");
  });

  it("fills desktop auction device on the wire for react-native-web", async () => {
    platformMock.OS = "web";
    let body: Auction | undefined;
    mswServer.use(
      http.post(`${baseURL}/${endpoints.auctions}`, async ({ request }) => {
        body = (await request.json()) as Auction;
        return HttpResponse.json({ results: [] });
      }),
    );

    await topsortClient.createAuction({
      auctions: [{ type: "banners", slots: 1, slotId: "home" }],
    });

    expect(body?.auctions[0]?.device).toBe("desktop");
  });
});
