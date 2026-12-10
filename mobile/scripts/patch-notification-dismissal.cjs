/* eslint-disable @typescript-eslint/no-require-imports -- Node postinstall script. */
// Expo action buttons leave notifications visible; body taps and reschedule launch the app.
const fs = require('node:fs');
const path = require('node:path');
const target = path.join(path.dirname(require.resolve('expo-notifications/package.json')), 'android/src/main/java/expo/modules/notifications/service/delegates/ExpoHandlingDelegate.kt');
const anchor = '    fun openAppToForeground(context: Context, notificationResponse: NotificationResponse) {';
const marker = '// Planforio: body taps and reschedule open a reminder.';
const previousAll = `      // Planforio: only reschedule opens a reminder.
      val request = notificationResponse.notification.notificationRequest
      val action = notificationResponse.actionIdentifier
      if (request.content.categoryId?.startsWith("planforio-") == true) {
        ExpoPresentationDelegate(context).dismissNotifications(listOf(request.identifier))
        if (action != "reschedule") return
      }`;
const previousRoutine = `      // Planforio: only reschedule opens a routine notification.
      val request = notificationResponse.notification.notificationRequest
      val action = notificationResponse.actionIdentifier
      if (request.content.categoryId == "planforio-routine-v2" && action != "reschedule") {
        ExpoPresentationDelegate(context).dismissNotifications(listOf(request.identifier))
        return
      }
      if (action == "reschedule" && request.content.categoryId?.startsWith("planforio-") == true) {
        ExpoPresentationDelegate(context).dismissNotifications(listOf(request.identifier))
      }`;
const previous = `      // Planforio: dismiss reschedule before opening the app.
      val request = notificationResponse.notification.notificationRequest
      if (notificationResponse.actionIdentifier == "reschedule" && request.content.categoryId?.startsWith("planforio-") == true) {
        ExpoPresentationDelegate(context).dismissNotifications(listOf(request.identifier))
      }`;
const addition = `
      ${marker}
      val request = notificationResponse.notification.notificationRequest
      val action = notificationResponse.actionIdentifier
      if (request.content.categoryId?.startsWith("planforio-") == true) {
        ExpoPresentationDelegate(context).dismissNotifications(listOf(request.identifier))
        if (action != "reschedule" && action != NotificationResponse.DEFAULT_ACTION_IDENTIFIER) return
      }`;
function patch(source) {
  if (!source.includes(anchor)) throw new Error('Expo notification launcher changed; review the Planforio dismissal patch.');
  for (const old of [previousAll, previousRoutine, previous]) {
    source = source.replace(source.includes(old) ? old : old.trim(), '');
  }
  return source.includes(marker) ? source : source.replace(anchor, anchor + addition);
}
if (require.main === module) {
  const source = fs.readFileSync(target, 'utf8');
  const updated = patch(source);
  if (source !== updated) fs.writeFileSync(target, updated);
}
module.exports = { patch, anchor, marker };
