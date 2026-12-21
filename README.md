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

Use HTTPS for standalone release builds. For USB development against the local backend, use `http://127.0.0.1:3000` with port 3000 forwarding. The local-development commands below deliberately set a temporary override to select that backend. If using a hosted backend, skip the local backend/database setup and port 3000 forwarding, and use your hosted URL from `mobile/.env` instead. The development app still needs Metro; `npx expo run:android --device` normally sets up its USB forwarding. If Metro cannot connect over USB, forward port 8081 explicitly.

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

To apply a SQL upgrade to an existing database, run this from the repository root:

```powershell
npx prisma db execute --file ".\prisma\upgrade-routine-occurrence-overrides.sql"
```

Replace the quoted path to run any other SQL file. The command connects using `DIRECT_URL` if set, otherwise `DATABASE_URL` from `.env`; confirm it points to the database you intend to update. For a Supabase transaction-pooler URL on port 6543, the Prisma CLI automatically uses the same pooler's session port 5432 for SQL and schema commands. The running app continues to use `DATABASE_URL` as configured.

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

For Supabase on a serverless host such as Vercel, use the shared pooler for the host's `DATABASE_URL`: keep the working Session pooler URL's `aws-...pooler.supabase.com` host and credentials, but change its port from `5432` to `6543` for transaction mode. This shared pooler supports IPv4. A transaction URL with a `db....supabase.co` host uses the dedicated pooler and requires IPv6 or the IPv4 add-on. Session mode reserves a database connection per client and can produce `EMAXCONNSESSION` when multiple app instances exhaust the pool. Redeploy after updating the environment variable.

The application limits each instance's local PostgreSQL pool to one connection and reuses its Prisma client within that process. This reduces connection usage; it does not replace transaction pooling across serverless instances. Prisma 7 pool limits are configured in `lib/db.ts`, rather than with `connection_limit` URL parameters.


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

Android Done/Skip actions are saved to a native on-device queue before the notification is dismissed. JavaScript imports them into its durable completion queue and retries backend synchronization in the background. The native source patches run automatically during dependency installation and Gradle configuration; the notification config plugin preserves the hook when regenerating Android with Expo prebuild.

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
node mobile/tests/native-notification-queue.cjs
node mobile/tests/calendarSwipe.cjs
npm --prefix mobile test
```

From `mobile/`, check Expo dependency compatibility and export both platforms:

```powershell
cd 'D:\Code n Develop\my-projects\todo-list-app\mobile'
npx expo install --check
npx expo export --platform android --platform ios
```


## Project structure

- `app/`: Next.js pages and API routes, including authentication, tasks, routines, special dates, and reminders.
- `lib/`: session handling, database access, validation, and shared scheduling logic.
- `mobile/`: React Native / Expo app and native Android project.
- `prisma/`: current database schema and database-related files.
- `proxy.ts`: request route protection.
