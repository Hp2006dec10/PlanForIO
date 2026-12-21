/* eslint-disable @typescript-eslint/no-require-imports -- Node postinstall script. */
// Expo action buttons leave notifications visible; body taps and reschedule launch the app.
const fs = require('node:fs');
const path = require('node:path');
const target = path.join(path.dirname(require.resolve('expo-notifications/package.json')), 'android/src/main/java/expo/modules/notifications/service/delegates/ExpoHandlingDelegate.kt');
const anchor = '    fun openAppToForeground(context: Context, notificationResponse: NotificationResponse) {';
const marker = '// Planforio: body taps and reschedule open a reminder.';
const responseAnchor = '  override fun handleNotificationResponse(notificationResponse: NotificationResponse) {';
const queueMarker = '// Planforio: persist completion actions before dismissing or starting JavaScript.';
const queueAddition = `
    ${queueMarker}
    if (expo.modules.notifications.planforio.PlanforioNotificationActions.enqueue(context, notificationResponse)) {
      ExpoPresentationDelegate(context).dismissNotifications(listOf(notificationResponse.notification.notificationRequest.identifier))
    }
`;
const emitterAnchor = '    Name("ExpoNotificationsEmitter")';
const emitterMarker = '// Planforio: durable native notification action handoff.';
const emitterAddition = `

    ${emitterMarker}
    AsyncFunction("getPendingPlanforioActions") {
      expo.modules.notifications.planforio.PlanforioNotificationActions.pending(requireNotNull(appContext.reactContext))
    }
    AsyncFunction("acknowledgePlanforioActions") { ids: List<String> ->
      expo.modules.notifications.planforio.PlanforioNotificationActions.acknowledge(requireNotNull(appContext.reactContext), ids)
    }
`;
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
  if (!source.includes(responseAnchor)) throw new Error('Expo notification response handler changed; review the Planforio dismissal patch.');
  for (const old of [previousAll, previousRoutine, previous]) {
    source = source.replace(source.includes(old) ? old : old.trim(), '');
  }
  source = source.includes(marker) ? source : source.replace(anchor, anchor + addition);
  return source.includes(queueMarker) ? source : source.replace(responseAnchor, responseAnchor + queueAddition);
}
function patchEmitter(source) {
  if (!source.includes(emitterAnchor)) throw new Error('Expo notification emitter changed; review the Planforio action queue bridge.');
  return source.includes(emitterMarker) ? source : source.replace(emitterAnchor, emitterAnchor + emitterAddition);
}
if (require.main === module) {
  const nativeRoot = path.resolve(path.dirname(target), '../..');
  const emitter = path.join(nativeRoot, 'notifications/emitting/NotificationsEmitter.kt');
  const queue = path.join(nativeRoot, 'planforio/PlanforioNotificationActions.kt');
  // Validate both upstream anchors before changing either dependency source file.
  const source = fs.readFileSync(target, 'utf8');
  const emitterSource = fs.readFileSync(emitter, 'utf8');
  const updated = patch(source);
  const updatedEmitter = patchEmitter(emitterSource);
  const queueSource = fs.readFileSync(path.join(__dirname, '../native/PlanforioNotificationActions.kt'), 'utf8');
  fs.mkdirSync(path.dirname(queue), { recursive: true });
  if (!fs.existsSync(queue) || fs.readFileSync(queue, 'utf8') !== queueSource) fs.writeFileSync(queue, queueSource);
  if (source !== updated) fs.writeFileSync(target, updated);
  if (emitterSource !== updatedEmitter) fs.writeFileSync(emitter, updatedEmitter);
}
module.exports = { patch, anchor, marker, responseAnchor, queueMarker, patchEmitter, emitterAnchor, emitterMarker };
