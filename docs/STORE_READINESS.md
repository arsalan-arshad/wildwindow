# Store and legal readiness (T9.9)

Draft answers for App Store Connect privacy labels, Google Play Data safety, age rating, support URL, and third-party licence confirmations. Every claim below cites a code path. **EAS / store submit stays human** (`docs/EAS.md`); this file is the questionnaire draft only.

| Field                      | Value                                                               | Status                                                                  |
| -------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Public / support site URL  | `https://wildwindow.arsalandev.studio`                              | Confirmed (Arsalan, T9.9)                                               |
| Privacy policy URL         | `https://wildwindow.arsalandev.studio/privacy`                      | Draft copy live (`apps/web/src/app/privacy/page.tsx`) — 🧑 legal review |
| Terms of use URL           | `https://wildwindow.arsalandev.studio/terms`                        | Draft copy live (`apps/web/src/app/terms/page.tsx`) — 🧑 legal review   |
| Age rating                 | **13+**                                                             | Matches product copy                                                    |
| Bundle / package           | `studio.arsalandev.wildwindow`                                      | `apps/mobile/app.config.ts`                                             |
| Support email (mailto)     | `contact@arsalandev.studio` (used on draft legal pages)             | 🧑 confirm as store support contact                                     |
| Legal entity / seller name | Working product name “WildWindow”; draft pages say “Arsalan Arshad” | 🧑 confirm App Store / Play seller listing                              |

> **Not done in this task:** `eas submit`, TestFlight / Play Console uploads, paid Apple / Google developer agreement acceptance, or replacing DRAFT privacy/terms with counsel-reviewed text.

---

## 1. Age rating (13+)

**Answer: 13+** (not directed at children; no under-13 accounts).

| Evidence                                                        | Path                                               |
| --------------------------------------------------------------- | -------------------------------------------------- |
| Privacy draft: waitlist and product for people aged 13 and over | `apps/web/src/app/privacy/page.tsx` (Age section)  |
| Terms draft: must be 13 or older                                | `apps/web/src/app/terms/page.tsx` (Age section)    |
| No child-directed features / COPPA path in MVP scope            | `docs/PRD.md`, `docs/TASKS.md` (no under-13 tasks) |

App Store questionnaire: select the age rating that maps to **13+** / Teen equivalent for the jurisdictions you ship. Google Play: declare **Not designed for children** / target age **13+** as appropriate for the form version.

---

## 2. Support and legal URLs

Use these in App Store Connect and Google Play Console:

| Console field           | URL                                            |
| ----------------------- | ---------------------------------------------- |
| Support URL             | `https://wildwindow.arsalandev.studio`         |
| Privacy policy URL      | `https://wildwindow.arsalandev.studio/privacy` |
| Terms of use (if asked) | `https://wildwindow.arsalandev.studio/terms`   |
| Marketing / site        | `https://wildwindow.arsalandev.studio`         |

Code defaults that match this origin:

- Mobile: `DEFAULT_SITE_URL` / `getSiteUrl()` — `apps/mobile/lib/site-url.ts`
- Expo extra: `apps/mobile/app.config.ts` (`extra.siteUrl`)
- Web layout fallback: `apps/web/src/app/layout.tsx` (`NEXT_PUBLIC_SITE_URL` fallback)
- Web API helper: `apps/web/src/lib/api.ts`

🧑 **Still confirm before store submit:** whether support should stay the site root vs a dedicated `/support` page, and whether the Play / Apple “support email” field should be `contact@arsalandev.studio` (currently on draft legal pages only).

---

## 3. What the product actually collects (inventory)

### 3.1 Account / identity (Firebase Auth)

