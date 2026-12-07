import { afterEach, describe, expect, it } from "bun:test";
import type { Auction, Event } from "@topsort/sdk-core";
import { applyAuctionDevice, applyDeviceContext } from "../src/device-context";
import { platformMock } from "./platform-mock";

const occurredAt = "2024-10-31T12:00:00Z";

function impression(): Event {
  return {
    impressions: [{ id: "imp-1", occurredAt, opaqueUserId: "user-1", resolvedBidId: "bid-1" }],
  };
}

describe("applyDeviceContext", () => {
  afterEach(() => {
    platformMock.OS = "ios";
  });

  it("fills mobile on ios and android, desktop on windows and macos", () => {
    for (const os of ["ios", "android"]) {
      platformMock.OS = os;
      expect(applyDeviceContext(impression()).impressions?.[0]?.deviceType).toBe("mobile");
    }

    for (const os of ["windows", "macos"]) {
      platformMock.OS = os;
      expect(applyDeviceContext(impression()).impressions?.[0]?.deviceType).toBe("desktop");
    }
  });

  it("leaves deviceType unset for web, an unknown platform, and a missing Platform", () => {
    for (const os of ["web", "visionos", undefined] as const) {
      platformMock.OS = os;
      const event = impression();
      const filled = applyDeviceContext(event);

      expect(filled.impressions?.[0]?.deviceType).toBeUndefined();
      expect(filled.impressions?.[0]).toBe(event.impressions?.[0]);
    }
  });

  it("fills omitted deviceType on every event list", () => {
    const event: Event = {
      impressions: [{ id: "imp-1", occurredAt, opaqueUserId: "user-1", resolvedBidId: "bid-1" }],
      clicks: [{ id: "click-1", occurredAt, opaqueUserId: "user-1", resolvedBidId: "bid-1" }],
      purchases: [
        {
          id: "purchase-1",
          occurredAt,
          opaqueUserId: "user-1",
          items: [{ productId: "p-1", quantity: 1, unitPrice: 2 }],
        },
      ],
      pageviews: [
        {
          id: "page-1",
          occurredAt,
          opaqueUserId: "user-1",
          page: { pageId: "home", type: "home", value: "/" },
        },
      ],
      renders: [{ id: "render-1", occurredAt, opaqueUserId: "user-1", resolvedBidId: "bid-1" }],
    };

    const filled = applyDeviceContext(event);

    expect(filled.impressions?.[0]?.deviceType).toBe("mobile");
    expect(filled.clicks?.[0]?.deviceType).toBe("mobile");
    expect(filled.purchases?.[0]?.deviceType).toBe("mobile");
    expect(filled.pageviews?.[0]?.deviceType).toBe("mobile");
    expect(filled.renders?.[0]?.deviceType).toBe("mobile");
    expect(event.impressions?.[0]?.deviceType).toBeUndefined();
  });

  it("keeps an explicit deviceType", () => {
    platformMock.OS = "android";
    const event: Event = {
      impressions: [
        {
          id: "imp-1",
          occurredAt,
          opaqueUserId: "user-1",
          resolvedBidId: "bid-1",
          deviceType: "desktop",
        },
      ],
      clicks: [
        {
          id: "click-1",
          occurredAt,
          opaqueUserId: "user-1",
          resolvedBidId: "bid-1",
          deviceType: "mobile",
        },
      ],
    };

    const filled = applyDeviceContext(event);

    expect(filled.impressions?.[0]?.deviceType).toBe("desktop");
    expect(filled.clicks?.[0]?.deviceType).toBe("mobile");
    expect(filled.impressions?.[0]).toBe(event.impressions?.[0]);
  });

  it("passes malformed lists and items through unchanged", () => {
    const event = {
      clicks: {},
      impressions: [null, "nope", { id: "imp-1", occurredAt, opaqueUserId: "user-1" }],
    } as unknown as Event;

    const filled = applyDeviceContext(event);

    expect(filled.clicks).toEqual({});
    expect(filled.impressions?.[0]).toBeNull();
    expect(filled.impressions?.[1]).toBe("nope");
    expect(filled.impressions?.[2]?.deviceType).toBe("mobile");
  });

  it("leaves absent lists absent", () => {
    const event: Event = {};
    const filled = applyDeviceContext(event);

    expect(filled.impressions).toBeUndefined();
    expect(filled.clicks).toBeUndefined();
    expect(filled.purchases).toBeUndefined();
    expect(filled.pageviews).toBeUndefined();
    expect(filled.renders).toBeUndefined();
  });

  it("fills omitted banner device from Platform.OS and leaves listings unchanged", () => {
    const request = (): Auction => ({
      auctions: [
        { type: "listings", slots: 1, products: { ids: ["p-1"] } },
        { type: "banners", slots: 1, slotId: "home" },
      ],
    });

    for (const [os, device] of [
      ["ios", "mobile"],
      ["android", "mobile"],
      ["windows", "desktop"],
      ["macos", "desktop"],
    ] as const) {
      platformMock.OS = os;
      const source = request();
      const filled = applyAuctionDevice(source);
      const banner = filled.auctions[1];

      expect(filled.auctions[0]).toBe(source.auctions[0]);
      expect("device" in source.auctions[0]).toBe(false);
      expect(banner?.type).toBe("banners");
      if (banner?.type !== "banners") {
        throw new Error("expected a banner auction");
      }
      expect(banner.device).toBe(device);
    }
  });

  it("leaves banner device unset for web, an unknown platform, and a missing Platform", () => {
    for (const os of ["web", "visionos", undefined] as const) {
      platformMock.OS = os;
      const request: Auction = {
        auctions: [
          { type: "listings", slots: 1, products: { ids: ["p-1"] } },
          { type: "banners", slots: 1, slotId: "home" },
        ],
      };
      const filled = applyAuctionDevice(request);
      const banner = filled.auctions[1];

      expect(filled.auctions[0]).toBe(request.auctions[0]);
      expect("device" in request.auctions[0]).toBe(false);
      expect(banner?.type).toBe("banners");
      if (banner?.type !== "banners") {
        throw new Error("expected a banner auction");
      }
      expect(banner.device).toBeUndefined();
      expect(banner).toBe(request.auctions[1]);
    }
  });

  it("keeps an explicit auction device", () => {
    platformMock.OS = "android";
    const request: Auction = {
      auctions: [{ type: "banners", slots: 1, slotId: "home", device: "desktop" }],
    };
    const filled = applyAuctionDevice(request);

    expect(filled.auctions[0]?.device).toBe("desktop");
    expect(filled.auctions[0]).toBe(request.auctions[0]);
  });

  it("passes a malformed auction list through unchanged", () => {
    const request = { auctions: {} } as unknown as Auction;
    expect(applyAuctionDevice(request).auctions).toEqual({});

    const withNull = { auctions: [null] } as unknown as Auction;
    expect(applyAuctionDevice(withNull).auctions[0]).toBeNull();
  });
});
