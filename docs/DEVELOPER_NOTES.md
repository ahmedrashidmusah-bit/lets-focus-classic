# Let's Focus Developer Notes

## Project Overview

Let's Focus is an Expo React Native productivity app for tasks, categories, focus timers, local reminders, Spotify playback control, analytics, and task history.

## Architecture

The app uses Expo Router for file-based navigation. Shared task and productivity data is provided by `context/TodoContext.tsx`. Screens are in `app/`, reusable UI is in `components/`, and Spotify OAuth is in `services/spotifyAuth.ts`.

## Navigation

The primary tabs are Home, Tasks, Planner, Focus, History, Analytics, and Settings. Create Task and Categories remain available as secondary routes. Home is the first screen. Dashboard statistics open record pop-ups without leaving Home. Navigation is intentionally unchanged while scheduling and production work continues.

## Task System

Tasks can be created, edited, focused, completed, and deleted. Active tasks are stored separately from completed and deleted records. Dates are stored as ISO strings for new tasks. New tasks also store `repeatType` and `repeatDays` while retaining the older `repeat` string for compatibility.

## Planner

Planner is available as a primary tab with a weekly date strip, previous/next week navigation, a Today action, selected-day task grouping, recurring occurrence calculation, date-seeded task creation, and a restricted Plan my week flow. Smart Planner can send text and an optional timetable image to a configured backend, validates the structured proposal, lets the user edit titles, checks exact-time conflicts, and creates tasks only after acceptance. The current task date supports this first date-based view, but duration-aware conflict checking and occurrence identity are still missing. Monthly recurrence and end conditions are not implemented. The recurrence helper in `utils/recurrence.ts` converts old repeat strings, creates natural-language summaries, and calculates occurrences without generating future task records.

## Categories

Categories are normalized for grouping and can be searched. The Tasks screen links to the existing Categories screen, where category-specific tasks can be edited, deleted, or focused.

## Focus/Pomodoro

The Focus screen contains work, short-break, and long-break timers. A completed work timer records a focus session. Starting Focus from Home, Tasks, or Categories can select a task and auto-start the timer. Ending a selected task marks it complete.

## Spotify

Spotify uses Authorization Code with PKCE. The client ID is public and is not a secret. No Spotify client secret is included in the app. Access tokens and the profile are stored locally in AsyncStorage. Spotify playback usually requires an eligible account and an active device.

## Notifications

Task reminders use Expo local notifications. Permission is requested when the Create screen loads, and reminders are scheduled before the task time. New reminder IDs are stored on tasks so edits and deletes can cancel them. Denied permissions or scheduling failures do not prevent task creation. One-time tasks keep four reminders. Recurring tasks schedule start and 30-minute reminders for the next 21 days, capped at 48 pending notifications. Older tasks may still have anonymous reminders from before IDs were stored.

## History

History displays deleted tasks and completed tasks separately. Deleted records can be cleared. Completed records are retained for analytics.

## Analytics

Analytics currently uses only stored data: completed task count, completion rate across active/completed/deleted records, focus-session count, focus minutes, and completed tasks by category. Trends, streaks, and most productive days are not shown because the older data model does not contain enough reliable event history.

## Storage

AsyncStorage stores `TODOS`, `DELETED_TODOS`, `COMPLETED_TODOS`, and `FOCUS_SESSIONS` on the device. There is no backend or account synchronization. Reset Data in Settings clears these local records.

## Environment Variables

No runtime environment variables are currently required for local scheduling. `.env.example` documents the optional public `EXPO_PUBLIC_SMART_PLANNER_URL` backend URL and future server-only `GEMINI_API_KEY` placeholder. The Planner image picker uses `expo-image-picker`; image data is sent only when the user chooses an image and a backend URL is configured. Spotify's client ID is public configuration for this PKCE flow. Never add a Spotify client secret, Gemini key, or private API key to Expo configuration or bundled JavaScript. `EXPO_PUBLIC_*` values are public because Expo bundles them into the client.

## APIs

The app calls Spotify's public Web API directly from the client. Smart Planner has a provider-agnostic client boundary in `services/smartPlanner.ts`, but no backend or Gemini provider is currently configured. A backend is required for any future API that needs a private secret.

## Security

OAuth uses PKCE and validates the saved OAuth state when available. Access tokens are sensitive local data even though they are not client secrets. Do not print tokens in logs or commit private credentials. Smart Planner never carries a provider API key in the client. The project is not guaranteed secure; review `PRODUCTION_SECURITY_AND_DEPLOYMENT.md` before publishing.

## Running Locally

Run `npm install`, then `npm start`. Use `npm run web` for the web target. Native builds use `npm run ios` or `npm run android` when the required platform tools are installed.

## Testing

Run `npm run lint` and `npx tsc --noEmit`. On iPhone, test creating, editing, completing, deleting, focusing, notifications, Spotify connection, navigation, and restart persistence. Android and web require separate testing.

## Known Limitations

The timer settings are currently in-memory for the current app session. Notification IDs are not associated with tasks, so old reminders can remain after an edit or delete. Recurrence is stored as a rule, but recurring notification occurrences are not generated yet. Task duration and recurrence end conditions are not stored. There is no cloud sync, account system, refresh-token flow, backend, AI integration, or remote notification service.

## Android Limitations

Android OAuth uses the `letsfocus://callback` deep link and the custom config plugin in `plugins/withAndroidAuthIntent.js`. Android has not been tested in this development environment. Native changes require rebuilding the Android app.

## Web Deployment Notes

AsyncStorage, Expo Router, and most task screens have web equivalents, but date pickers, local notifications, audio, vibration, and Spotify playback behavior need browser testing. Spotify redirect URIs must include the deployed web URL. Never expose a client secret in the web bundle.

## Future Features

Possible next improvements are task-linked notification cancellation/rescheduling, persisted timer settings, richer event history, streaks based on recorded completion dates, and a backend only if cloud sync or secret-protected APIs become necessary.
