import { describe, expect, it } from "bun:test";

describe("platform sources without peers", () => {
  it("stays connected and ignores listeners when the peers are not installed", async () => {
    // Separate process so this package's test preload cannot mock react-native.
    const platform = JSON.stringify(`${import.meta.dir}/../src/queue/platform.ts`);
    const proc = Bun.spawn(
      [
        "bun",
        "-e",
        `
        import { createDefaultAppStateSource, createDefaultConnectivitySource } from ${platform};
        const net = createDefaultConnectivitySource();
        if ((await net.getIsConnected()) !== true) throw new Error("expected a connected fallback");
        let called = false;
        net.subscribe(() => {
          called = true;
        })();
        if (called) throw new Error("NetInfo fallback delivered a listener");
        createDefaultAppStateSource().subscribe(() => {
          called = true;
        })();
        if (called) throw new Error("AppState fallback delivered a listener");
        `,
      ],
      { stdout: "pipe", stderr: "pipe" },
    );
    const stderr = await new Response(proc.stderr).text();
    expect(await proc.exited).toBe(0);
    expect(stderr).toBe("");
  });
});
