/* eslint-disable @typescript-eslint/no-require-imports -- Node postinstall script. */
// Expo action buttons leave notifications visible. Dismiss ours before launching React Native.
const fs = require('node:fs');
const path = require('node:path');
const target = path.join(path.dirname(require.resolve('expo-notifications/package.json')), 'android/src/main/java/expo/modules/notifications/service/delegates/ExpoHandlingDelegate.kt');
const anchor = '    fun openAppToForeground(context: Context, notificationResponse: NotificationResponse) {';
const marker = '// Planforio: dismiss reschedule before opening the app.';
const addition = `
      ${marker}
      val request = notificationResponse.notification.notificationRequest
      if (notificationResponse.actionIdentifier == "reschedule" && request.content.categoryId?.startsWith("planforio-") == true) {
        ExpoPresentationDelegate(context).dismissNotifications(listOf(request.identifier))
      }`;
function patch(source) {
  if (source.includes(marker)) return source;
  if (!source.includes(anchor)) throw new Error('Expo notification launcher changed; review the Planforio dismissal patch.');
  return source.replace(anchor, anchor + addition);
}
if (require.main === module) {
  const source = fs.readFileSync(target, 'utf8');
  const updated = patch(source);
  if (source !== updated) fs.writeFileSync(target, updated);
}
module.exports = { patch, anchor, marker };
