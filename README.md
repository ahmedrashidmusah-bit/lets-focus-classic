# Let's Focus Classic

An open-source productivity app built with **Expo** and **React Native**. It combines tasks, a Pomodoro focus timer and an optional AI Smart Planner, and runs on Android, iOS and the web.

This is an earlier edition of Let's Focus (Expo SDK 54), published so others can learn from it, fork it or use it as a starting point. The current Let's Focus app is developed separately.

## Features

- **Tasks:** create, edit and complete tasks with categories, due times, durations and recurring schedules.
- **Focus timer:** Pomodoro sessions with notifications and an optional Spotify focus-music panel.
- **Smart Planner (optional):** describe your week or attach a timetable photo. The planner suggests time slots, checks for clashes, and only creates tasks once you accept them.
- **History and analytics:** completed tasks, focus time and streaks.
- **Light and dark themes**, with everything stored locally on the device (AsyncStorage).

## Project layout

```
app/            Expo Router screens: (tabs)/home, tasks, planner, pomodoro, analytics, history, settings …
components/     Shared UI
context/        Task and theme state
services/       Notifications, Smart Planner client, Spotify auth
utils/          Recurrence rules and helpers
plugins/        Expo config plugin for the Android auth intent
server/         Optional Smart Planner backend (Node + Express + Google Gemini)
docs/           Developer notes, security and deployment, Smart Planner setup
```

## Run the app

```bash
npm ci
npx expo start
```

Then press `w` for the web, or open it in a development build or emulator. Notifications and the Spotify sign-in need a development build (`npx expo run:android`) rather than Expo Go.

Check your changes with:

```bash
npm run typecheck
npm run lint
```

## Configuration (all optional)

Copy `.env.example` to `.env`:

| Variable | Purpose |
|---|---|
| `EXPO_PUBLIC_SMART_PLANNER_URL` | URL of your Smart Planner backend's `/plan` endpoint. Without it the planner shows an "unavailable" message, and everything else keeps working. |
| `EXPO_PUBLIC_SPOTIFY_CLIENT_ID` | Client ID of your own Spotify app. Register `letsfocusclassic://callback` and `http://localhost:8081/callback` as redirect URIs. |

Never put secret keys in `EXPO_PUBLIC_*` variables: they are bundled into the app.

Before publishing your own build, change `ios.bundleIdentifier` and `android.package` in `app.json` (currently `com.example.letsfocusclassic`) and run `eas init` to link your own EAS project.

## Smart Planner backend

```bash
cd server
npm ci
cp .env.example .env   # add GEMINI_API_KEY, optionally ALLOWED_ORIGINS
npm start              # serves GET /health and POST /plan on PORT (default 5000)
```

The Gemini key stays on the server only. See [docs/SMART_PLANNER_AI_SETUP.md](docs/SMART_PLANNER_AI_SETUP.md) for low-cost hosting.

## License

[MIT](LICENSE)
