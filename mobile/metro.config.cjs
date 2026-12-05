const { getDefaultConfig } = require('expo/metro-config');
const path = require('node:path');
const config = getDefaultConfig(__dirname);
config.maxWorkers = 2;
config.watchFolders = [path.resolve(__dirname, '../lib')];
// Shared schedule helpers must resolve the mobile app's React and Zod versions.
config.resolver.disableHierarchicalLookup = true;
config.resolver.nodeModulesPaths = [path.resolve(__dirname, 'node_modules')];
module.exports = config;
