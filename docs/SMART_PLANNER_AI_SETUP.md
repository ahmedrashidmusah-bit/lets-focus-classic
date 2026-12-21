# Smart Planner AI Setup Guide

This guide explains how to connect the existing Let's Focus Planner to a scheduling-only AI backend at close to zero cost.

## Important Safety Rule

The React Native app must never contain the Gemini API key. Do not put it in `EXPO_PUBLIC_GEMINI_API_KEY`, `app.json`, `services/smartPlanner.ts`, or any file committed to GitHub.

The app already has a safe client boundary. Until `EXPO_PUBLIC_SMART_PLANNER_URL` is configured, Smart Planner shows a clear unavailable message and local Planner features continue to work.

## What Is Already Implemented

The existing Planner provides:

- A scheduling request text box
- Optional timetable image selection
- A request to a configured backend
- Structured response validation
- Editable suggestion titles
- Exact-time conflict checking
- Explicit acceptance before tasks are created

Relevant files:

- `app/(tabs)/planner.tsx`: Planner UI, image selection, review, conflict check, and task acceptance.
- `services/smartPlanner.ts`: backend request, timeout, size limits, and response validation.
- `context/TodoContext.tsx`: creates accepted tasks and stores duration/recurrence.
- `utils/recurrence.ts`: shared recurrence interpretation.

## Recommended Low-Cost Architecture

```text
Let's Focus mobile/web client
        |
        | HTTPS POST
        v
Small serverless backend function
        |
        | private GEMINI_API_KEY
        v
Gemini API
```

A serverless function is recommended because it can scale to zero or near-zero cost for a small personal project. The exact free allowance depends on the hosting provider and can change. Do not assume unlimited free usage.

## Step 1: Create a Gemini Key

1. Open Google AI Studio: https://aistudio.google.com/apikey
2. Sign in with the Google account that should own the project.
3. Create or select a Google Cloud project.
4. Create a Gemini API key.
5. Restrict the key to the Gemini API where the provider allows it.
6. Do not paste the key into this chat.
7. Do not commit the key to Git.
8. Set billing alerts if the selected Google Cloud project permits billing.
9. Do not enable paid billing just to test the first version.

Gemini free access has quotas and rate limits. Free access is not unlimited and availability can change. If the quota is exhausted, the backend should return a friendly error and the local Planner must continue working.

## Step 2: Create the Backend

The current repository does not contain a server framework or server route. Create a separate small backend project for the endpoint rather than placing a Gemini key in this Expo repository.

The backend needs one HTTPS endpoint:

```text
POST /plan
```

It should:

1. Accept the user's scheduling request.
2. Accept the user's time zone and busy task start dates.
3. Optionally accept one timetable image.
4. Ask Gemini for scheduling suggestions only.
5. Request JSON output matching the response shape below.
6. Validate the Gemini response on the server.
7. Return the structured proposal.
8. Never create or modify Let's Focus tasks directly.

## Step 3: Backend Request Shape

The mobile app sends:

```json
{
  "request": "I need to study Digital Logic for six hours this week and exercise three times.",
  "context": {
    "timeZone": "Africa/Accra",
    "busyDates": ["2026-09-15T19:00:00.000Z"]
  },
  "image": {
    "base64": "...",
    "mimeType": "image/jpeg"
  }
}
```

The `image` property is optional. It is present only when the user selects an image.

The backend should limit:

- Request text to 4,000 characters or fewer.
- Image size to a reasonable server limit such as 5 MB.
- Suggestions to 20 or fewer.
- Duration to a sensible positive range.
- Dates to valid ISO timestamps.

## Step 4: Gemini Instruction

Use a server-side instruction similar to this:

