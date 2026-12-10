import {
  createMemoryStorageAdapter,
  type EventStorageAdapter,
  TopsortClient,
} from "@topsort/react-native-sdk";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text } from "react-native";

// The emulator reaches the host mock through this alias. Maestro drives the
// same mock from the host at 127.0.0.1.
const HOST = "http://10.0.2.2:4010";
const RECORD_PREFIX = "topsort.event.";
const INDEX_KEY = `${RECORD_PREFIX}__index__`;

async function queuedRecords(storage: EventStorageAdapter): Promise<number> {
  const keys = await storage.getAllKeys();
  return keys.filter((key) => key.startsWith(RECORD_PREFIX) && key !== INDEX_KEY).length;
}

export default function App() {
  const storage = useMemo(() => createMemoryStorageAdapter(), []);
  const client = useMemo(
    () =>
      new TopsortClient({
        apiKey: "e2e-token",
        host: HOST,
        userAgent: "MaestroHarness/1",
        offlineQueue: {
          storage,
          // Stay disconnected so startup does not flush. reportEvent still
          // sends. AppState is the real one, so background and resume flush.
          connectivity: {
            async getIsConnected() {
              return false;
            },
            subscribe() {
              return () => {};
            },
          },
        },
      }),
    [storage],
  );
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState("starting");
  const [auction, setAuction] = useState("auction idle");
  const [event, setEvent] = useState("event idle");
  const [queue, setQueue] = useState("queue idle");
  const [flush, setFlush] = useState("flush idle");

  useEffect(() => {
    let active = true;
    client
      .whenReady()
      .then(() => {
        if (!active) {
          return;
        }
        setReady(true);
        setStatus("ready");
      })
      .catch(() => {
        if (active) {
          setStatus("ready failed");
        }
      });
    return () => {
      active = false;
      client.dispose();
    };
  }, [client]);

  async function onAuction() {
    if (!ready) {
      return;
    }
    setAuction("auction running");
    try {
      const response = await client.createAuction({
        auctions: [
          {
            type: "listings",
            slots: 1,
            products: { ids: ["sku-1"] },
          },
        ],
      });
      const winner = response.results[0]?.winners[0]?.id ?? "none";
      setAuction(`auction ${winner}`);
    } catch {
      setAuction("auction error");
    }
  }

  async function onEvent() {
    if (!ready) {
      return;
    }
    setEvent("event running");
    try {
      const result = await client.reportEvent({
        impressions: [
          {
            id: "imp-e2e",
            occurredAt: new Date().toISOString(),
            opaqueUserId: "user-e2e",
            resolvedBidId: "bid-e2e",
          },
        ],
      });
      const count = await queuedRecords(storage);
      setEvent(result.ok ? "event ok" : "event failed");
      setQueue(`queue ${count}`);
    } catch {
      const count = await queuedRecords(storage);
      setEvent("event failed");
      setQueue(`queue ${count}`);
    }
  }

  async function onRefresh() {
    if (!ready) {
      return;
    }
    const count = await queuedRecords(storage);
    setQueue(`queue ${count}`);
  }

  async function onFlush() {
    if (!ready) {
      return;
    }
    setFlush("flush running");
    try {
      const flushed = await client.flush();
      const count = await queuedRecords(storage);
      setFlush(`flush sent ${flushed.sent}`);
      setQueue(`queue ${count}`);
    } catch {
      setFlush("flush failed");
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text testID="ready-status" style={styles.status}>
        {status}
      </Text>
      <Pressable testID="auction-button" style={styles.button} onPress={onAuction}>
        <Text style={styles.buttonText}>Run auction</Text>
      </Pressable>
      <Text testID="auction-status" style={styles.status}>
        {auction}
      </Text>
      <Pressable testID="event-button" style={styles.button} onPress={onEvent}>
        <Text style={styles.buttonText}>Report event</Text>
      </Pressable>
      <Text testID="event-status" style={styles.status}>
        {event}
      </Text>
      <Text testID="queue-status" style={styles.status}>
        {queue}
      </Text>
      <Pressable testID="refresh-button" style={styles.button} onPress={onRefresh}>
        <Text style={styles.buttonText}>Refresh queue</Text>
      </Pressable>
      <Pressable testID="flush-button" style={styles.button} onPress={onFlush}>
        <Text style={styles.buttonText}>Flush queue</Text>
      </Pressable>
      <Text testID="flush-status" style={styles.status}>
        {flush}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: "#ffffff",
    paddingTop: 48,
    paddingHorizontal: 24,
    paddingBottom: 24,
  },
  button: {
    marginTop: 16,
    padding: 12,
    backgroundColor: "#111111",
  },
  buttonText: {
    color: "#ffffff",
    fontSize: 18,
  },
  status: {
    marginTop: 8,
    color: "#111111",
    fontSize: 18,
  },
});
