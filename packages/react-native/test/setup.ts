import { mock } from "bun:test";
import { platformMock } from "./platform-mock";

mock.module("react-native-url-polyfill/auto", () => ({}));
mock.module("react-native", () => ({
  Platform: platformMock,
}));
