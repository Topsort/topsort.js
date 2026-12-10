import { beforeEach, describe, expect, it, mock } from "bun:test";

const store = new Map<string, string>();

mock.module("@react-native-async-storage/async-storage", () => ({
  default: {
    async getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    async setItem(key: string, value: string) {
      store.set(key, value);
    },
    async removeItem(key: string) {
      store.delete(key);
    },
    async getAllKeys() {
      return [...store.keys()];
    },
  },
}));

import { createAsyncStorageAdapter } from "../src/queue/storage/async-storage";

describe("createAsyncStorageAdapter", () => {
  beforeEach(() => {
    store.clear();
  });

  it("reads and writes through the AsyncStorage peer", async () => {
    const adapter = createAsyncStorageAdapter();

    expect(await adapter.getItem("missing")).toBeNull();
    await adapter.setItem("topsort.event.1", "body");
    expect(await adapter.getItem("topsort.event.1")).toBe("body");
    expect(await adapter.getAllKeys()).toEqual(["topsort.event.1"]);

    await adapter.removeItem("topsort.event.1");
    expect(await adapter.getItem("topsort.event.1")).toBeNull();
    expect(await adapter.getAllKeys()).toEqual([]);
  });
});
