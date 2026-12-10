import { describe, expect, it, mock } from "bun:test";
import { emitAppState, resetAppStateListeners } from "./platform-mock";

const netInfoListeners = new Set<(state: { isConnected: boolean | null }) => void>();
let netState: { isConnected: boolean | null } = { isConnected: true };

mock.module("@react-native-community/netinfo", () => ({
  fetch: async () => netState,
  addEventListener: (listener: (state: { isConnected: boolean | null }) => void) => {
    netInfoListeners.add(listener);
    return () => {
      netInfoListeners.delete(listener);
    };
  },
}));

import {
  createDefaultAppStateSource,
  createDefaultConnectivitySource,
} from "../src/queue/platform";

describe("default platform sources", () => {
  it("treats a null NetInfo state as connected and forwards changes", async () => {
    netState = { isConnected: null };
    const source = createDefaultConnectivitySource();
    expect(await source.getIsConnected()).toBe(true);

    netState = { isConnected: false };
    expect(await source.getIsConnected()).toBe(false);

    const seen: boolean[] = [];
    const unsubscribe = source.subscribe((isConnected) => {
      seen.push(isConnected);
    });
    for (const listener of netInfoListeners) {
      listener({ isConnected: true });
    }
    unsubscribe();
    for (const listener of netInfoListeners) {
      listener({ isConnected: false });
    }

    expect(seen).toEqual([true]);
  });

  it("forwards AppState changes until the subscription is removed", () => {
    resetAppStateListeners();
    const source = createDefaultAppStateSource();
    const seen: string[] = [];
    const unsubscribe = source.subscribe((state) => {
      seen.push(state);
    });

    emitAppState("active");
    unsubscribe();
    emitAppState("background");

    expect(seen).toEqual(["active"]);
  });
});
