import { describe, expect, it } from "bun:test";
import { createAsyncStorageAdapter } from "../src/queue/storage/async-storage";
import { createMMKVStorageAdapter } from "../src/queue/storage/mmkv-storage";

describe("storage adapters without peers", () => {
  it("names the AsyncStorage peer when it is not installed", () => {
    expect(() => createAsyncStorageAdapter()).toThrow(
      "@topsort/react-native-sdk: offlineQueue requires @react-native-async-storage/async-storage, or pass offlineQueue.storage.",
    );
  });

  it("names the MMKV peer when it is not installed", () => {
    expect(() => createMMKVStorageAdapter()).toThrow(
      "@topsort/react-native-sdk: createMMKVStorageAdapter requires react-native-mmkv.",
    );
  });
});
