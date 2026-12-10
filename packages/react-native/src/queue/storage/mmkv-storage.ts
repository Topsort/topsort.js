import type { EventStorageAdapter } from "../types";

type MMKVOptions = { id?: string; encryptionKey?: string };

type MMKVLike = {
  getString(key: string): string | undefined;
  set(key: string, value: string): void;
  delete?: (key: string) => void;
  remove?: (key: string) => boolean;
  getAllKeys(): string[];
};

type MMKVModule = {
  MMKV?: new (options?: MMKVOptions) => MMKVLike;
  createMMKV?: (options?: MMKVOptions) => MMKVLike;
};

export interface MMKVStorageOptions {
  /** MMKV instance id. Defaults to `"topsort-events"`. */
  id?: string;
  /**
   * When set, uses MMKV's AES encryption — the practical analog of Android
   * `EncryptedSharedPreferences`. Omit for plaintext MMKV.
   */
  encryptionKey?: string;
}

const MISSING_MMKV =
  "@topsort/react-native-sdk: createMMKVStorageAdapter requires react-native-mmkv.";
const UNSUPPORTED_MMKV =
  "@topsort/react-native-sdk: unsupported react-native-mmkv version: instance has neither remove nor delete.";

function loadMMKV(): (options?: MMKVOptions) => MMKVLike {
  let mod: MMKVModule;
  try {
    mod = require("react-native-mmkv") as MMKVModule;
  } catch {
    throw new Error(MISSING_MMKV);
  }

  if (typeof mod.createMMKV === "function") {
    const createMMKV = mod.createMMKV;
    return (options) => createMMKV(options);
  }
  if (typeof mod.MMKV === "function") {
    const MMKV = mod.MMKV;
    return (options) => new MMKV(options);
  }
  throw new Error(MISSING_MMKV);
}

function removeKey(storage: MMKVLike, key: string): void {
  if (typeof storage.remove === "function") {
    storage.remove(key);
    return;
  }
  if (typeof storage.delete === "function") {
    storage.delete(key);
    return;
  }
  throw new Error(UNSUPPORTED_MMKV);
}

/**
 * Optional encrypted (or plaintext) MMKV-backed adapter.
 * Prefer this over AsyncStorage when matching Android's encrypted-cache posture.
 *
 * react-native-mmkv 2/3 export an `MMKV` class whose delete method is `delete`.
 * 4.x exports `createMMKV()` and renamed that method to `remove`.
 */
export function createMMKVStorageAdapter(options: MMKVStorageOptions = {}): EventStorageAdapter {
  const open = loadMMKV();
  const storage = open({
    id: options.id ?? "topsort-events",
    encryptionKey: options.encryptionKey,
  });

  return {
    async getItem(key) {
      return storage.getString(key) ?? null;
    },
    async setItem(key, value) {
      storage.set(key, value);
    },
    async removeItem(key) {
      removeKey(storage, key);
    },
    async getAllKeys() {
      return storage.getAllKeys();
    },
  };
}
