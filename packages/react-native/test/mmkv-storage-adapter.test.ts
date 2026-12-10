import { describe, expect, it, mock } from "bun:test";

type MMKVInstance = {
  options?: { id?: string; encryptionKey?: string };
  store: Map<string, string>;
};

const instances: MMKVInstance[] = [];

mock.module("react-native-mmkv", () => ({
  MMKV: class {
    store = new Map<string, string>();
    constructor(public options?: { id?: string; encryptionKey?: string }) {
      instances.push(this);
    }
    getString(key: string) {
      return this.store.get(key);
    }
    set(key: string, value: string) {
      this.store.set(key, value);
    }
    delete(key: string) {
      this.store.delete(key);
    }
    getAllKeys() {
      return [...this.store.keys()];
    }
  },
}));

import { createMMKVStorageAdapter } from "../src/queue/storage/mmkv-storage";

describe("createMMKVStorageAdapter", () => {
  it("passes the id and encryption key through to MMKV", async () => {
    const adapter = createMMKVStorageAdapter({
      id: "custom-events",
      encryptionKey: "secret",
    });

    expect(instances.at(-1)?.options).toEqual({
      id: "custom-events",
      encryptionKey: "secret",
    });
    await adapter.setItem("a", "1");
    expect(await adapter.getItem("a")).toBe("1");
    expect(await adapter.getItem("missing")).toBeNull();
    expect(await adapter.getAllKeys()).toEqual(["a"]);
    await adapter.removeItem("a");
    expect(await adapter.getAllKeys()).toEqual([]);
  });

  it("defaults the MMKV id when no options are passed", () => {
    createMMKVStorageAdapter();
    expect(instances.at(-1)?.options).toEqual({
      id: "topsort-events",
      encryptionKey: undefined,
    });
  });
});
