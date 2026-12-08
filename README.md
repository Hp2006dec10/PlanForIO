# Planforio

Planforio brings tasks, repeating routines, and important personal dates into one workspace. Use it to plan work and personal commitments, track recurring activities, and see what needs attention next. It includes a responsive web application and a native mobile application for Android and iOS, with light and dark themes.

## Why use Planforio?

- **Keep daily planning together.** Manage work lists, personal tasks, routines, birthdays, and anniversaries in one place.
- **Find your next priority.** Due dates, times, priorities, statuses, search, and filters help you focus on the tasks that need attention.
- **Make recurring activities easier to track.** Schedule exercise, study sessions, plant care, or monthly payments, then record each completion.
- **Adapt routines to real life.** Keep a fixed schedule, postpone an unfinished occurrence, or leave it overdue until completed. Set an end date or a completion target when needed.
- **Review your progress.** Routine history and monthly calendars show completed, missed, and upcoming occurrences, with totals and completion rates.
- **Plan from your computer or phone.** The web and native mobile applications connect to the same account and backend.

The native React Native / Expo frontend lives in `mobile/`. Setup, environment variables, build commands, and verification are documented below. [Android setup instructions](#android-development-over-usb)

## Features

- **Dynamic Task Boards**: Create and organize custom task **Lists** (e.g., Work, Personal, Shopping).
- **Task Customization**:
  - Set Due Dates and specific Times using a detailed datetime selector.
  - Set Priority levels (`low`, `medium`, `high`) and Status tags (`pending`, `in_progress`, `completed`).
  - Search and filter tasks instantaneously.
- **Special Dates**: Track annual dates such as birthdays and anniversaries, with a countdown to each next occurrence.
- **Routines** — Schedule daily, weekly, or monthly occurrences. Choose All day or specific times, with one shared time setting across selected weekdays. Run indefinitely, until an end date, or until a completion target. Choose missed, flexible postponement, or overdue behavior, and review each occurrence in Today, Upcoming, History, and Schedules.
- **Secure Email Authentication (OTP)**:
  - Sign up/Register with email confirmation.
  - A secure, 6-digit hashed OTP is sent to the user's inbox on signup, login-unverified, and password resets.
  - Expiry checking: OTPs are hashed using `bcrypt` and automatically cleaned up from the database upon validation or expiration check.
  - Rate limiting protects against spam/refresh loop abuses.
- **Robust Route Guarding**: Next.js route protection using stateless JWT session cookies managed securely via middleware (`proxy.ts`).

---

## 🛠️ Tech Stack

- **Framework**: [Next.js (App Router)](https://nextjs.org/)
- **ORM**: [Prisma](https://www.prisma.io/)
- **Database**: [PostgreSQL](https://www.postgresql.org/)
- **Styling**: [Tailwind CSS](https://tailwindcss.com/)
- **Icons**: [Lucide React](https://lucide.dev/)
- **Authentication**: Custom JWT Session cookies + `bcrypt` password hashing + Gmail SMTP Nodemailer OTPs.

---


## Start here

For your current setup (Windows computer, Android phone, no app installed), follow **Android development over USB** below. It installs the development app on your phone and uses the backend running on your computer.

There are three parts:

- **Next.js backend:** provides authentication, tasks, routines, special dates, and reminders; runs on port 3000 during development.
- **Metro / Expo development server:** sends mobile JavaScript to the development app; runs on port 8081.
- **Android app:** must be installed on your phone. A development build connects to Metro. A standalone release APK includes its JavaScript and connects directly to a hosted HTTPS backend.

Starting Expo does not start the backend or install the Android app. Local USB development does not require deploying the backend online.

All Windows commands below are PowerShell commands. Run each line separately, without trailing backslashes. Commands that start servers stay running until you press Ctrl+C.

## Mobile environment and Git files

The mobile app needs only this variable in `mobile/.env`:

```env
EXPO_PUBLIC_API_URL=https://your-backend.example.com
```

Replace the example with your backend origin. Expo loads the file automatically. You do not need a PowerShell `$env:` command when the file already has the intended URL. A variable set in the terminal overrides the file for that terminal; clear an old override with:

```powershell
Remove-Item Env:EXPO_PUBLIC_API_URL -ErrorAction SilentlyContinue
```

Use HTTPS for standalone release builds. For USB development against the local backend, use `http://127.0.0.1:3000` with port 3000 forwarding. The local-development commands below deliberately set a temporary override to select that backend. If using a hosted backend, skip the local backend/database setup and port 3000 forwarding, and use your hosted URL from `mobile/.env` instead. The development app still needs Metro; `npx expo run:android --device` normally sets up its USB forwarding. If Metro cannot connect over USB, forward port 8081 explicitly.

`DATABASE_URL`, `SESSION_SECRET`, and SMTP credentials belong in the root/backend environment. Sign-in supplies the session token; it is stored in device secure storage. Local notifications do not require a push token, Firebase server key, or additional mobile environment variables. Optional test URL variables apply only to test runners.

The root `.gitignore` covers mobile environment files, dependencies, Expo/cache files, generated build output, APKs, logs, local SDK settings, and private signing credentials. `mobile/.env.example` contains placeholders and stays versioned. The template `mobile/android/app/debug.keystore` is intentionally allowed because Gradle references this development key. Production signing keys must stay outside Git.

Expo public variables are included in the application bundle even when the environment file is ignored. See [Expo's environment-variable documentation](https://docs.expo.dev/guides/environment-variables/).

## Android development over USB

### 1. Prepare the computer and phone once

Install these on the computer:

- Node.js 24.3 or later within the 24.x release series, with npm.
- Android Studio, its Android SDK, platform tools, and a compatible JDK. Configure `JAVA_HOME` for the JDK and `ANDROID_HOME` for the SDK, or set the SDK path in `mobile/android/local.properties`. Add the SDK's `platform-tools` directory to `PATH` so `adb` works.
- Access to a PostgreSQL database and SMTP credentials for account verification emails.

On the phone, enable Developer options and USB debugging. Connect it with a USB data cable, unlock it, and accept the computer authorization prompt.

```powershell
adb devices
```

Your phone should appear with status `device`. If it says `unauthorized`, accept the prompt on the phone. If no phone appears, check the cable and Windows device drivers.

### 2. Install dependencies once

```powershell
cd 'D:\Code n Develop\my-projects\todo-list-app'
npm ci
npm --prefix mobile ci
```

Run these again when the relevant package lock file changes.

### 3. Configure and initialize the development backend once

```powershell
cd 'D:\Code n Develop\my-projects\todo-list-app'
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
```

Fill in `DATABASE_URL`, `SESSION_SECRET`, and the SMTP settings from `.env.example`. Use a dedicated development database. Keep the session secret stable between runs to preserve signed-in sessions.

For a new, empty development database, initialize the current schema:

```powershell
npx prisma db push
```

This creates the current task, routine, special-date, and reminder schema. It is a one-time database setup step, not a command to run every time you open the app. Do not use a production database for this first-time development setup.

### 4. Terminal 1: start the backend every development session

```powershell
cd 'D:\Code n Develop\my-projects\todo-list-app'
npm run dev -- --hostname 0.0.0.0 --port 3000
```

Leave this terminal running. The website is available at http://localhost:3000 on your computer. The same server provides the mobile API. Use port 3000 as shown so the USB forwarding below matches it.

### 5. Terminal 2: install the development app for the first time

Keep the phone connected and Terminal 1 running. Open a second PowerShell terminal:

```powershell
cd 'D:\Code n Develop\my-projects\todo-list-app\mobile'
adb reverse tcp:3000 tcp:3000
adb reverse tcp:8081 tcp:8081
$env:EXPO_PUBLIC_API_URL = 'http://127.0.0.1:3000'
npx expo run:android --device --port 8081
```

Select your phone if prompted. The final command generates native files if necessary, builds and installs a development app, starts Metro, and opens the app. The first native build can take several minutes. Do not start a second Metro server while this command is running.

The two `adb reverse` commands forward the phone's ports to the computer over USB. They make `127.0.0.1:3000` reach your computer's backend and port 8081 reach Metro. Without this forwarding, localhost on the phone means the phone itself.

`EXPO_PUBLIC_API_URL` tells the mobile JavaScript which backend to use. The PowerShell variable overrides any hosted URL in `mobile/.env` for this terminal. Set it again whenever you open a new terminal. Never put database, session, or SMTP secrets in the mobile environment.

When the app opens, create an account or sign in. Both terminals and the USB connection must remain active for this workflow.

### 6. Terminal 2 on later development sessions

The development app stays installed. Start Terminal 1 as above, then use these commands in Terminal 2 instead of rebuilding:

```powershell
cd 'D:\Code n Develop\my-projects\todo-list-app\mobile'
adb reverse tcp:3000 tcp:3000
adb reverse tcp:8081 tcp:8081
$env:EXPO_PUBLIC_API_URL = 'http://127.0.0.1:3000'
npx expo start --dev-client --localhost --port 8081 --clear
```

Open Planforio on the phone and connect to this Metro server. If the development launcher asks for a server URL, enter `http://127.0.0.1:8081`. JavaScript changes normally reload through Metro. Rebuild with the command in step 5 after changing native dependencies or native configuration, or if the development app has been removed from the phone.

Stop any existing Metro process with Ctrl+C before starting another one on port 8081. Reapply USB forwarding after reconnecting the phone.

## Standalone Android APK

Use this flow when you want the app to run without your computer, Metro, or USB. It is separate from local development and requires a deployed HTTPS backend.

### 1. Publish the backend

Deploy the current repository using your hosting provider's deployment workflow. Configure the production `DATABASE_URL`, `SESSION_SECRET`, and SMTP settings on that host, with a database matching the current Prisma schema. Do not use your development database.


Before building the APK, confirm the deployed `/api/reminders` endpoint exists. An unauthenticated request should return 401; a 404 means the deployment does not include the endpoint.

### 2. Build the APK on Windows

Set your real HTTPS backend origin in `mobile/.env` before building, and clear any unwanted terminal override as described above. The URL is bundled into the APK; changing it later requires rebuilding.

```powershell
cd 'D:\Code n Develop\my-projects\todo-list-app\mobile'
npx expo prebuild --platform android
cd android
.\gradlew.bat assembleRelease
```

Command meanings:

- `cd` (PowerShell alias for `Set-Location`): changes the terminal's working directory.
- `expo prebuild --platform android`: generates or synchronizes the native Android project from Expo configuration.
- `gradlew.bat assembleRelease`: builds an APK with bundled JavaScript. The correct filename is `gradlew.bat`, without a backslash before `.bat`.

The resulting file is `mobile/android/app/build/outputs/apk/release/app-release.apk`.

### 3. Install and open the APK

Run these from `mobile/android`, with the phone connected and USB debugging enabled:

```powershell
adb devices
adb install -r .\app\build\outputs\apk\release\app-release.apk
adb shell am start -n com.planforio.mobile/.MainActivity
```

`adb devices` checks the connection. `adb install -r` installs the APK or replaces a compatible installed copy while retaining its data. The final command launches Planforio. After installation, this APK needs internet access to the hosted backend, but does not need Metro or USB.

The installed copy and replacement must have the same signing certificate. If Android reports a signature mismatch, use the original signing key; uninstalling the old app removes its local data.

The current Gradle release configuration uses the debug signing key. This APK is suitable for personal testing. Configure your own production signing key before store distribution and keep that key for future releases. See [Expo's signing instructions](https://docs.expo.dev/guides/local-app-production/).

## iOS device build on macOS

Local iOS builds require macOS, Xcode, a connected iPhone, and a configured signing team. Windows cannot build an iOS app locally. To build a release for a deployed HTTPS backend, run from the repository root on the Mac:

```sh
npm ci
cd mobile
npm ci
npx expo run:ios --configuration Release --device
```

Set the HTTPS backend URL in `mobile/.env` first and select the connected iPhone. Configure signing in Xcode if prompted. App Store distribution additionally requires distribution signing and archive/upload setup.

## Mobile pages and sessions

Task, special-date, and routine add/edit forms use full-screen React Navigation native-stack pages. Back, Android Back, and Cancel return to the previous workspace screen. Saving or deleting returns there as well. The mounted workspace preserves its collection, filters, scroll position, and routine tab. Date/time and selection dialogs open above the page.

Date-and-time fields use a shared dialog with a swipeable calendar, a tappable time indicator that opens the platform time picker, and one confirmation. Cancel keeps the previous value. Task due times, special-date reminders, and custom notification rescheduling use it. Date-only and recurring time-only fields keep their own controls. Swipe left for the next month and right for the previous month in the combined picker and routine calendars; arrows are also available.

The navigation uses `@react-navigation/native`, `@react-navigation/native-stack`, and Expo-compatible `react-native-screens`. After native dependency or configuration changes, rebuild from `mobile/` using `npx expo run:android --device`; reloading JavaScript alone does not add native modules.

Native sign-in and OTP verification return a signed credential when `x-planforio-client: native` is present. The app stores it in iOS Keychain / Android secure storage and sends it as a Bearer token. Native credentials do not automatically expire; manual sign-out removes the local credential, but does not centrally revoke an issued stateless token. Invalid credentials clear the local session. Browser sessions use HTTP-only cookies and expire after seven days.

`/api/auth/me` returns the user's public profile and a persistent credential for native clients. Both frontends use the same ownership checks and API routes. Built-in collections are initialized for users who first sign in on mobile. Lists refresh when foregrounded or pulled to refresh; routine views refresh when foregrounded and every minute while active. Shared scheduling helpers live in `lib/`; Metro watches that directory and resolves runtime dependencies from `mobile/node_modules`.

## Check mobile behavior

- Open Notifications and allow notifications. On Android, allow exact alarms when offered.
- Sign in, close and reopen the app, and confirm the session persists. Manual sign-out clears the local credential and device notifications.
- Notifications offer Mark completed and Reschedule for tasks; Mark completed, Skip, and Reschedule for routines; and Remind later for special dates. Reschedule and Remind later appear only in notifications; use Edit for changes inside the app.
- Confirm Reschedule/Remind later dismisses the notification before opening the time-selection dialog. Test while the app is open and closed. Check 5/10/30 minutes, 9 AM/6 PM/9 PM, and custom date/time, initially today.
- Confirm the changed notification arrives, Skip follows the routine's missed behavior, and swiping left closes the sidebar.

Task deadline and special-date reminder changes save to the backend. Routine rescheduling currently stores a reminder override on that device and preserves repeat rules; overrides do not synchronize to other devices. The app queues the next 60 notifications. Scheduled notifications can fire while it is closed; reopen it to replenish the queue.

On Android, task notification completion runs in the background. Offline completions are stored locally and retried on refresh or by a system background job. Android controls retry timing, with a requested minimum interval of 15 minutes. On iOS, completing from a notification opens the app.

Android dismissal before app launch uses an Expo native-source patch applied by the mobile `postinstall` script during `npm ci`. Rebuild the native app when this patch changes. It fails explicitly if the upstream launcher changes so dismissal ordering can be reviewed.

Check native notifications, date/time pickers, keyboard, safe areas, and accessibility on a phone. A browser preview does not verify background notification delivery. Browser requests to a separate backend origin need a development proxy or a deliberate CORS policy; native networking does not have this browser restriction.

## Troubleshooting

- **Could not refresh reminders / endpoint 404:** check `EXPO_PUBLIC_API_URL`. For local USB development, use the variable and both running terminals shown above. For a hosted URL, deploy the backend that includes `/api/reminders`.
- **Backend reports missing tables or columns:** confirm the backend uses the development database initialized in step 3. Restart the backend after schema changes so its generated Prisma client is current.
- **Cannot connect to backend:** confirm port 3000 is running and rerun `adb reverse tcp:3000 tcp:3000` after reconnecting USB.
- **Cannot connect to Metro:** confirm port 8081 is running, rerun its USB forwarding command, and open the installed development app. A standalone release APK does not connect to Metro.
- **Sign-in stops working after switching backends:** sign in again. Local and hosted backends may have different databases and session secrets.
- **Changed API URL is ignored:** stop Metro, set the variable in the same terminal that starts it, then restart with `--clear`. For a release APK, rebuild and reinstall it with the intended HTTPS URL.

## Checks

Run these from the repository root:

```powershell
npm run test:mobile-session
npm run test:routines
node mobile/tests/notificationActions.cjs
npm --prefix mobile run typecheck
```

Additional checks from the repository root:

```powershell
node mobile/tests/notification-dismissal.cjs
node mobile/tests/calendarSwipe.cjs
npm --prefix mobile test
```

From `mobile/`, check Expo dependency compatibility and export both platforms:

```powershell
cd 'D:\Code n Develop\my-projects\todo-list-app\mobile'
npx expo install --check
npx expo export --platform android --platform ios
```

### Editor navigation checks with mocked data

These checks use browser API fixtures, with no real account or database writes. Start the preview in one terminal:

```powershell
cd 'D:\Code n Develop\my-projects\todo-list-app\mobile'
npm run web -- --port 8086
```

In a second terminal:

```powershell
cd 'D:\Code n Develop\my-projects\todo-list-app\mobile'
npx playwright install chromium
node tests/editor-navigation.cjs
```

This verifies page presentation, picker stacking, Back/Cancel, saving, deletion, and routine-tab preservation at phone and tablet widths. Screenshots are saved under the ignored `mobile/artifacts/` directory. Native Back and keyboard behavior need a phone check.

### Browser integration checks with the real backend

Start the local backend on port 3000 as described above. In a second terminal, start the browser renderer on port 8081 using that backend:

```powershell
cd 'D:\Code n Develop\my-projects\todo-list-app\mobile'
$env:EXPO_PUBLIC_API_URL = 'http://127.0.0.1:3000'
npm run web -- --port 8081
```

In a third terminal:

```powershell
cd 'D:\Code n Develop\my-projects\todo-list-app\mobile'
npx playwright install chromium
npm run test:integration
```

This test uses the root `.env` database connection to create an isolated verified account, exercises the actual API, saves responsive screenshots under `mobile/artifacts/`, and deletes the account and its data in `finally`. It does not send emails. Its browser-only transport bridge handles CORS for the check. Use a development database. Stop any previous Metro process before starting another server on port 8081.

## Project structure

- `app/`: Next.js pages and API routes, including authentication, tasks, routines, special dates, and reminders.
- `lib/`: session handling, database access, validation, and shared scheduling logic.
- `mobile/`: React Native / Expo app and native Android project.
- `prisma/`: current database schema and database-related files.
- `proxy.ts`: request route protection.
