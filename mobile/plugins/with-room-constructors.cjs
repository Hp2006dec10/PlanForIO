/* eslint-disable @typescript-eslint/no-require-imports -- Expo config plugin runs in Node. */
const fs = require('node:fs/promises');
const path = require('node:path');
const { withDangerousMod } = require('expo/config-plugins');

const rules = `# Room creates generated databases through their no-argument constructor.
-keepclassmembers class * extends androidx.room.RoomDatabase {
    public <init>();
}`;
function addRules(contents) {
  return contents.includes(rules) ? contents : contents.trimEnd() + '\n\n' + rules + '\n';
}
module.exports = config => withDangerousMod(config, ['android', async config => {
  const target = path.join(config.modRequest.platformProjectRoot, 'app/proguard-rules.pro');
  const contents = await fs.readFile(target, 'utf8');
  await fs.writeFile(target, addRules(contents));
  return config;
}]);
module.exports.addRules = addRules;
