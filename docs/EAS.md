# EAS + Firebase mobile setup (Expo)

WildWindow’s Expo app lives in [`apps/mobile`](../apps/mobile). EAS project id is committed in `app.config.ts` (`extra.eas.projectId`). Agents prepare repo config only. **Do not** run `eas build` / `eas submit` with production credentials, paste Expo tokens into git, or commit real Firebase `google-services.json` / `GoogleService-Info.plist`.

Committed config:

| Path                                                                                              | Role                                                                                            |
| ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| [`apps/mobile/app.config.ts`](../apps/mobile/app.config.ts)                                       | `owner`/`slug`/`extra.eas.projectId`, `googleServicesFile`, Maps API key plugin, EAS Update URL |
| [`apps/mobile/eas.json`](../apps/mobile/eas.json)                                                 | Build profiles `development`, `preview`, `production` + Update channels                         |
| [`apps/mobile/.eas/workflows/`](../apps/mobile/.eas/workflows/)                                   | EAS Workflows: development/preview builds, production deploy+submit, preview OTA                |
| [`apps/mobile/google-services.json.example`](../apps/mobile/google-services.json.example)         | Shape-only Android placeholder (not a real project)                                             |
| [`apps/mobile/GoogleService-Info.plist.example`](../apps/mobile/GoogleService-Info.plist.example) | Shape-only iOS placeholder (not a real project)                                                 |
| [`apps/mobile/README.md`](../apps/mobile/README.md)                                               | Short drop-path + env reminder                                                                  |

Icons / splash already live under `apps/mobile/assets/images/` (synced from `assets/`).

### Local day-to-day: Expo Go (default)

You do **not** need a custom `studio.arsalandev.wildwindow` development build to iterate. Default scripts force Expo Go even though `expo-dev-client` is installed (needed later for EAS `development` profile):

```bash
pnpm --filter mobile start     # expo start --go
pnpm --filter mobile android   # Expo Go on Android
pnpm --filter mobile ios       # Expo Go on iOS
```

Optional custom client (Google/Apple native sign-in, full native maps):

```bash
eas build --profile development --platform android   # or ios / all
pnpm --filter mobile start:dev-client                # expo start --dev-client
```

Without `--go`, `expo start` prefers a development build when `expo-dev-client` is present — that is what produced `No development build (studio.arsalandev.wildwindow) is installed`.

### What `eas init` writes vs what is committed

`eas init --id 36e6ca10-4761-4338-b057-bee2208b142b` (or interactive link) typically patches `app.config` with **public** link fields only — never tokens or Firebase downloads:

| Field                 | Usual `eas init`                  | In this repo                                                                       |
| --------------------- | --------------------------------- | ---------------------------------------------------------------------------------- |
| `extra.eas.projectId` | Yes — project UUID                | **Yes** — `36e6ca10-4761-4338-b057-bee2208b142b` (from Arsalan’s local `eas init`) |
| `owner`               | Often — Expo account username     | **Yes** — `arsalandev`                                                             |
| `slug`                | Yes                               | **Yes** — `wildwindow`                                                             |
| `updates.url`         | Sometimes / with Update setup     | **Yes** — `https://u.expo.dev/<projectId>`                                         |
| `runtimeVersion`      | Sometimes                         | **Yes** — `{ policy: 'appVersion' }`                                               |
| `eas.json` profiles   | Separate `eas build:configure`    | **Yes** — `development` / `preview` / `production` + Update channels               |
| EAS Workflows         | Separate (`.eas/workflows/*.yml`) | **Yes** — under `apps/mobile/.eas/workflows/`                                      |

If your local `app.config.ts` still differs after pulling this branch, keep only those public fields — discard any accidental secret paths.

---

## Exact paths for Firebase downloads

Register **Android** and **iOS** apps in Firebase with:

| Field           | Value                          |
| --------------- | ------------------------------ |
| Android package | `studio.arsalandev.wildwindow` |
| iOS bundle ID   | `studio.arsalandev.wildwindow` |

Then download and place (filenames matter; both are **gitignored** in the root `.gitignore` and `apps/mobile/.gitignore`, including `GoogleService-Info*.plist` variants):

| Platform | Console download             | Local path (repo)                          |
| -------- | ---------------------------- | ------------------------------------------ |
| Android  | **google-services.json**     | **`apps/mobile/google-services.json`**     |
| iOS      | **GoogleService-Info.plist** | **`apps/mobile/GoogleService-Info.plist`** |

Confirm ignore after dropping files:

```bash
git check-ignore -v apps/mobile/google-services.json apps/mobile/GoogleService-Info.plist
# expect a matching rule from .gitignore or apps/mobile/.gitignore
git status   # must NOT list those two paths
```

If either file was force-added or tracked before the ignore rules landed:

```bash
git rm --cached apps/mobile/google-services.json apps/mobile/GoogleService-Info.plist
```

Never `git add -f` them.

`app.config.ts` wires:

```ts
android.googleServicesFile → process.env.GOOGLE_SERVICES_JSON ?? './google-services.json'
ios.googleServicesFile     → process.env.GOOGLE_SERVICES_PLIST ?? './GoogleService-Info.plist'
```

Paths are relative to `apps/mobile/` (the Expo project root).

### Local / `eas build --local`

1. Drop the two real files at the paths above (or `cp *.example` then overwrite with console downloads).
2. From `apps/mobile`: `npx expo config --json` should still succeed; native prebuild/EAS build needs the real files present.

### EAS cloud builds (recommended for CI)

