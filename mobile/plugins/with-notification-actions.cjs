/* eslint-disable @typescript-eslint/no-require-imports -- Expo config plugin. */
const { withAppBuildGradle } = require('expo/config-plugins');
const anchor = 'def projectRoot = rootDir.getAbsoluteFile().getParentFile().getAbsolutePath()';
const marker = '// Apply maintained notification sources before any native compile tasks run, including direct Gradle builds.';
const addition = `

${marker}
def notificationPatch = new ProcessBuilder("node", new File(projectRoot, "scripts/patch-notification-dismissal.cjs").absolutePath)
    .directory(rootDir).redirectErrorStream(true).start()
def notificationPatchOutput = notificationPatch.inputStream.getText("UTF-8")
if (notificationPatch.waitFor() != 0) {
    throw new GradleException("Could not apply Planforio notification patches:\\n" + notificationPatchOutput)
}`;

function addPatchHook(source) {
  if (source.includes(marker)) return source;
  if (!source.includes(anchor)) throw new Error('Android Gradle template changed; review the notification action patch hook.');
  return source.replace(anchor, anchor + addition);
}
module.exports = config => withAppBuildGradle(config, result => {
  result.modResults.contents = addPatchHook(result.modResults.contents);
  return result;
});
module.exports.addPatchHook = addPatchHook;
