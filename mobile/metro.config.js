// Shares @reservation/core (booking, schedule and assistant rules, linked
// from packages/core by this app's package.json) and the API's typed client
// with the native app. Metro watches those folders; a bare import (dayjs,
// openapi-fetch...) from a shared file resolves from this app's
// node_modules, so the bundle never picks up the web app's copy of dayjs,
// React 18 or a second copy of anything.
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const root = path.resolve(__dirname, '..');
const config = getDefaultConfig(__dirname);
const shared = [
  path.join(root, 'packages/core'),
  path.join(root, 'packages/api/src/client'),
];

config.watchFolders = shared;
const isBare = (name) => !name.startsWith('.') && !path.isAbsolute(name);
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const fromShared = shared.some((dir) =>
    context.originModulePath.startsWith(dir + path.sep)
  );
  if (fromShared && isBare(moduleName)) {
    return context.resolveRequest(
      { ...context, originModulePath: path.join(__dirname, 'index.js') },
      moduleName,
      platform
    );
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
