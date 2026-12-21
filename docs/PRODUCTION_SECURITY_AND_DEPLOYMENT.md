# Let's Focus Production Security and Deployment

This document describes the current project honestly. Passing a build does not mean every platform or integration has been production-tested.

## 1. Project Overview

Let's Focus is an Expo SDK 54 React Native productivity app. It uses Expo Router, TypeScript, React Context, AsyncStorage, local notifications, Expo AuthSession, Axios, and the Spotify Web API.

The app currently supports tasks, categories, recurrence, Planner, Focus/Pomodoro, focus-session history, analytics, deleted-task history, Spotify playback controls, and settings.

## 2. Current Architecture

The frontend lives in `app/`. Shared task state lives in `context/TodoContext.tsx`. Recurrence interpretation lives in `utils/recurrence.ts`.

Navigation is file-based Expo Router navigation. The current tabs are Home, Tasks, Planner, Focus, History, Analytics, and Settings. Create and Categories are secondary routes. Do not change navigation without a product reason.

Storage is local AsyncStorage. There is no backend, user account, cloud sync, server API, or database.

Notifications are local Expo notifications. Focus uses local timer state and stores completed sessions locally. Spotify OAuth and playback calls happen directly from the client.

Smart Planner has a provider-agnostic client boundary, optional timetable image input, and review UI, but no backend or Gemini provider is configured. It remains unavailable until `EXPO_PUBLIC_SMART_PLANNER_URL` points to a secure backend.

## 3. Secrets and Credentials

| Item                   | Service                          | Where to obtain it                                        | Where it belongs                                | Public or private    | Used by                               |
| ---------------------- | -------------------------------- | --------------------------------------------------------- | ----------------------------------------------- | -------------------- | ------------------------------------- |
| Spotify client ID      | Spotify Developer Dashboard      | Spotify developer application                             | Client configuration                            | Public               | `services/spotifyAuth.ts`             |
| `letsfocus://callback` | Spotify OAuth and Expo deep link | Configure the same value in both dashboards/configuration | App configuration and Spotify redirect settings | Public configuration | `services/spotifyAuth.ts`, `app.json` |
| Spotify access token   | Spotify OAuth                    | Returned during login                                     | Device storage only                             | Sensitive            | `services/spotifyAuth.ts`, Focus      |
| Spotify client secret  | Spotify                          | Not used                                                  | Must not be added to this app                   | Private              | None                                  |
| Gemini API key         | Gemini                           | Not created or used                                       | Future backend secret only                      | Private              | None currently                        |
| EAS project ID         | Expo EAS                         | Expo project configuration                                | `app.json`                                      | Public metadata      | Expo builds                           |

Never include actual key or token values in this document.

## 4. Environment Variables

The app currently has no required runtime environment variables.

`.env.example` contains placeholders for the optional public Smart Planner backend URL and future server-side Gemini key:

```text
EXPO_PUBLIC_SMART_PLANNER_URL=https://your-planner-backend.example.com/plan
GEMINI_API_KEY=your_server_side_gemini_key_here
```

A variable beginning with `EXPO_PUBLIC_` is bundled into the mobile or web client. Treat it as public. Never put a Gemini key, database password, signing key, or private OAuth credential there.

For future AI work, use `GEMINI_API_KEY` only in a server-side deployment environment. Do not read it from React Native code.

## 5. Exact File Locations

- `app.json`: Expo name, bundle IDs, URL scheme, Android intent filter, web static output, plugins, and EAS project ID.
- `services/spotifyAuth.ts`: `CLIENT_ID`, `REDIRECT_URI`, Spotify endpoints, PKCE request, token exchange, and AsyncStorage session keys.
- `app/callback.tsx`: calls `WebBrowser.maybeCompleteAuthSession()` for the OAuth callback.
- `plugins/withAndroidAuthIntent.js`: configures Android `singleTask` and `onNewIntent` behavior.
- `app/(tabs)/create.tsx`: date/time selection, recurrence selection, local reminder scheduling, and task creation.
- `context/TodoContext.tsx`: task state, completion/deletion, focus-session state, and AsyncStorage persistence.
- `utils/recurrence.ts`: recurrence compatibility, summaries, and occurrence calculation.
- `app/(tabs)/planner.tsx`: weekly Planner UI and task filtering through the shared recurrence helper.
- `app/(tabs)/pomodoro.tsx`: timer, task-linked focus sessions, Spotify playback, and Spotify queue.
- `app/(tabs)/analytics.tsx`: calculations from locally stored completed tasks and focus sessions.
- `app/(tabs)/settings.tsx`: local reset action and basic settings/about information.