| Data                                | Collected?                              | Purpose                                                                                                                 | Code paths                                                                                                      |
| ----------------------------------- | --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Email + password                    | Yes (MVP sign-in)                       | Account creation / sign-in                                                                                              | `apps/mobile/lib/auth/firebase-auth-client.ts` (`signInWithEmailAndPassword`, `createUserWithEmailAndPassword`) |
| Firebase UID                        | Yes                                     | API identity                                                                                                            | Token → `apps/api/src/auth/firebase-auth.guard.ts` → `apps/api/src/auth/users.service.ts` `upsertFromToken`     |
| Email + display name on `app.users` | Yes (from verified token)               | Ops, profile, admin                                                                                                     | `packages/db/src/schema/app.ts` (`users.email`, `users.displayName`, `users.firebaseUid`); `users.service.ts`   |
| Apple / Google sign-in              | Wired (Firebase `signInWithCredential`) | Native modules in store builds; needs Firebase providers + client IDs ([EAS.md](./EAS.md#apple-and-google-sign-in-t67)) | `apps/mobile/lib/auth/social-credentials.ts`, `components/auth/SignInForm.tsx`                                  |
| Phone / SMS auth                    | No                                      | —                                                                                                                       | Not used (ARCHITECTURE §11 cost table)                                                                          |

Firebase is **identity only**; product data lives in Postgres (`docs/ARCHITECTURE.md` §2.2).

### 3.2 Location (coarse cell only on the wire for forecasts / weather)

| Data                                      | Collected?                                                               | Leaves device as lat/lng?                                                          | Code paths                                                                                                                                                                                             |
| ----------------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Foreground GPS for “my location”          | Optional, when user grants permission                                    | **No** — snapped to H3 res-7 on device; only `cellR7` continues                    | `apps/mobile/lib/my-location.ts` (`resolveMyLocationCell` + `snapToCell`)                                                                                                                              |
| Location permission copy                  | Declares coarse snap / never store or send exact coords                  | —                                                                                  | `apps/mobile/app.config.ts` (`NSLocationWhenInUseUsageDescription`, `expo-location` plugin, Android `ACCESS_*_LOCATION`)                                                                               |
| Watchlist / forecast area                 | Stores / sends **H3 cell id** (`cellR7`), not lat/lng                    | Cell id only                                                                       | `packages/db/src/schema/app.ts` (`watchlist.cellR7`); forecast API uses display cells                                                                                                                  |
| Weather / tide provider calls             | Server uses **res-5 cell centre** of the forecast cell, never a user pin | Cell centre lat/lng to weather API only                                            | `apps/api/src/providers/weather/cell-centre.ts` (`weatherCellCentre`); `apps/api/src/forecast/forecast.service.ts`                                                                                     |
| Owner-only exact point on a logbook entry | Optional opt-in; AES-256-GCM at rest; returned only on owner routes      | Yes, **only** authenticated owner logbook create/get/export — never public outputs | `apps/mobile/lib/logbook/exif.ts` (`extractGpsFromExif`); `apps/api/src/me/logbook-crypto.ts`; `apps/api/src/me/logbook.service.ts`; `@OwnerLocation()` in `apps/api/src/geoprivacy/owner-location.ts` |
| Analytics / Sentry location               | Forbidden keys scrubbed                                                  | Must not send coords / cells                                                       | `packages/shared/src/analytics.ts`; `packages/shared/src/sentry-scrub.ts`                                                                                                                              |

**Store wording:** Precise location is **not** used for analytics or advertising. Approximate area is used as an H3 cell for forecasts and watchlists. Optional owner-only exact coordinates on private logbook entries are encrypted and never shown publicly (No-Pin Promise).

### 3.3 Photos and camera settings

| Data                                    | Collected?                       | Notes                                                                | Code paths                                                                                                                   |
| --------------------------------------- | -------------------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| User wildlife photos                    | Yes (logbook / challenge)        | Re-encoded JPEG on device (strips EXIF); server rejects GPS EXIF     | Mobile: `apps/mobile/lib/logbook/prepare-photo.ts`, `exif.ts`; API: `apps/api/src/uploads/gps-exif.ts`, `uploads.service.ts` |
| Camera settings EXIF (aperture, ISO, …) | Yes, GPS keys stripped           | Stored on logbook row `exif` jsonb                                   | `extractCameraExif` in `apps/mobile/lib/logbook/exif.ts`; schema `logbook_entries.exif`                                      |
| Photo library permission string         | Declares GPS strip before upload | `apps/mobile/app.config.ts` (`expo-image-picker` `photosPermission`) |
| Challenge public photo                  | Yes, after moderation delay      | Public views: country + region label only (no cell / coords)         | `challenge_entries` in `packages/db/src/schema/app.ts`; web challenge gallery / OG routes                                    |

### 3.4 Waitlist (web / marketing)

| Data                                                                               | Collected?                             | Code paths                                                                                                                                  |
| ---------------------------------------------------------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Email (required), name, region, role, platform, favourite species, consent, source | Yes                                    | `packages/db/src/schema/app.ts` (`waitlist`); `apps/api/src/waitlist/waitlist.service.ts`; form `apps/web/src/components/waitlist-form.tsx` |
| Optional confirmation email                                                        | Controlled by `WAITLIST_EMAIL_ENABLED` | `waitlist-email.ts`                                                                                                                         |

### 3.5 Product analytics (PostHog EU)

| Item                          | Answer                                                                                                                                                                                                                                                                        | Code paths                                                                                |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Provider                      | PostHog EU (`https://eu.i.posthog.com` default)                                                                                                                                                                                                                               | `packages/shared/src/analytics.ts` (`POSTHOG_EU_HOST`)                                    |
| Mobile init                   | When `EXPO_PUBLIC_POSTHOG_KEY` set                                                                                                                                                                                                                                            | `apps/mobile/lib/analytics.ts`                                                            |
| Web init                      | When `NEXT_PUBLIC_POSTHOG_KEY` set; `person_profiles: 'identified_only'`; no autocapture pageview/leave; `persistence: 'memory'`                                                                                                                                              | `apps/web/src/lib/analytics.ts`                                                           |
| API init                      | When `POSTHOG_KEY` set; `distinctId: 'api-server'` only                                                                                                                                                                                                                       | `apps/api/src/observability/analytics.ts`                                                 |
| `identify` / email to PostHog | **Not called** in app code (no `posthog.identify`)                                                                                                                                                                                                                            | Repo search: only API `distinctId: 'api-server'`                                          |
| Allowlisted events            | `forecast_viewed`, `species_viewed`, `waitlist_submitted`, `onboarding_completed`, `challenge_viewed`, `share_card_created`, `auth_sign_in_failed` — properties limited (e.g. `taxonId`, `tier`, `region`; auth failures: `code`, `detailCode` only); cells / lat/lng dropped | `ANALYTICS_EVENT_ALLOWLIST` in `packages/shared/src/analytics.ts`                         |
| Events fired today            | Mobile: `forecast_viewed`, `auth_sign_in_failed` (sign-in errors). Web: `waitlist_submitted`. API `trackApiEvent` has **no live call sites** yet                                                                                                                              | Capture sites under `apps/mobile` / `apps/web`; `apps/api/src/observability/analytics.ts` |
| Opt-out UI                    | Not a separate settings toggle in MVP; disabled when keys unset                                                                                                                                                                                                               | Env-gated init                                                                            |

### 3.6 Crash / diagnostics (Sentry)

| Item               | Answer                                                   | Code paths                                                                              |
| ------------------ | -------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Mobile / web / API | Optional DSN env; `beforeSend` → `scrubSentryEvent`      | `apps/mobile/lib/sentry.ts`; `apps/web/src/lib/sentry.ts`; `apps/api/src/instrument.ts` |
| Scrubbed           | Location keys dropped; email / IP / auth tokens censored | `packages/shared/src/sentry-scrub.ts` (`SENTRY_LOCATION_KEYS`, `SENTRY_PII_KEYS`)       |
| Session replay     | Off (MVP)                                                | ARCHITECTURE §2.3; web `replaysSessionSampleRate: 0`                                    |

### 3.7 Bug reports

| Data                                                                | Collected?                                                      | Code paths                                                                                  |
| ------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Steps, expected, actual, platform, app version, device/OS, severity | Yes                                                             | `packages/shared/src/api/bug-reports.ts`; `apps/api/src/bug-reports/bug-reports.service.ts` |
| Coordinate / forbidden-key scrub                                    | Yes before GitHub or fallback URL                               | `packages/shared/src/bug-report-scrub.ts`                                                   |
| GitHub token                                                        | Server-only `GITHUB_BUG_REPORT_TOKEN`; never returned to client | `bug-reports.service.ts`                                                                    |

### 3.8 Account export and deletion

| Action                   | Behaviour                                                                                                                                                                         | Code paths                                                                              |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Export                   | JSON of user, watchlist, logbook (incl. decrypted owner exact points), challenge entries + signed photo URLs                                                                      | `apps/api/src/me/account.service.ts` `exportData`; mobile Profile (T6.12)               |
| Soft-delete              | `DELETE /v1/me` sets `deletedAt`; soft-deleted UIDs rejected at token upsert                                                                                                      | `account.service.ts` `softDelete` (`ACCOUNT_PURGE_AFTER_DAYS = 30`); `users.service.ts` |
| Hard purge (30 days)     | Worker deletes challenge/logbook/watchlist/entitlements rows, nulls audit actor, deletes `app.users`, deletes photo objects + `exports/{userId}/`                                 | `apps/worker/src/purge-deleted.ts`                                                      |
| Sign in with Apple token | Revoked on delete when the app sends `appleAuthorizationCode` (fresh Apple prompt for Apple-linked accounts); needs `APPLE_*` env on the API; failure keeps the account for retry | `apple-revoke.ts`, `account.service.ts`, `ProfileSettings.tsx`                          |
| Firebase Auth identity   | **Not** deleted by purge — no `admin.auth().deleteUser` call                                                                                                                      | Gap for 🧑 ops / future cleanup                                                         |
| Waitlist rows            | **Not** tied to `app.users`; account purge does **not** remove waitlist email                                                                                                     | Waitlist delete remains email-to-support (or admin CSV ops)                             |

### 3.9 Data we do **not** collect (MVP)

- Advertising ID / tracking for ads (no ad SDKs on marketing or product paths described here)
- Background location (`isIosBackgroundLocationEnabled: false` / Android background location off in `app.config.ts`)
- eBird API usage (`EBIRD_ENABLED` off; ARCHITECTURE §3.1)
- Direct iNaturalist API (`INAT_DIRECT_ENABLED=false`)
- Tide provider data in production (`TIDE_PROVIDER` env allows only `none` today — `apps/api/src/config/api-env.ts`)

---

## 4. App Store privacy labels (draft)

Map console “data types” to the inventory above. Purposes are **App Functionality** and **Analytics** / **Diagnostics** only — not Third-Party Advertising or Tracking (no ATT tracking use in MVP).

| Data type (Apple wording)        | Collect?                                                                                      | Linked to identity?                         | Tracking? | Used for                        | Linked code                                   |
| -------------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------- | --------- | ------------------------------- | --------------------------------------------- |
| Email address                    | Yes                                                                                           | Yes (account / waitlist)                    | No        | App Functionality               | Firebase auth client; `users.email`; waitlist |
| Name                             | Yes (optional display / waitlist)                                                             | Yes                                         | No        | App Functionality               | `users.displayName`; waitlist `name`          |
| Coarse location                  | Yes (H3 cell / area)                                                                          | Yes when signed in (watchlist)              | No        | App Functionality               | `my-location.ts`; `watchlist.cellR7`          |
| Precise location                 | **Owner-only optional** on private logbook; **not** used for weather, analytics, or public UI | Yes (owner only)                            | No        | App Functionality (private log) | `exact_point_enc` + `logbook-crypto.ts`       |
| Photos or Videos                 | Yes (user-provided)                                                                           | Yes                                         | No        | App Functionality               | logbook upload + challenge                    |
| Product interaction / Usage Data | Yes (allowlisted PostHog events)                                                              | Not identified by email in our capture path | No        | Analytics                       | `packages/shared/src/analytics.ts`            |
| Crash data / Performance         | Yes when Sentry DSN set                                                                       | Scrubbed; no email/IP intentionally         | No        | App Functionality / Diagnostics | `sentry-scrub.ts`                             |
| Customer support                 | Yes (bug reports)                                                                             | May include free text; scrubbed for coords  | No        | App Functionality               | bug-reports                                   |
| Payment info / Purchase history  | No (MVP — Pro billing is out of scope / Won’t have until later)                               | —                                           | —         | —                               | AGENTS.md §5.5                                |
| Advertising data                 | No                                                                                            | —                                           | —         | —                               | —                                             |

**Privacy nutrition “tracking”:** answer **No** for tracking across apps/sites owned by other companies for advertising, as long as PostHog/Sentry configs stay as above (no cross-app ad tracking, no ATT advertising use).

🧑 Confirm with counsel before submit: whether optional owner exact points must be declared as “Precise Location” on the nutrition label (honest draft above says yes if that feature ships to beta testers).

---

## 5. Google Play Data safety (draft)

| Form question                                       | Draft answer                                                                                                                                                         | Code / note                                          |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Does the app collect or share user data?            | **Yes** — collect                                                                                                                                                    | Inventory §3                                         |
| Is all data encrypted in transit?                   | **Yes** (HTTPS to API / Firebase / PostHog EU / Sentry)                                                                                                              | Clients talk to Nest `/v1` over TLS in deployed envs |
| Can users request deletion?                         | **Yes** — in-app soft-delete + 30-day hard purge of app DB/objects + export. **Caveat:** Firebase Auth account and waitlist rows are not removed by that purge today | `DELETE /v1/me`; `purge-deleted.ts`; §3.8            |
| Location — approximate                              | Collected, **not shared** with other companies for advertising; used for app functionality                                                                           | Cell-based areas                                     |
| Location — precise                                  | Collected **only** as optional owner private logbook field; encrypted at rest; **not shared** publicly                                                               | `LOGBOOK_ENC_KEY` / `exact_point_enc`                |
| Personal info — email, name                         | Collected; account / waitlist                                                                                                                                        | Firebase + Postgres                                  |
| Photos                                              | Collected; user content                                                                                                                                              | Uploads + GPS EXIF rejection                         |
| App activity / analytics                            | Collected via PostHog EU allowlist                                                                                                                                   | No cells/coords                                      |
| Crash logs                                          | Collected via Sentry when enabled                                                                                                                                    | Scrubbed                                             |
| Data shared with third parties?                     | **Service providers** process data on our behalf: Firebase Auth (Google), PostHog (EU), Sentry, object storage (R2/S3), hosting (Railway / Vercel). Not sold.        | ARCHITECTURE §2                                      |
| Committed to Play Families / designed for children? | **No** — 13+                                                                                                                                                         | §1                                                   |

---

## 6. Permissions (native)

| Platform      | Permission                                       | Why                                       | Path                                      |
| ------------- | ------------------------------------------------ | ----------------------------------------- | ----------------------------------------- |
| iOS           | When-In-Use Location                             | Snap to coarse cell on device             | `app.config.ts` infoPlist + expo-location |
| Android       | `ACCESS_COARSE_LOCATION`, `ACCESS_FINE_LOCATION` | Same; no background                       | `app.config.ts` android.permissions       |
| iOS / Android | Photo library (image picker)                     | Logbook photo; GPS stripped before upload | expo-image-picker plugin copy             |

---

## 7. Licence / commercial-terms checklist (still need confirming)

Items called out by T9.9 and ARCHITECTURE §3.1. Agents must not enable a source until Arsalan confirms.

| Item                             | Current code state                                                        | What Arsalan must confirm                                                                   | Refs                                                                                  |
| -------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| **Weather — MET Norway**         | Production default `metno`; requires identifying `WEATHER_USER_AGENT`     | Confirm terms of use / attribution for production traffic volume; keep User-Agent accurate  | `apps/api/src/providers/weather/met-no.ts`, `factory.ts`; attributions `providers.ts` |
| **Weather — Open-Meteo**         | Non-production default; credit says non-commercial unless commercial plan | Do **not** use as production default without a commercial plan                              | `open-meteo.ts`; ARCHITECTURE §3.4; AGENTS.md §5.2                                    |
| **Tide provider**                | `TIDE_PROVIDER` locked to `none` (Zod literal); factor D unused           | Before enabling UKHO / WorldTides / Stormglass: licence, Karachi+Scotland coverage, pricing | `api-env.ts`; ARCHITECTURE §3.5                                                       |
| **eBird**                        | Off; no worker ingest path calling eBird; flag documented                 | Written permission from Cornell before any enable; store ref in `EBIRD_PERMISSION_REF`      | ARCHITECTURE §3.1; AGENTS.md; `docs/PRD.md`; future P3.2                              |
| **GBIF**                         | Allowlist `CC0_1_0` / `CC_BY_4_0` only                                    | Keep filter + DOI citation; no change needed for store form                                 | ARCHITECTURE §3.1                                                                     |
| **iNaturalist direct API**       | Off                                                                       | Keep off for MVP                                                                            | `INAT_DIRECT_ENABLED`                                                                 |
| **Privacy / terms legal review** | Pages marked DRAFT                                                        | Counsel review before public store listing                                                  | T7.2 notes; `/privacy`, `/terms`                                                      |
| **Legal entity / seller name**   | Draft “Arsalan Arshad” / studio email                                     | Confirm App Store / Play seller and DPA parties                                             | privacy page “Who we are”                                                             |

---

## 8. Human follow-ups (🧑) — not agent work

1. Confirm support **email** for store consoles (draft uses `contact@arsalandev.studio`).
2. Confirm **legal entity / seller** display name.
3. Legal review of `/privacy` and `/terms` (remove DRAFT banners).
4. Confirm weather commercial posture (MET Norway production OK; Open-Meteo not for prod without plan).
5. Confirm tide remains off for beta, or pick a licensed provider later.
6. Keep eBird off until Cornell written permission + `EBIRD_PERMISSION_REF`.
7. EAS production build + App Store / Play **submit** (`docs/EAS.md`) — out of scope for agents.
8. Optional: declare Precise Location on Apple nutrition labels if owner exact-point ships to external testers.
9. Ops gap: wire Firebase Auth `deleteUser` (and decide waitlist handling) into account purge, or document a manual Console cleanup step for beta.
10. Keep `/privacy` deletion/export copy aligned with shipped T5.14 / T6.12 (see legal review).

---

## 9. Acceptance (T9.9)

- [x] `docs/STORE_READINESS.md` exists
- [x] App Store privacy label draft linked to code paths (§4)
- [x] Google Play Data safety draft linked to code paths (§5)
- [x] Age rating 13+ with citations (§1)
- [x] Support URL set to `https://wildwindow.arsalandev.studio` (§2)
- [x] Licence checklist for weather / tide / eBird (§7)
- [ ] Store uploads / EAS submit — **human later**
