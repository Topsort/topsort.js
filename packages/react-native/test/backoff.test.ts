import { describe, expect, it } from "bun:test";
import { nextAttemptAt, nextAttemptDelayMs } from "../src/queue/backoff";

const MAX_MS = 5 * 60 * 1_000;

describe("nextAttemptDelayMs", () => {
  it("starts at one second plus a small jitter", () => {
    for (let i = 0; i < 20; i += 1) {
      const delay = nextAttemptDelayMs(1);
      expect(delay).toBeGreaterThanOrEqual(1_000);
      expect(delay).toBeLessThan(1_200);
    }
  });

  it("caps at five minutes", () => {
    for (let i = 0; i < 20; i += 1) {
      expect(nextAttemptDelayMs(30)).toBe(MAX_MS);
    }
  });

  it("adds the delay to the injected clock", () => {
    const at = nextAttemptAt(1, 5_000);
    expect(at).toBeGreaterThanOrEqual(6_000);
    expect(at).toBeLessThan(6_200);
  });
});
