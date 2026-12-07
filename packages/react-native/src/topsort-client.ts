import {
  AppError,
  type Auction,
  type AuctionResult,
  TopsortClient as CoreTopsortClient,
  type Event,
  type EventResult,
} from "@topsort/sdk-core";
import { version } from "../package.json";
import { applyAuctionDevice, applyDeviceContext } from "./device-context";
import {
  createAsyncStorageAdapter,
  createDefaultAppStateSource,
  createDefaultConnectivitySource,
  EventQueue,
  FlushScheduler,
  type OfflineQueueOptions,
} from "./queue";
import { rnTransport } from "./transport";
import type { Config } from "./types";

const DEFAULT_MAX_SIZE = 1000;
const DEFAULT_MAX_ATTEMPTS = 10;

export class TopsortClient extends CoreTopsortClient {
  private readonly eventQueue: EventQueue | null = null;
  private readonly flushScheduler: FlushScheduler | null = null;
  private readonly ready: Promise<void>;

  constructor(config: Config) {
    super(config, {
      transport: rnTransport,
      sdkVersion: version,
      sdkPackageName: "@topsort/react-native-sdk",
    });

    const queueOptions = normalizeOfflineQueue(config.offlineQueue);
    if (!queueOptions) {
      this.ready = Promise.resolve();
      return;
    }

    const storage = queueOptions.storage ?? createAsyncStorageAdapter();
    this.eventQueue = new EventQueue({
      storage,
      maxSize: queueOptions.maxSize ?? DEFAULT_MAX_SIZE,
      dropPolicy: queueOptions.dropPolicy ?? "oldest",
      maxAttempts: queueOptions.maxAttempts ?? DEFAULT_MAX_ATTEMPTS,
      send: (event) => this.reportWithDeviceContext(event),
    });

    this.flushScheduler = new FlushScheduler(
      this.eventQueue,
      queueOptions.connectivity ?? createDefaultConnectivitySource(),
      queueOptions.appState ?? createDefaultAppStateSource(),
    );

    // Startup must never take down reportEvent — degrade to direct send if wiring fails.
    this.ready = this.flushScheduler.start().catch(() => {});
  }

  /**
   * Wait until the offline queue has finished its initial flush wiring.
   * No-op when the durable queue is disabled.
   */
  async whenReady(): Promise<void> {
    await this.ready;
  }

  /** Manually flush persisted events (also runs on reconnect / AppState). */
  async flush(): Promise<{ sent: number; remaining: number }> {
    if (!this.eventQueue) {
      return { sent: 0, remaining: 0 };
    }
    await this.ready;
    return this.eventQueue.flush();
  }

  /** Stop AppState / connectivity listeners. Safe to call multiple times. */
  dispose(): void {
    this.flushScheduler?.stop();
  }

  /** Every wire send, including queued retries, gets the device-context fill. */
  private reportWithDeviceContext(event: Event): Promise<EventResult> {
    return super.reportEvent(applyDeviceContext(event));
  }

  override async createAuction(auction: Auction): Promise<AuctionResult> {
    return super.createAuction(applyAuctionDevice(auction));
  }

  override async reportEvent(event: Event): Promise<EventResult> {
    if (!this.eventQueue) {
      return this.reportWithDeviceContext(event);
    }

    await this.ready;

    // Preserve durable FIFO: drain backlog before accepting a live send.
    // Size check + enqueue are one lock so a concurrent flush cannot TOCTOU us
    // into unnecessarily queueing after the backlog has already drained.
    const backlogAccepted = await this.acceptIntoQueueIfBacklog(event);
    if (backlogAccepted) {
      if (backlogAccepted.ok) {
        void this.eventQueue.flush().catch(() => {});
      }
      return backlogAccepted;
    }

    try {
      const result = await this.reportWithDeviceContext(event);
      if (result.ok || !result.retry) {
        return result;
      }

      // Core signal: retryable HTTP (429 / 5xx). Take ownership via durable queue.
      return await this.acceptIntoQueue(event);
    } catch (error) {
      if (!isEnqueueableFailure(error)) {
        throw error;
      }
      return await this.acceptIntoQueue(event);
    }
  }

  /**
   * Persist a failed event. If the queue rejects (e.g. full + dropPolicy newest),
   * surface the original retry contract instead of throwing a raw Error.
   */
  private async acceptIntoQueue(event: Event): Promise<EventResult> {
    const queue = this.eventQueue;
    if (!queue) {
      return { ok: false, retry: true };
    }

    try {
      await queue.enqueue(event);
      return { ok: true, retry: false };
    } catch {
      return { ok: false, retry: true };
    }
  }

  /** @returns `null` when there was no backlog (caller should live-send). */
  private async acceptIntoQueueIfBacklog(event: Event): Promise<EventResult | null> {
    const queue = this.eventQueue;
    if (!queue) {
      return null;
    }

    try {
      const record = await queue.enqueueIfBacklog(event);
      if (!record) {
        return null;
      }
      return { ok: true, retry: false };
    } catch {
      return { ok: false, retry: true };
    }
  }
}

function normalizeOfflineQueue(value: Config["offlineQueue"]): OfflineQueueOptions | null {
  if (!value) {
    return null;
  }
  if (value === true) {
    return {};
  }
  return value;
}

/**
 * Decide whether a thrown failure should be durably queued.
 * Matches Android Worker: network/transient → retry; 4xx → permanent (do not enqueue).
 *
 * Note: core maps HTTP 429/5xx to `{ ok: false, retry: true }` (not throws). Thrown
 * `AppError(500, …)` typically means a transport/network failure from api-client, which
 * already wraps non-AppError transport failures. Unknown throws are treated as transient
 * (same as kt `catch (Exception)`), not programming-error surfaces from core.
 */
function isEnqueueableFailure(error: unknown): boolean {
  if (!(error instanceof AppError)) {
    // Unknown thrown errors are treated as transient (same as kt catch Exception).
    return true;
  }
  if (error.retry) {
    return true;
  }
  if (error.status >= 400 && error.status < 500) {
    return false;
  }
  return error.status >= 500;
}