```text
You are Let's Focus Planner. You only help schedule tasks and commitments.
Do not tutor, explain subjects, chat generally, give life advice, or answer
unrelated questions. Return scheduling suggestions only as JSON.

Use the user's time zone, stated availability, existing busy times, deadlines,
and timetable image if provided. Treat timetable entries as fixed commitments.
Do not change existing tasks. If information is missing, put the assumption in
assumptions or the missing detail in questions.

Return exactly:
{
  "suggestions": [
    {
      "title": "string",
      "startDate": "ISO-8601 string",
      "durationMinutes": 60,
      "category": "string",
      "repeatType": "none | daily | weekly | weekdays | weekends | custom",
      "repeatDays": [1, 3],
      "repeatIntervalWeeks": 1,
      "reason": "short scheduling reason"
    }
  ],
  "assumptions": ["string"],
  "questions": ["string"]
}
```

The backend must use structured output or an equivalent JSON schema feature supported by the selected Gemini model. Never parse arbitrary prose into tasks.

## Step 5: Configure the Let's Focus Client

Create a local file named `.env.local` in the Let's Focus project root:

```text
EXPO_PUBLIC_SMART_PLANNER_URL=https://YOUR-BACKEND-DOMAIN/plan
```

Replace only the URL. Do not add `GEMINI_API_KEY` to this file.

`.env.local` is ignored by Git. The public URL is safe to bundle because it is not a secret. The backend must still enforce its own rate limiting and authentication strategy.

Restart Expo after changing the variable:

```powershell
npx expo start -c
```

The client reads the value in `services/smartPlanner.ts` from:

```ts
process.env.EXPO_PUBLIC_SMART_PLANNER_URL;
```

## Step 6: Test the Backend Without the App

Use a request tool such as PowerShell:

```powershell
$body = @{
  request = "Study Digital Logic for three hours this week and exercise twice"
  context = @{
    timeZone = "Africa/Accra"
    busyDates = @()
  }
} | ConvertTo-Json -Depth 5

Invoke-RestMethod -Method Post -Uri "https://YOUR-BACKEND-DOMAIN/plan" -ContentType "application/json" -Body $body
```

Confirm that the response contains:

- `suggestions`
- `assumptions`
- `questions`
- Valid ISO `startDate` values
- Positive durations when present
- No commands that create or delete tasks

## Step 7: Test in Let's Focus

1. Start the app with `npx expo start -c`.
2. Open Planner.
3. Select `Plan my week`.
4. Enter a scheduling request.
5. Optionally select a timetable image.
6. Press `Suggest a schedule`.
7. Confirm that suggestions appear.
8. Edit a suggestion title.
9. Confirm that no task exists yet.
10. Test an exact-time conflict with an existing task.
11. Confirm acceptance is blocked for the conflict.
12. Change or remove the conflicting suggestion.
13. Press `Accept suggestions`.
14. Confirm tasks are created only after acceptance.
15. Confirm the tasks appear in Planner and Tasks.

## Step 8: Keep Costs Near Zero

Use these controls in the backend:

- Use a small Flash-Lite model.
- Limit request text length.
- Limit image size and dimensions.
- Limit response suggestions to 20.
- Add a per-IP or per-user cooldown.
- Reject repeated requests within a short window.
- Set a maximum server timeout.
- Do not enable search grounding or other paid tools.
- Return an error when quota is exhausted.
- Configure provider billing alerts before paid use.
- Never silently switch to a paid model.

The current client already limits text length to 4,000 characters, uses a 15-second timeout, and validates the response.

## Step 9: Disable Let's Focus Planner

To disable the feature, remove or comment out the local variable:

```text
EXPO_PUBLIC_SMART_PLANNER_URL=
```

The local Planner, manual scheduling, recurrence, reminders, Focus, and Analytics continue to work.

## Image Privacy

A selected timetable image is sent to the configured backend. Do not upload images containing information you do not want processed externally.

The app does not send the image unless the user selects one. The backend should avoid logging request bodies, base64 image data, or personal schedule contents.

## What Is Not Included Automatically

This repository does not include:

- A Gemini API key
- A Gemini SDK
- A backend deployment
- User authentication for the backend
- Cloud task synchronization
- Guaranteed free unlimited AI usage

Those pieces require your own provider and hosting accounts. The app is intentionally safe and disabled until you configure them.