These files are safe to inspect. Do not manually insert private credentials into them.

## 6. Where to Get Each API Credential

### Spotify

Use the Spotify Developer Dashboard and create or select the Let's Focus developer application. Register `letsfocus://callback` as a redirect URI for the native app. For a deployed web version, register the exact HTTPS web callback separately and implement platform-specific redirect handling.

The application uses Authorization Code with PKCE. The client ID is public. A client secret must not be shipped in the mobile or web bundle.

The requested scopes are playback state, playback modification, currently playing, streaming, email, and private profile access. Review and reduce these scopes before release if any are unnecessary.

### Gemini

No Gemini credential is currently required. If Smart Planner is added later, create a restricted Gemini API key through Google AI Studio or Google Cloud. Store it in the backend deployment secret store as `GEMINI_API_KEY`.

Do not put it in `app.json`, React Native source, `EXPO_PUBLIC_GEMINI_API_KEY`, or GitHub.

## 7. What Must Never Be Public

Never publish:

- Gemini API keys
- Spotify client secrets
- Access tokens
- Refresh tokens
- Database credentials
- Service-account JSON files
- Private certificates
- Signing keys
- Passwords
- `.env` or `.env.local` files containing real values
- Internal backend URLs that reveal private infrastructure

## 8. What Can Be Public

These can normally be public:

- Spotify client IDs for PKCE applications
- OAuth redirect URI values
- Expo bundle identifiers
- EAS project ID
- Public API base URLs
- App version and public product metadata

Public does not mean harmless. Public configuration should still be restricted to the minimum permissions needed.

## 9. GitHub Safety

Before staging:

```powershell
git status --short
git diff --check
git diff
```

Review files before committing:

```powershell
git ls-files
git diff --cached
```

The repository now ignores `.env`, `.env.*`, IDE metadata, compiled class files, and diagnostic text files. `.env.example` is explicitly allowed.

If a real secret was ever committed, deleting it from the latest version is not enough. Revoke it at the provider, create a replacement, inspect Git history, and remove the old secret from history only after planning and approval.

## 10. Secret Leak Response

1. Revoke the leaked key or token at the provider immediately.
2. Check provider usage and billing for unexpected activity.
3. Generate a replacement credential.
4. Store the replacement in the correct secret store.
5. Remove the value from source and local files.
6. Inspect Git history with `git log -S"part-of-value" --all` if safe to do so locally.
7. Remove sensitive history only with an approved history-rewrite plan.
8. Confirm the old value no longer works.
9. Update deployment secrets.
10. Run the application and verify the replacement.

## 11. Free API Usage

The current core application has no paid API dependency. Tasks, Planner, Focus, Analytics, History, and local notifications run on the device.

Spotify API access is optional. Account eligibility and Spotify platform policies can affect playback. Spotify usage should be monitored according to Spotify's current developer terms.

Gemini is not currently used. Google provides free access to selected Gemini models with quotas and rate limits, but free access is not unlimited. Model availability, limits, and pricing can change. Do not enable billing automatically.

If Gemini is added later, use a small Flash-Lite model, cap input/output length, add a cooldown and server-side rate limit, and return a friendly quota error. Configure billing alerts before enabling paid usage.

## 12. AI Integration

No Gemini service, SDK, key, or billing configuration has been added. The Planner contains a restricted request/review UI, optional timetable image input using `expo-image-picker`, and provider-agnostic client in `services/smartPlanner.ts`; it is disabled unless a backend URL is configured.

The backend request body is:

```json
{
  "request": "user scheduling request",
  "context": { "timeZone": "Africa/Accra", "busyDates": [] },
  "image": { "base64": "...", "mimeType": "image/jpeg" }
}
```

The backend must return `suggestions`, `assumptions`, and `questions`. Each suggestion requires a valid `title` and ISO `startDate`; optional duration and recurrence fields are validated by the app. The backend must use Gemini server-side and return schedule data only.

The safe future design is:

```text
User request
-> configured backend endpoint
-> Gemini structured schedule proposal
-> local validation
-> conflict check
-> user review/edit
-> explicit confirmation
-> existing task creation
```

AI must not create, delete, move, or overwrite tasks directly. The app must remain responsible for validating dates, recurrence, conflicts, reminders, and task creation.

To disable Smart Planner, leave `EXPO_PUBLIC_SMART_PLANNER_URL` unset or disable the backend endpoint. The local Planner continues working without it.

## 13. Production Environment

Current production environment variables: none required. Smart Planner is optional.

Future server-side AI environment:

