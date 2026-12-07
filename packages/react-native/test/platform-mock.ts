/** Mutable stand-in for `react-native`'s `Platform`, installed by the test preload. */
export const platformMock: { OS: string | undefined } = { OS: "ios" };
