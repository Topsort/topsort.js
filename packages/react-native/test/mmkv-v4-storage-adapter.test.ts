import { describe, expect, it } from "bun:test";

const adapterPath = `${import.meta.dir}/../src/queue/storage/mmkv-storage.ts`;
const missingMessage =
  "@topsort/react-native-sdk: createMMKVStorageAdapter requires react-native-mmkv.";
const unsupportedMessage =
  "@topsort/react-native-sdk: unsupported react-native-mmkv version: instance has neither remove nor delete.";

// A separate process, so this mock does not replace the v2/v3 MMKV class mock.
async function runIsolated(script: string): Promise<void> {
  const proc = Bun.spawn(["bun", "-e", script], { stdout: "pipe", stderr: "pipe" });
  const stderr = await new Response(proc.stderr).text();
  const stdout = await new Response(proc.stdout).text();
  expect(await proc.exited).toBe(0);
  expect(stderr).toBe("");
  expect(stdout).toBe("");
}

describe("createMMKVStorageAdapter with react-native-mmkv 4", () => {
  it("opens storage with createMMKV and removes keys with remove", async () => {
    await runIsolated(`
      import { mock } from "bun:test";
      const calls = [];
      mock.module("react-native-mmkv", () => ({
        createMMKV(options) {
          calls.push(options);
          const store = new Map();
          return {
            getString(key) { return store.get(key); },
            set(key, value) { store.set(key, value); },
            remove(key) { return store.delete(key); },
            getAllKeys() { return [...store.keys()]; },
          };
        },
      }));
      const { createMMKVStorageAdapter } = await import(${JSON.stringify(adapterPath)});
      const adapter = createMMKVStorageAdapter({ id: "custom-events", encryptionKey: "secret" });
      await adapter.setItem("a", "1");
      if ((await adapter.getItem("a")) !== "1") throw new Error("get");
      if ((await adapter.getItem("missing")) !== null) throw new Error("missing");
      const keys = await adapter.getAllKeys();
      if (keys.length !== 1 || keys[0] !== "a") throw new Error("keys");
      await adapter.removeItem("a");
      if ((await adapter.getAllKeys()).length !== 0) throw new Error("remove");
      const options = calls[0];
      if (!options || options.id !== "custom-events" || options.encryptionKey !== "secret") {
        throw new Error("options " + JSON.stringify(options));
      }
      createMMKVStorageAdapter();
      const defaults = calls[1];
      if (!defaults || defaults.id !== "topsort-events" || defaults.encryptionKey !== undefined) {
        throw new Error("defaults " + JSON.stringify(defaults));
      }
    `);
  });

  it("names an unsupported instance when it has neither remove nor delete", async () => {
    await runIsolated(`
      import { mock } from "bun:test";
      mock.module("react-native-mmkv", () => ({
        createMMKV() {
          return {
            getString() { return undefined; },
            set() {},
            getAllKeys() { return []; },
          };
        },
      }));
      const { createMMKVStorageAdapter } = await import(${JSON.stringify(adapterPath)});
      const adapter = createMMKVStorageAdapter();
      try {
        await adapter.removeItem("a");
      } catch (error) {
        if (error instanceof Error && error.message === ${JSON.stringify(unsupportedMessage)}) {
          process.exit(0);
        }
        console.error(error);
        process.exit(1);
      }
      console.error("did not throw");
      process.exit(1);
    `);
  });

  it("names the peer when the module has neither MMKV nor createMMKV", async () => {
    await runIsolated(`
      import { mock } from "bun:test";
      mock.module("react-native-mmkv", () => ({}));
      const { createMMKVStorageAdapter } = await import(${JSON.stringify(adapterPath)});
      try {
        createMMKVStorageAdapter();
      } catch (error) {
        if (error instanceof Error && error.message === ${JSON.stringify(missingMessage)}) {
          process.exit(0);
        }
        console.error(error);
        process.exit(1);
      }
      console.error("did not throw");
      process.exit(1);
    `);
  });
});
