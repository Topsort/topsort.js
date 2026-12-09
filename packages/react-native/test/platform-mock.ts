/** Mutable stand-in for `react-native`'s `Platform`, installed by the test preload. */
export const platformMock: { OS: string | undefined } = { OS: "ios" };

const appStateListeners = new Set<(state: string) => void>();

/** Mutable stand-in for `react-native`'s `AppState`, installed by the test preload. */
export const appStateMock = {
  addEventListener(_type: string, listener: (state: string) => void) {
    appStateListeners.add(listener);
    return {
      remove() {
        appStateListeners.delete(listener);
      },
    };
  },
};

export function emitAppState(state: string): void {
  for (const listener of appStateListeners) {
    listener(state);
  }
}

export function resetAppStateListeners(): void {
  appStateListeners.clear();
}
