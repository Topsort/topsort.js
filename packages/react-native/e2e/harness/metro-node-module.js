// bunup emits createRequire() for the SDK's optional require() calls.
// Metro has no resolver for the node: scheme, so the harness supplies one.
// Optional peers stay unresolved and throw, which the SDK already catches.
function createRequire() {
  return function requireModule(id) {
    if (id === "react-native") {
      return require("react-native");
    }
    throw new Error(`The Maestro harness does not bundle ${id}`);
  };
}

module.exports = { createRequire };