Do **not** commit the real files. In [expo.dev](https://expo.dev) → project **wildwindow** → Environment variables, upload **file** secrets:

| EAS env var             | File                           |
| ----------------------- | ------------------------------ |
| `GOOGLE_SERVICES_JSON`  | Android `google-services.json` |
| `GOOGLE_SERVICES_PLIST` | iOS `GoogleService-Info.plist` |

Attach them to the build environments that need native Google / Firebase (development, preview, production). EAS injects a filesystem path into those env vars; `app.config.ts` reads them preferentially.

Also add repository secret **`EXPO_TOKEN`** for [`.github/workflows/eas-build.yml`](../.github/workflows/eas-build.yml) (Actions → EAS Build, or `v*` tags).

---

## `EXPO_PUBLIC_FIREBASE_CONFIG` (JS SDK / email sign-in)

The mobile app uses the **Firebase JS SDK** for email/password (T6.7). That needs the **web** app’s public config JSON string (not the native JSON/plist, not a service account):

```bash
# apps/mobile/.env (gitignored; Expo loads .env from the mobile project root, not repo root) or EAS string env
EXPO_PUBLIC_FIREBASE_CONFIG={"apiKey":"...","authDomain":"...","projectId":"...","appId":"..."}
```

| Key                                 | Kind            | Where                                                            |
| ----------------------------------- | --------------- | ---------------------------------------------------------------- |
| `EXPO_PUBLIC_FIREBASE_CONFIG`       | Public (client) | Local `apps/mobile/.env`, EAS env for mobile builds / OTA        |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`  | Public (client) | Google sign-in; required on Android, optional on iOS (see below) |
| `EXPO_PUBLIC_API_URL`               | Public          | API origin the app calls                                         |
| `EXPO_PUBLIC_SITE_URL`              | Public          | Web origin for share-card OG images                              |
| `EXPO_PUBLIC_SENTRY_DSN`            | Public (client) | Mobile Sentry DSN (optional; inlined at JS bundle time)          |
| `EXPO_PUBLIC_POSTHOG_KEY` / `_HOST` | Public (client) | Mobile PostHog EU key / host (optional; inlined at bundle time)  |
| `FIREBASE_PROJECT_ID`               | Server          | API only (Railway) — T5.8                                        |
| `FIREBASE_SERVICE_ACCOUNT_JSON`     | **Secret**      | API only — never on mobile / EAS client                          |

Keys match [`.env.example`](../.env.example). Restrict the web API key in the Firebase console; still never commit filled env files.

---

## Android Maps API key (WPO-134)

The area picker coarse cell map ([`apps/mobile/components/area/CoarseCellMap.tsx`](../apps/mobile/components/area/CoarseCellMap.tsx)) uses `react-native-maps` 1.29. On Android that provider is Google Maps. A native binary whose `AndroidManifest.xml` has no `com.google.android.geo.API_KEY` crashes with:

`API key not found. Check that <meta-data android:name="com.google.android.geo.API_KEY" ...>`

`app.config.ts` reads `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` and passes it to the **`react-native-maps` config plugin** as `androidGoogleMapsApiKey`. That is the Expo SDK 58 path for this library (not `expo-maps`, and not a literal `process.env…` string inside `app.json`). The plugin writes `<meta-data android:name="com.google.android.geo.API_KEY" …>` during prebuild when the value is non-empty, and omits the tag when it is empty. Empty is fine for local config and Expo Go. **Preview and production need the key.** iOS stays on Apple Maps: do not set `iosGoogleMapsApiKey` (no MapKit entitlement; see the capability table below).

This key is a **Maps SDK for Android** API key. It is not the Firebase web API key inside `EXPO_PUBLIC_FIREBASE_CONFIG`, and it is not `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`.

What Arsalan must do once, then ship a **new Android binary**. An OTA update cannot add or change AndroidManifest meta-data, so installed builds keep crashing until they are replaced by a binary that was prebuilt with the variable set.

1. In Google Cloud Console, use the same project as Firebase: **`wildwindow-3bb56`** (project number **`596238069543`**).
   - **APIs & Services → Library** → enable **Maps SDK for Android**.
   - **APIs & Services → Credentials → Create credentials → API key**.
   - Edit the key. **Application restrictions → Android apps.** Add package **`studio.arsalandev.wildwindow`** once per signing certificate **SHA-1**:
     - EAS keystore for each profile that opens the map (`cd apps/mobile && eas credentials -p android` → **Keystore** → **SHA1**): **preview**, **production**, and **development** if those builds show the map.
     - **Google Play App Signing** SHA-1 for any Play install (Play Console → WildWindow → **Test and release → App integrity → App signing → App signing key certificate**). Play re-signs the uploaded AAB, so the upload-key SHA-1 alone does not match Play installs.
   - **API restrictions:** restrict the key to **Maps SDK for Android**.
2. Expo dashboard → project **wildwindow** → **Environment variables**. Create **`EXPO_PUBLIC_GOOGLE_MAPS_API_KEY`** as visibility **Plain text** (EAS rejects secret visibility for `EXPO_PUBLIC_*`) on **preview** and **production**. Add **development** as well when those builds should show the map. Do not commit the value. Do not put it in `eas.json`.
3. Rebuild Android (`eas build --profile preview` or `production`, platform android) and install that binary. The Sentry crash stops only on builds that had the variable set when the manifest was generated.

Local prebuild can read the same name from `apps/mobile/.env` (gitignored; Expo loads `.env` from the mobile project root, not the repo root). EAS cloud builds read the dashboard variable.

```bash
# apps/mobile/.env or EAS Plain text — value is a Maps SDK for Android key, not committed
EXPO_PUBLIC_GOOGLE_MAPS_API_KEY=
```

---

## Apple and Google sign-in (T6.7)

The sign-in screen (S-02) offers **Continue with Apple** (iOS only) and **Continue with Google** (iOS + Android). Both get a native ID token and exchange it with Firebase Auth (`signInWithCredential`) in `apps/mobile/lib/auth/`. They are not disabled: if a console step below is missing, the tap fails with a plain message ("That sign-in method is not set up yet") instead of a dead button. They need a **native build** (preview / production / development client); Expo Go shows "not available on this device or build".

What the repo already does (no secrets committed): `expo-apple-authentication`, `expo-crypto` (nonce) and `@react-native-google-signin/google-signin` are installed and added to `app.config.ts` plugins; `ios.usesAppleSignIn: true`; the Google plugin reads the existing `GoogleService-Info.plist` / `google-services.json` and adds the reversed-client-ID URL scheme.

What Arsalan must do once (then ship a new build):

1. **Firebase Console -> Authentication -> Sign-in method**: enable **Apple** (no Services ID or key is needed for the native iOS flow) and **Google** (pick a support email).
2. **Firebase Console -> Project settings -> Your apps -> Android (`studio.arsalandev.wildwindow`)**: add the **SHA-1 and SHA-256** fingerprints for **every** signing key you test or ship with — missing the fingerprint of the installed build's signer makes the Google account chooser open and then fail with `google:10` (`DEVELOPER_ERROR`):
   - **EAS keystore (upload / preview / development)**: run `cd apps/mobile && eas credentials -p android`, pick each profile you build (`production`, `preview`, `development`), open **Keystore**, and copy both **SHA1** and **SHA256**.
   - **Google Play App Signing key** (required for any Play Internal / Closed / Production install — Play re-signs your uploaded AAB with a different key): Play Console -> WildWindow -> **Test and release -> Setup -> App signing** -> **App signing key certificate** -> copy **SHA-1** and **SHA-256** (not only the Upload key certificate).
   - **Local debug keystore** (only if building locally with `./gradlew assembleDebug`): `keytool -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey -storepass android`.
3. **Re-download both native files after enabling Google and adding SHA fingerprints**:
   - Confirm `google-services.json` now has non-empty `oauth_client` entries containing both `client_type: 1` (Android, one per SHA-1) and `client_type: 3` (Web), and `GoogleService-Info.plist` contains `CLIENT_ID` / `REVERSED_CLIENT_ID`.
   - Replace the EAS file env vars `GOOGLE_SERVICES_JSON` and `GOOGLE_SERVICES_PLIST` in every active environment (`development`, `preview`, `production`) — or the local gitignored files.
4. **Google web client ID (`EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`)**: Firebase Console -> Authentication -> Sign-in method -> Google -> _Web SDK configuration_ -> **Web client ID** (ends `.apps.googleusercontent.com`; matches the `client_type: 3` entry in `google-services.json` and the **Web client (auto created by Google Service)** in Google Cloud Console -> APIs & Services -> Credentials). **Do not** paste the Android (`client_type: 1`) or iOS OAuth client ID here. Set it as **Plain text** in the EAS environments (`development`, `preview`, `production`) and local `.env`. Required on Android (no ID token without it, and needed in EAS dashboard for OTA updates); recommended on iOS.
5. **Apple Developer -> Identifiers -> `studio.arsalandev.wildwindow`**: Sign in with Apple is switched on by EAS from the app config on the next iOS build. Run that build interactively once (`eas build -p ios --profile production`) so EAS can regenerate the provisioning profile; non-interactive CI cannot update capabilities.
6. **Google Cloud Console** (same project as Firebase):
   - Open **Google Auth Platform -> Branding / Audience** (OAuth consent screen): confirm **App name**, **User support email**, and authorised domain (`arsalandev.studio`) are set, and **Publishing status** is **In production** (or, while in **Testing**, add your Android Google account under **Test users**). Missing consent-screen fields or unlisted accounts produce `google:12500` (`SIGN_IN_FAILED`).
   - If you restrict the Firebase **Web API key** (used by `EXPO_PUBLIC_FIREBASE_CONFIG`) in Google Cloud Console -> Credentials, restrict it by **API** (Identity Toolkit API, Token Service API) — **not** by HTTP referrer, because React Native Firebase JS requests send no `Referer` header.
7. **Build and test on a device**: `eas build --profile production` (or `preview`), then sign in with Apple and Google, check the account appears in Firebase Authentication, and that the profile tab shows the signed-in state. Then resubmit to App Store Connect / Play.
8. **App Store Connect -> App Privacy**: sign-in with Apple/Google collects email and name (already covered by the email sign-in answer in `docs/STORE_READINESS.md`); no tracking.

### Android Google sign-in troubleshooting (WPO-128 / WPO-136)

Play installs are signed by the Play App Signing key; its SHA-1 and SHA-256 must be in Firebase before Google Sign-In works. EAS cloud builds sign with the EAS-managed upload keystore (not a local `signingConfigs.debug` from a prebuild); Play then re-signs the uploaded AAB. After changing `GOOGLE_SERVICES_JSON` or `EXPO_PUBLIC_*` in EAS, create a new build (or an OTA for JS-only `EXPO_PUBLIC_*` changes) — an older binary will not pick up dashboard env updates.

When sign-in fails for a setup or unexpected reason, the sign-in screen shows a non-PII diagnostic line (`Error code: <code>`) under the message and records `code` + `detailCode` to Sentry (breadcrumb + exception) and PostHog (`auth_sign_in_failed`). Use the on-screen code to pinpoint the cause:

| Error code on screen                                                 | Meaning                                                                         | Fix                                                                                                                                                                                                                                                                                                                                                                 |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `google:10`                                                          | Android `DEVELOPER_ERROR` after the account chooser                             | Add the installed build's **SHA-1 + SHA-256** (Play App Signing key for Play installs; EAS keystore for preview/dev APKs) in Firebase Console; verify `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` is the **Web** (`client_type: 3`) client ID from the same project. Allow 5–15 min for Google propagation; re-download `google-services.json` before the next native build. |
| `google:12500`                                                       | Android `SIGN_IN_FAILED` after the account chooser                              | Set **App name** + **User support email** on Google Cloud OAuth consent screen and publish to **Production** (or add the account to **Test users**); verify SHA-1 and Play Services are up to date.                                                                                                                                                                 |
| `google:missing_web_client_id`                                       | `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` was empty in the bundle                      | Set `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (Plain text) in the EAS environment (`preview`/`production`) and ship an OTA update or rebuild.                                                                                                                                                                                                                              |
| Build older than env change                                          | Installed binary still has the previous `EXPO_PUBLIC_*` / native Firebase files | After changing `GOOGLE_SERVICES_JSON` or `EXPO_PUBLIC_*` in EAS, create a new build (native file changes) or publish an OTA for JS-only env keys; reinstall / update before retesting Google Sign-In.                                                                                                                                                               |
| `google:no_id_token`                                                 | Google returned a user without an ID token                                      | Confirm `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` is the **Web** OAuth client ID (`client_type: 3`), not the Android client ID (`client_type: 1`).                                                                                                                                                                                                                         |
| `google:7` / `google:15`                                             | Play Services `NETWORK_ERROR` / `TIMEOUT`                                       | Check device connectivity / VPN / Play Services.                                                                                                                                                                                                                                                                                                                    |
| `firebase:auth/operation-not-allowed`                                | Google provider is disabled in Firebase Authentication                          | Enable **Google** under Firebase Console -> Authentication -> Sign-in method.                                                                                                                                                                                                                                                                                       |
| `firebase:auth/invalid-credential`                                   | Firebase rejected the Google ID token                                           | Confirm `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` belongs to the **same** Firebase project as `EXPO_PUBLIC_FIREBASE_CONFIG` and matches Firebase's Google _Web SDK configuration_.                                                                                                                                                                                         |
| `firebase:auth/invalid-api-key` / `firebase:auth/app-not-authorized` | Firebase Web API key rejected the mobile request                                | Check `EXPO_PUBLIC_FIREBASE_CONFIG` and remove any HTTP-referrer restriction on the Firebase Web API key in Google Cloud Console.                                                                                                                                                                                                                                   |

#### Diagnostic script (`google:10` / `provider_not_configured`)

`apps/mobile/scripts/google-signin-diagnose.mjs` compares the downloaded `google-services.json`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` and the signing SHA-1 of the **installed** build, and prints PASS / FAIL / SKIP per check with a next action. It diagnoses only; it changes nothing and a clean report does not prove sign-in works. Plain Node, no install needed. It never prints OAuth client IDs or certificate hashes read from `google-services.json` (it reports counts and match/mismatch only; compare values in Firebase Console). It echoes only what you pass in (`--sha1`, Web client ID) plus package and project id/number, and reads only the one env key from `.env` / EAS output.

```bash
cd apps/mobile
# google-services.json: first arg, $GOOGLE_SERVICES_JSON, ./ or apps/mobile/ (gitignored download)
pnpm diagnose:google-signin -- ./google-services.json \
  --sha1 AA:BB:...:FF \
  --web-client-id 1234-abc.apps.googleusercontent.com   # optional; else env / .env / --eas-env
```

| Input                                 | Source                                                                                                                                                                                                                                                                  |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web client ID                         | `--web-client-id`, `$EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `apps/mobile/.env*`, repo-root `.env*`, `--eas-env preview` (runs `eas env:list`, best effort), or `--eas-env-file <saved output>`. Differing values fail.                                                      |
| SHA-1 of the installed build's signer | `--sha1` (colons optional, repeatable) or `--fingerprints-file <file>`: paste any text containing fingerprints (`eas credentials -p android` keystore output, `keytool -list -v`, Play Console App signing page). SHA-1 and SHA-256 are auto-detected. `-` reads stdin. |
| SHA-256                               | Informational only: `google-services.json` records `certificate_hash` as SHA-1, so SHA-256 cannot be verified from the file.                                                                                                                                            |

Checks: file parses and lists the Android package; `client_type 1` entries carry certificate hashes (an empty `oauth_client` means the file was downloaded before Google sign-in / the SHA-1 was set up); a `client_type 3` (Web) entry exists; the Web client ID equals a `client_type 3` ID (and is not a type 1/2 ID or from another project number); each supplied SHA-1 is in the file. Exit code `1` when any check fails, `2` for bad usage; add `--json` for machine-readable output (`--help` lists all options). Run it once per EAS environment's file (`GOOGLE_SERVICES_JSON`) and with the SHA-1 of the Play App Signing key when testing a Play install. Unit tests: `apps/mobile/__tests__/google-signin-diagnose.test.ts`.

### Sign in with Apple token revocation on account delete (WPO-125)

Apple requires apps that offer Sign in with Apple to revoke the user's Apple token when the account is deleted (App Review 5.1.1(v), PRD PR6). Flow:

1. On **Delete account** (S-16), if the Firebase user has the `apple.com` provider, the app shows the Sign in with Apple sheet once more and gets a fresh single-use `authorizationCode`. The Apple ID must match the linked one (`apple_account_mismatch` otherwise). Cancelling aborts the delete. Email and Google accounts skip this step.
2. `DELETE /v1/me` carries `{ "appleAuthorizationCode": "..." }`. The API exchanges the code at `https://appleid.apple.com/auth/token` using an ES256 client-secret JWT signed with the `.p8` key, then calls `/auth/revoke` with the refresh token (`apps/api/src/me/apple-revoke.ts`).
3. If Apple rejects or is unreachable the API returns `APPLE_REVOKE_FAILED` (502) or `APPLE_AUTH_CODE_INVALID` (400) and **does not delete** the account, so the user can retry. Without a code, or when the env below is unset, the delete proceeds and the API logs a warning (no secrets).

Arsalan sets these on the **API** service only (Railway; secrets never go to web or mobile; see `docs/RAILWAY.md`):

| Env                 | Value                                                                                                                                                                    |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `APPLE_TEAM_ID`     | Apple Developer -> Membership -> Team ID                                                                                                                                 |
| `APPLE_KEY_ID`      | Key ID of a key with **Sign in with Apple** enabled (Certificates, Identifiers & Profiles -> Keys -> +; configure it with primary App ID `studio.arsalandev.wildwindow`) |
| `APPLE_PRIVATE_KEY` | Full contents of the downloaded `AuthKey_<KeyID>.p8` (downloadable once). A single line with literal `\n` between lines also works.                                      |
| `APPLE_CLIENT_ID`   | `studio.arsalandev.wildwindow` (the iOS bundle ID; the native flow's `client_id`)                                                                                        |

Verify on a device build: sign in with Apple, delete the account, then check iPhone Settings -> Apple ID -> Sign in with Apple: WildWindow should no longer be listed (it can take a minute). API logs show no warning when revoke ran.

---

## What Arsalan must do (click-path)

1. **Firebase console** → create/finish project → enable **Email/Password** (and later Google / Apple providers).
2. Add **Web**, **Android**, and **iOS** apps. Android package + iOS bundle = `studio.arsalandev.wildwindow`.
3. Download **google-services.json** → save as `apps/mobile/google-services.json` (local only).
4. Download **GoogleService-Info.plist** → save as `apps/mobile/GoogleService-Info.plist` (local only).
5. Copy the **web** app config object into `EXPO_PUBLIC_FIREBASE_CONFIG` (local `.env` and/or EAS).
6. Set API `FIREBASE_PROJECT_ID` + `FIREBASE_SERVICE_ACCOUNT_JSON` on Railway (T5.8) — not in the mobile app.
7. Google Cloud OAuth clients for iOS/Android; Apple Developer + Sign in with Apple capability.
8. Upload the two native files as EAS file env vars (`GOOGLE_SERVICES_JSON`, `GOOGLE_SERVICES_PLIST`) if using cloud builds.
9. From `apps/mobile` (Expo account logged in):

   ```bash
   eas build --profile development --platform all   # or preview
   ```

10. Enable Apple and Google sign-in using the checklist in [Apple and Google sign-in](#apple-and-google-sign-in-t67) below, then rebuild.

**Acceptance (T9.6):** `eas build --profile preview` succeeds for iOS and Android once credentials and the google-services files (local or EAS secrets) are in place.

---

## Profiles and channels

| Profile (`eas.json`) | Distribution | Update channel | Notes                                                   |
| -------------------- | ------------ | -------------- | ------------------------------------------------------- |
| `development`        | internal     | `development`  | `developmentClient: true` — Google/Apple native sign-in |
| `preview`            | internal     | `preview`      | Android APK; iOS ad hoc (needs `eas device:create`)     |
| `production`         | store        | `production`   | Android AAB; iOS App Store build; `autoIncrement`       |

Every profile extends `base` (pnpm `9.15.9`, `SENTRY_DISABLE_AUTO_UPLOAD=true`) and selects the matching **EAS environment** (`development` / `preview` / `production`) for dashboard variables. `preview` and `production` also commit the **public** live URLs as `env` (`EXPO_PUBLIC_API_URL` = the Railway API, `EXPO_PUBLIC_SITE_URL` = the web site); `app.config.ts` throws when an EAS `preview` / `production` build resolves to a non-`https` API URL, so a store binary can never ship pointing at `localhost`.

`apps/mobile/package.json` has `eas-build-post-install`, which builds the workspace packages (`shared`, `geoprivacy`, `scoring`) with Turborepo on the EAS builder, because the app imports their `dist/` output.

Versioning: `app.config.ts` `version` is the user-facing version (`0.1.0`) and also the **runtime version** (OTA updates only reach binaries with the same version). Build number / `versionCode` are managed remotely (`appVersionSource: remote`) and bumped by `autoIncrement`. Bump `version` whenever native code or native config changes.

Store submit profile (`submit.production`): iOS uploads to **TestFlight** only; Android uploads to the **internal** track as a **draft** for package `studio.arsalandev.wildwindow`. Nothing reaches the public stores until Arsalan promotes it in App Store Connect / Play Console. Automated Android submit still needs the Google Service Account key assigned on EAS (see Google Play runbook + troubleshooting below).

EAS Update URL in `app.config.ts`: `https://u.expo.dev/36e6ca10-4761-4338-b057-bee2208b142b` with `runtimeVersion.policy: 'appVersion'`.

**OTA or new binary?** JS-only changes (screens, `lib/navigation-options.ts` header options, copy, styles) reach installed binaries with the same `version` through `publish-production-update.yml` (OTA, `production` channel). A new build is only needed for native changes: new native modules or plugins, `app.config.ts` native fields (entitlements, `infoPlist`, Firebase files, the Android Maps `com.google.android.geo.API_KEY` meta-data), or an SDK / React Native upgrade. The Maps key is read at prebuild from `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY`; an OTA update cannot add that manifest tag. Navigation header options (`headerBackButtonDisplayMode`, `headerTransparent`) are JS props, so they ship OTA. An agent never runs `eas build`, `eas submit` or `eas workflow:run`; Arsalan triggers those.

**Observability env keys (mobile):** `EXPO_PUBLIC_SENTRY_DSN`, `EXPO_PUBLIC_POSTHOG_KEY`, and `EXPO_PUBLIC_POSTHOG_HOST` (defaults to `https://eu.i.posthog.com`) are **Plain** optional vars set per EAS environment (or in `apps/mobile/.env` locally — Expo does not read the repo-root `.env`). Because `EXPO_PUBLIC_*` vars are inlined at JS bundle time, adding or changing them in the EAS dashboard requires a new build or OTA update (`eas update` / workflow with that EAS environment) before installed devices pick them up. `eas.json` `base` sets `SENTRY_DISABLE_AUTO_UPLOAD=true`, so builds do not upload source maps (stacks appear minified in Sentry) and need no `SENTRY_AUTH_TOKEN`. Events and transactions pass through `scrubSentryEvent` / `createAnalytics` (no coordinates).

**Native header conventions (iOS):** every pushed screen inherits `stackScreenOptions` (`headerBackButtonDisplayMode: 'minimal'`, `headerTransparent: false`) from the root `Stack`. On iOS 26 (Liquid Glass) the header is translucent unless `headerTransparent` is explicit, which puts scene content under the nav bar. Do not override these per screen; a test in `apps/mobile/__tests__/navigation-options.test.tsx` fails if a route does.

---

## EAS Workflows (build / submit / OTA)

Workflow YAML lives next to `eas.json` under [`apps/mobile/.eas/workflows/`](../apps/mobile/.eas/workflows/):

| Workflow                        | Trigger                                                                                     | What it does                                                           |
| ------------------------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `create-development-builds.yml` | Manual (`workflow_dispatch`)                                                                | Android + iOS `development` builds                                     |
| `build-preview.yml`             | Manual                                                                                      | Android + iOS `preview` builds (no store submit)                       |
| `deploy-to-production.yml`      | Manual (push-to-`main` left commented until store credentials + GitHub↔Expo link are ready) | Fingerprint → build+submit if needed, else OTA on `production` channel |
| `publish-preview-update.yml`    | Manual only (no PR/`cursor/**` push — that was failing checks without Expo Update ready)    | OTA to `preview` channel                                               |
| `publish-production-update.yml` | Manual                                                                                      | OTA to `production` channel (JS/assets only, same app version)         |

Run from the Expo app root:

```bash
cd apps/mobile
eas workflow:run .eas/workflows/create-development-builds.yml
eas workflow:run .eas/workflows/build-preview.yml
eas workflow:run .eas/workflows/deploy-to-production.yml
eas workflow:run .eas/workflows/publish-preview-update.yml
eas workflow:run .eas/workflows/publish-production-update.yml
```

Because the Expo project lives in `apps/mobile`, set **Project settings → GitHub → Base directory** to `apps/mobile` in the Expo dashboard so Expo finds `.eas/workflows/` and `eas.json`.

### Credentials Arsalan must configure (never commit)

| Need                                 | Where / command                                                                                        | Notes                                                                   |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| Expo login / robot token             | `eas login` locally; GitHub secret `EXPO_TOKEN` for Actions                                            | No token in git                                                         |
| iOS build signing                    | `eas credentials:configure-build -p ios -e production` (and development/preview as needed)             | Apple Developer account                                                 |
| App Store Connect API key (submit)   | `eas credentials --platform ios`                                                                       | For Expo Submit                                                         |
| Android keystore                     | `eas credentials --platform android`                                                                   | EAS can manage                                                          |
| Google Play service account (submit) | Expo Credentials → Android → `studio.arsalandev.wildwindow` → GSA key, or `eas credentials -p android` | Required before dashboard / Workflows submit; see troubleshooting below |
| Firebase native files                | EAS file env `GOOGLE_SERVICES_JSON` / `GOOGLE_SERVICES_PLIST`                                          | Or local gitignored paths                                               |
| Link GitHub ↔ Expo project           | expo.dev → project → GitHub                                                                            | Needed before re-enabling push triggers                                 |

Agents do **not** run `eas build` / `eas submit` / `eas workflow:run` with production credentials.

---

## Ship to the App Store and Google Play (runbook)

Agents prepare config only. Everything below needs Arsalan's accounts, payments or credentials. Do these in order.

### 0. Costs and accounts

| What                                 | Cost         | Where                                                                         |
| ------------------------------------ | ------------ | ----------------------------------------------------------------------------- |
| Apple Developer Program              | $99 / year   | [developer.apple.com/programs](https://developer.apple.com/programs/enroll/)  |
| Google Play Console (developer)      | $25 one-time | [play.google.com/console/signup](https://play.google.com/console/signup)      |
| Expo account `arsalandev` + EAS plan | Free tier OK | [expo.dev](https://expo.dev) (free tier has limited build minutes and queues) |

Apple and Google both ask for identity verification (Google may also require a D-U-N-S number for an organisation account). Allow time for review.

### 1. Expo account, GitHub link and `EXPO_TOKEN`

1. Sign in at [expo.dev](https://expo.dev) as `arsalandev`; open project **wildwindow** (id `36e6ca10-4761-4338-b057-bee2208b142b`).
2. **Project settings → GitHub** → connect `arsalan-arshad/wildwindow`; set **Base directory** to `apps/mobile`.
3. **Account settings → Access tokens → Create token**. In GitHub: repo **Settings → Secrets and variables → Actions → New repository secret** `EXPO_TOKEN` (used by `.github/workflows/eas-build.yml`).
4. Locally: `npm i -g eas-cli && eas login`.

### 2. EAS environment variables (Expo dashboard → project → Environment variables)

Create each variable once per environment (**Production**, **Preview**, and **Development** where useful). `EXPO_PUBLIC_*` values are compiled into the JS bundle, so they are public by design: use visibility **Plain text** (EAS rejects secret visibility for `EXPO_PUBLIC_`).

| Name                                | Type     | Production value                                                                  | Notes                                                                                                          |
| ----------------------------------- | -------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `EXPO_PUBLIC_API_URL`               | Plain    | `https://api-production-fb747925.up.railway.app`                                  | Also committed in `eas.json` for builds; **needed here for OTA** (`eas update` does not read `eas.json` `env`) |
| `EXPO_PUBLIC_SITE_URL`              | Plain    | `https://wildwindow.arsalandev.studio`                                            | Same note as above                                                                                             |
| `EXPO_PUBLIC_FIREBASE_CONFIG`       | Plain    | Firebase **web** app config JSON (one line)                                       | Email sign-in; see section above                                                                               |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`  | Plain    | Google OAuth **Web** client ID (`*.apps.googleusercontent.com`, `client_type: 3`) | Required on Android for Google sign-in (and needed here for OTA); never use the Android client ID              |
| `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY`   | Plain    | Maps SDK for Android key (package `studio.arsalandev.wildwindow` + SHA-1)         | Preview + production. Native rebuild required; OTA cannot add the manifest meta-data. Not the Firebase web key |
| `EXPO_PUBLIC_SENTRY_DSN`            | Plain    | Sentry DSN (optional)                                                             | Leave unset to disable                                                                                         |
| `EXPO_PUBLIC_POSTHOG_KEY` / `_HOST` | Plain    | PostHog project key / host (optional)                                             | Leave unset to disable                                                                                         |
| `GOOGLE_SERVICES_JSON`              | **File** | Android `google-services.json` from Firebase                                      | Visibility **Sensitive**; required for Android builds                                                          |
| `GOOGLE_SERVICES_PLIST`             | **File** | iOS `GoogleService-Info.plist` from Firebase                                      | Visibility **Sensitive**; required for iOS builds                                                              |

Never add `FIREBASE_SERVICE_ACCOUNT_JSON`, database URLs or other server secrets to Expo.

### 3. Apple (iOS)

1. Enrol in the Apple Developer Program ($99/year).
2. [App Store Connect](https://appstoreconnect.apple.com) → **Apps → + → New App**: platform iOS, name **WildWindow**, bundle ID `studio.arsalandev.wildwindow` (register it under Certificates, Identifiers & Profiles first if it is not in the list; the first `eas build` can also register it), SKU e.g. `wildwindow-ios`.
3. **Users and Access → Integrations → App Store Connect API → Team Keys → +**: access **App Manager**, download the `.p8` once, note the Key ID and Issuer ID.
4. In a terminal: `cd apps/mobile && eas credentials --platform ios` → production → set up **App Store Connect API key** (upload the `.p8`) and let EAS generate the distribution certificate + provisioning profile.
5. Committed in `eas.json`: `submit.production.ios.ascAppId` (`6841809253`, the numeric Apple ID from App Store Connect → App Information — public, not a secret). This is **required** for non-interactive iOS auto-submit builds (Git-triggered EAS builds with `autoSubmit: true` and `deploy-to-production.yml`); without it EAS fails in `Resolve build configuration` with `Set ascAppId in the submit profile (eas.json)`.
6. Fill the store listing, privacy labels and age rating from [`docs/STORE_READINESS.md`](STORE_READINESS.md), and add screenshots.

### 4. Google Play (Android)

1. Create the Play Console developer account ($25) and finish identity verification.
2. **Create app**: name **WildWindow**, default language, **App**, **Free**, accept declarations. Package name is taken from the first upload: `studio.arsalandev.wildwindow`.
3. Complete **App content** (privacy policy URL `https://wildwindow.arsalandev.studio/privacy`, Data safety, content rating, target audience 13+, ads: none) from [`docs/STORE_READINESS.md`](STORE_READINESS.md).
4. **First upload is manual** (Google's API cannot create a new app's first release): run `eas build --profile production --platform android`, download the `.aab`, and upload it under **Testing → Internal testing → Create new release**. Enrol in Play App Signing when prompted.
5. Service account for later automated submits: Google Cloud Console → enable **Google Play Android Developer API** → **IAM → Service accounts → Create** → **Keys → Add key → JSON**. In Play Console → **Users and permissions → Invite new users**, add the service account email with release permissions for this app (app access + release to testing tracks / manage testing tracks; draft apps if offered).
6. **Assign that key to this app on Expo** (required before any dashboard / Workflows / `--non-interactive` submit). Either:
   - Expo dashboard → project **wildwindow** → **Credentials** → Android → **`studio.arsalandev.wildwindow`** → **Service credentials** → **Google service account key for Expo Submit** → **Add a Google Service Account Key** → upload the JSON (never commit it), or
   - `cd apps/mobile && eas credentials --platform android` → production → **Google Service Account** → **Manage your Google Service Account Key for Play Store Submissions** → **Set up…** / upload or choose a saved key (and let EAS manage the upload keystore).
7. New personal Play accounts must typically run a **closed test** with a minimum number of testers for about 14 days before **Production** access; check the current rule in Play Console.

#### Troubleshooting: `eas-cli failed to resolve submission config` (Prepare credentials)

Symptom: Expo Workflow **Submit app to Play Store** (or `deploy-to-production.yml` submit job) fails in **~20s** at **Prepare credentials** with:

`eas-cli failed to resolve submission config. Add EXPO_DEBUG: "1" to the job env to see the error.`

That message is a **wrapper**. Expo Submit / Workflows run `eas-cli` **non-interactively**, so they cannot prompt you to upload a key. The real underlying error is almost always:

`Google Service Account Keys cannot be set up in --non-interactive mode.`

Meaning: no Google Service Account key is **assigned** to package `studio.arsalandev.wildwindow` in EAS Credentials (upload keystore alone is not enough — that signs the AAB; the service account is what talks to Play Console).

| Check                            | What to do                                                                                                                                                                                                                                                              |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Key assigned on Expo?            | Dashboard path in step 6 above, or `eas credentials -p android` and confirm **Submissions: Google Service Account Key…** is present for `studio.arsalandev.wildwindow`.                                                                                                 |
| Play API enabled?                | Google Cloud project that owns the key → enable **Google Play Android Developer API**.                                                                                                                                                                                  |
| Service account invited in Play? | Play Console → **Users and permissions** → service account email has access to this app + release/testing permissions.                                                                                                                                                  |
| App exists + first AAB?          | Create the Play app; prefer a **manual first internal release** (step 4) before relying on API submit.                                                                                                                                                                  |
| See the real error next time     | `deploy-to-production.yml` submit jobs set `EXPO_DEBUG: "1"`. For a one-off dashboard **Expo Submit**, re-run after the key is assigned, or locally: `cd apps/mobile && EXPO_DEBUG=1 eas submit -p android --latest --profile production` (interactive once if needed). |

Repo `eas.json` `submit.production.android` already sets `applicationId`, `track: internal`, and `releaseStatus: draft`. Do **not** add `serviceAccountKeyPath` pointing at a committed JSON file. Do **not** paste the key into chat or git.

This is **submit-only**: a finished production Android build can still fail when you click **Submit** on expo.dev until step 6 is done.

### 5. First build and submit

```bash
cd apps/mobile
eas build --profile preview --platform android            # smoke test, installable APK
eas build --profile production --platform all              # interactive the first time (credentials)
eas workflow:run .eas/workflows/deploy-to-production.yml   # build if needed, submit to TestFlight + Play internal draft
```

Later, re-enable the commented `push` trigger in `deploy-to-production.yml` if you want every merge touching the app to deploy; JS-only changes then go out as OTA to the `production` channel automatically.

### 6. Promote to the public

- **iOS:** TestFlight build processed → add internal/external testers → App Store Connect → version page → select build → **Submit for Review**.
- **Android:** Play Console → promote the internal release to closed/open testing, then **Production** when allowed; complete the release rollout.

Agents cannot finish steps 1–6 without these credentials, and they never publish to either store.

---

## iOS capabilities and Info.plist (what to leave on or off)

Source of truth: `apps/mobile/app.config.ts`. Bundle ID `studio.arsalandev.wildwindow`. EAS syncs capabilities from the app config on build, so do not toggle extras by hand in the Apple Developer portal.

| Item                                                                                                        | Setting         | Why                                                                                                                                                                                                             |
| ----------------------------------------------------------------------------------------------------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NSLocationWhenInUseUsageDescription`                                                                       | **ON**          | "Use my location" in the area picker (`lib/my-location.ts`). Snapped to a res-7 cell on device; exact lat/lng is discarded.                                                                                     |
| `NSPhotoLibraryUsageDescription`                                                                            | **ON**          | Logbook photo picker (`expo-image-picker`). GPS EXIF is stripped on device before upload.                                                                                                                       |
| `ITSAppUsesNonExemptEncryption = false`                                                                     | **ON (plist)**  | Only standard HTTPS/TLS, so no export-compliance prompt per upload.                                                                                                                                             |
| Sign in with Apple capability                                                                               | **ON**          | `ios.usesAppleSignIn: true` + `expo-apple-authentication`. Apple requires it because Google sign-in is offered (guideline 4.8). EAS adds `com.apple.developer.applesignin` to the App ID on the next iOS build. |
| Push Notifications (`aps-environment`)                                                                      | **OFF**         | No push in the MVP (PRD W2 is post-MVP / Pro). Do not add `expo-notifications` until then.                                                                                                                      |
| Background Modes (location, fetch, remote-notification)                                                     | **OFF**         | `isIosBackgroundLocationEnabled: false`; no `UIBackgroundModes`. We only read location in the foreground.                                                                                                       |
| Always / Always-and-When-In-Use location                                                                    | **OFF**         | Only When-In-Use is requested and declared.                                                                                                                                                                     |
| Camera, Microphone, Contacts, Bluetooth, Motion, Face ID, Tracking (ATT / `NSUserTrackingUsageDescription`) | **OFF**         | Not used (`cameraPermission: false`, `microphonePermission: false`). No ad SDKs, no cross-app tracking; in App Store Connect answer "No" to tracking.                                                           |
| Associated Domains (universal links)                                                                        | **OFF for now** | Only the `wildwindow://` scheme is used. Add `applinks:wildwindow.arsalandev.studio` (plus an `apple-app-site-association` file on the web app) only when share-card links should open the app.                 |
| In-App Purchase                                                                                             | **OFF**         | Pro billing is post-MVP (P1.2); enable then.                                                                                                                                                                    |
| HealthKit, HomeKit, Apple Pay, iCloud, App Groups, Maps (MapKit entitlement)                                | **OFF**         | Not used. `react-native-maps` uses Apple Maps without a special capability.                                                                                                                                     |

Privacy manifests are aggregated from the Expo SDK and dependencies at build time. In App Store Connect, set the privacy labels from [`STORE_READINESS.md`](STORE_READINESS.md) (coarse location is not linked to identity because it is never sent as raw coordinates).