```text
EXPO_PUBLIC_SMART_PLANNER_URL=<public HTTPS URL of the backend endpoint>
GEMINI_API_KEY=<stored only in the backend deployment secret manager>
```

Do not add this variable to Expo public configuration.

## 14. Local Development Setup

```powershell
npm install
npm start
```

Useful commands:

```powershell
npm run lint
npx tsc --noEmit
npx expo export --platform web
npm run ios
npm run android
```

The iOS and Android commands require the relevant native tooling. Android has not been verified in this environment.

## 15. Production Build

A passing source check is necessary but not sufficient. Before production, verify:

```powershell
npm run lint
npx tsc --noEmit
npx expo export --platform web
```

Then test the production build on a physical iPhone and Android device. Test the deployed web site separately.

## 16. Deployment Procedure

1. Review `git status` and the staged diff.
2. Confirm no `.env`, tokens, keys, or certificates are staged.
3. Run lint and TypeScript checks.
4. Run the web export.
5. Configure production Spotify redirect URLs.
6. Build a production native app with EAS.
7. Test notifications and OAuth on a physical device.
8. Deploy the web static output to a hosting provider.
9. Test web storage and Spotify callback behavior.
10. Monitor errors and provider usage after release.

## 17. Platform Differences

### iOS

Expo Go currently works according to the developer. Native notifications, date pickers, audio, vibration, and custom URI callbacks require device testing.

### Android

Android uses the custom OAuth callback plugin and `letsfocus://callback`. Android has not been verified here. Native changes require a rebuild.

### Web

Static export succeeds. Notifications, audio, vibration, Spotify playback, OAuth redirects, and date/time controls can behave differently in browsers. `expo-av` is deprecated in SDK 54 and should eventually be replaced with the current Expo audio/video packages.

## 18. Known Limitations

- No backend or cloud synchronization.
- Spotify access tokens are stored in AsyncStorage.
- No Spotify refresh-token flow.
- New reminder IDs are linked to tasks and cancelled on edit, individual delete, or category delete. Older tasks may still have anonymous reminders.
- Recurring reminders use a bounded 21-day window and 48-notification cap rather than being scheduled indefinitely.
- Task duration is stored but not yet used for full overlap conflict checking.
- Monthly recurrence is not implemented.
- Recurring occurrence completion is not tracked separately.
- Focus settings are not persisted.
- Android behavior is not verified.
- Web behavior is only build-verified, not fully user-flow verified.
- Smart Planner has a client request/review boundary and optional image input, but no provider is configured until a secure backend URL is supplied.

## 19. Final Pre-Launch Checklist

- [ ] Application runs locally
- [x] Source TypeScript check passes
- [x] Lint passes
- [x] Web static export succeeds
- [ ] No real API keys are committed
- [x] `.gitignore` protects `.env` files
- [x] `.env.example` contains placeholders only
- [ ] Production environment variables are configured
- [ ] Development URLs are removed or replaced
- [ ] API permissions are minimized
- [ ] OAuth redirect URLs are correct
- [ ] Spotify configuration is tested
- [ ] AI configuration is not accidentally enabled
- [ ] No paid API billing is enabled accidentally
- [ ] API rate limits are understood
- [ ] Notifications behave correctly
- [ ] Recurring tasks do not create duplicate notifications
- [ ] Planner displays correct tasks
- [ ] Focus sessions update correctly
- [ ] Analytics use real data
- [ ] History works
- [ ] Settings work
- [ ] Empty states work
- [ ] Error states work
- [ ] App works without Spotify
- [ ] App does not crash while offline
- [ ] Production iOS build is tested
- [ ] Production Android build is tested
- [ ] Deployed web flows are tested

## 20. Emergency Recovery

### API key leaks

Revoke it, inspect usage, create a replacement, update secret storage, and review Git history.

### OAuth stops working

Check the exact redirect URI, scheme, package/bundle configuration, provider dashboard settings, and native rebuild status.

### AI quota is exhausted

Disable the AI action gracefully, preserve local Planner functionality, and wait for or review the provider quota. Do not silently switch to paid billing.

### Spotify authentication breaks

Disconnect the local session, reconnect through PKCE, verify the redirect URI, and check provider scopes and account/device eligibility.

### Production deployment fails

Keep the last working deployment available, inspect build logs, verify environment configuration, and roll back only through the hosting provider's normal release controls.

### A user reports a crash

Collect platform, app version, route, steps, and whether Spotify or notifications were enabled. Do not request access tokens or private credentials.

### Data appears to disappear

Do not reset the app. Check whether the user changed device/browser, whether AsyncStorage was cleared, and whether the data was moved to completed or deleted history. There is no cloud backup currently.
