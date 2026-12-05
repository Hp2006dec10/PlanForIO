# Planforio mobile

Native React Native / Expo frontend for the existing Next.js application. It uses native views, inputs, sheets, icons, and date pickers. The workspace follows the web app's mobile layout: compact header, collection drawer, task rows, filter sheets, completion panel, Specials, and Routine views. Colors, Inter and JetBrains Mono fonts, spacing, and corner radii follow `DESIGN.md` and `app/globals.css`.

## Run on a phone

1. From the repository root, install and start the existing backend:

   ```sh
   npm install
   npm run dev -- --hostname 0.0.0.0
   ```

2. In a second terminal:

   ```sh
   cd mobile
   npm ci
   cp .env.example .env
   ```

   On PowerShell, use `Copy-Item .env.example .env`.

3. Set `EXPO_PUBLIC_API_URL` in `mobile/.env` to the Next.js backend's address. On a physical phone, use the computer's LAN address, such as `http://192.168.1.100:3000`. Keep the phone and computer on the same Wi-Fi. `localhost` on a phone refers to the phone. Android Emulator can use `http://10.0.2.2:3000`; iOS Simulator can use `http://localhost:3000`.

4. Run `npm start` and scan the QR code with an Expo Go version supporting SDK 58. Allow local-network access when prompted. A development build can also be used. Android emulator: `npm run android`. iOS simulator requires macOS: `npm run ios`.

Restart Expo after changing the environment file. Release builds require an HTTPS backend URL. The URL is public configuration; never put database, SMTP, or session secrets in the mobile environment.

## Shared backend

Deploy the accompanying backend changes before connecting to a hosted backend. No database migration is required for mobile support; the existing application's database and Routine migrations must already be configured.

- Login and OTP verification include the existing signed seven-day session in the response only when `x-planforio-client: native` is present. Browser clients retain their HTTP-only cookie flow.
- The mobile app stores the session in iOS Keychain / Android secure storage and sends it as `Authorization: Bearer …`. API ownership checks still apply. Invalid or expired credentials clear the local session; signing out removes the local credential. As with the existing web app, issued stateless sessions expire after seven days and are not centrally revoked on sign-out.
- `/api/auth/me` returns the authenticated user's public profile. Existing list, task, anniversary, and routine routes serve both frontends. Built-in collections are initialized through the shared helper for users who first sign in on mobile.
- List refresh runs on foregrounding and pull-to-refresh. Routine views refresh when foregrounded and every minute while active.
- Shared schedule validation and calendar calculations are imported directly from `../lib`. Metro watches that directory and resolves runtime dependencies from `mobile/node_modules`.

## Checks

```sh
npm run typecheck
npm test
npx expo install --check
npx expo export --platform android --platform ios
```

From the repository root, `npm run test:mobile-session` exercises real signed credentials, expiration, tampering, cookie fallback, and native bearer sessions. `npm run test:routines` covers shared routine calculations and ownership rules.

For repeatable UI and real API verification, start the backend on port 3000 and Expo on port 8081 with `EXPO_PUBLIC_API_URL=http://127.0.0.1:3000`, then run:

```sh
npx playwright install chromium
npm run test:integration
```

This check uses the root `.env` database connection to create an isolated verified test account, exercises the actual backend, saves responsive screenshots under ignored `artifacts/`, and deletes its test account and associated data in `finally`. It does not send emails. Its browser-only request bridge bypasses browser CORS for the preview; the iOS and Android apps use native networking. `npm run web` is a renderer preview, and connecting it directly to a separate browser origin requires a development proxy or a deliberately configured backend CORS policy.

Native date pickers, keyboard, safe areas, and accessibility behavior follow the device platform. Check these on real iOS and Android devices before distributing a signed app. No store upload or signed APK/IPA is included.

The installed Expo dependency tree currently reports three moderate npm audit findings through its fingerprint/minimatch tooling. A forced SDK downgrade was not applied.
