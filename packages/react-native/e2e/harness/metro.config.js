const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const projectRoot = __dirname;
const sdkRoot = path.resolve(projectRoot, "../..");
const nodeModuleShim = path.resolve(projectRoot, "metro-node-module.js");

const config = getDefaultConfig(projectRoot);

// The SDK package lives outside this app, and Metro will not follow that
// symlink unless the package directory is watched.
config.watchFolders = [sdkRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, "node_modules"),
  path.resolve(sdkRoot, "../../node_modules"),
];
config.resolver.extraNodeModules = {
  "@topsort/react-native-sdk": sdkRoot,
  react: path.resolve(projectRoot, "node_modules/react"),
  "react-native": path.resolve(projectRoot, "node_modules/react-native"),
  "react-native-url-polyfill": path.resolve(projectRoot, "node_modules/react-native-url-polyfill"),
};

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === "node:module") {
    return { filePath: nodeModuleShim, type: "sourceFile" };
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
