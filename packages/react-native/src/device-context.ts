import type { Auction, DeviceType, Event } from "@topsort/sdk-core";

type DeviceContextItem = { deviceType?: DeviceType };

/** ios/android are mobile. web/windows/macos are desktop. Anything else stays unset. */
function deviceTypeForPlatform(os: string | undefined): DeviceType | undefined {
  if (os === "ios" || os === "android") {
    return "mobile";
  }
  if (os === "web" || os === "windows" || os === "macos") {
    return "desktop";
  }
  return undefined;
}

function readPlatformOS(): string | undefined {
  try {
    const reactNative = require("react-native") as { Platform?: { OS?: unknown } };
    const os = reactNative.Platform?.OS;
    return typeof os === "string" ? os : undefined;
  } catch {
    return undefined;
  }
}

function fillDeviceType<T extends DeviceContextItem>(
  items: T[] | undefined,
  deviceType: DeviceType | undefined,
): T[] | undefined {
  // A plain-JS caller can pass a non-array or a null item. Leave those alone so the
  // events API still answers 400, instead of throwing here and getting the event queued.
  if (!Array.isArray(items)) {
    return items;
  }

  return items.map((item) => {
    if (item == null || typeof item !== "object") {
      return item;
    }
    if (item.deviceType != null || deviceType == null) {
      return item;
    }
    return { ...item, deviceType };
  });
}

/**
 * Copy an event, filling an omitted `deviceType` from `Platform.OS`.
 * An explicit caller value is preserved. The input event is not mutated.
 */
export function applyDeviceContext(event: Event): Event {
  const deviceType = deviceTypeForPlatform(readPlatformOS());
  return {
    ...event,
    clicks: fillDeviceType(event.clicks, deviceType),
    impressions: fillDeviceType(event.impressions, deviceType),
    pageviews: fillDeviceType(event.pageviews, deviceType),
    purchases: fillDeviceType(event.purchases, deviceType),
    renders: fillDeviceType(event.renders, deviceType),
  };
}

function fillAuctionDevice<T>(item: T, device: DeviceType | undefined): T {
  if (item == null || typeof item !== "object") {
    return item;
  }
  const record = item as T & { device?: DeviceType };
  if (record.device != null || device == null) {
    return item;
  }
  return { ...record, device };
}

/**
 * Copy an auction request, filling an omitted `device` from `Platform.OS`.
 * An explicit caller value is preserved. The input request is not mutated.
 */
export function applyAuctionDevice(auction: Auction): Auction {
  if (auction == null || typeof auction !== "object" || !Array.isArray(auction.auctions)) {
    return auction;
  }
  const device = deviceTypeForPlatform(readPlatformOS());
  return {
    ...auction,
    auctions: auction.auctions.map((item) => fillAuctionDevice(item, device)),
  };
}
