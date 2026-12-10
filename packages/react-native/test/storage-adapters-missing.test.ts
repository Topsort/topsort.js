import { describe, expect, it } from "bun:test";

// A separate process, so mock.module() in the adapter tests cannot satisfy require().
async function expectIsolatedThrow(
  modulePath: string,
  exportName: "createAsyncStorageAdapter" | "createMMKVStorageAdapter",
  message: string,
): Promise<void> {
  const proc = Bun.spawn(
    [
      "bun",
      "-e",
      `
      import { ${exportName} } from ${JSON.stringify(modulePath)};
      try {
        ${exportName}();
      } catch (error) {
        if (error instanceof Error && error.message === ${JSON.stringify(message)}) process.exit(0);
        console.error(error);
        process.exit(1);
      }
      console.error("did not throw");
      process.exit(1);
      `,
    ],
    { stdout: "pipe", stderr: "pipe" },
  );
  const stderr = await new Response(proc.stderr).text();
  expect(await proc.exited).toBe(0);
  expect(stderr).toBe("");
}

describe("storage adapters without peers", () => {
  it("names the AsyncStorage peer when it is not installed", async () => {
    await expectIsolatedThrow(
      `${import.meta.dir}/../src/queue/storage/async-storage.ts`,
      "createAsyncStorageAdapter",
      "@topsort/react-native-sdk: offlineQueue requires @react-native-async-storage/async-storage, or pass offlineQueue.storage.",
    );
  });

  it("names the MMKV peer when it is not installed", async () => {
    await expectIsolatedThrow(
      `${import.meta.dir}/../src/queue/storage/mmkv-storage.ts`,
      "createMMKVStorageAdapter",
      "@topsort/react-native-sdk: createMMKVStorageAdapter requires react-native-mmkv.",
    );
  });
});
