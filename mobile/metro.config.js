// Shares the web app's domain logic and the API's typed client with the
// native app. Metro watches those folders; a bare import (react, dayjs,
// openapi-fetch...) from a shared file resolves from this app's
// node_modules, so the bundle never picks up the web app's React 18 or a
// second copy of anything.
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const root = path.resolve(__dirname, '..');
const config = getDefaultConfig(__dirname);
const shared = [
  path.join(root, 'src/booking'),
  path.join(root, 'src/schedule'),
  path.join(root, 'src/assistant'),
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
