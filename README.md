# Fieldnote — works without signal

A two-screen, offline-first visit log for field agents. Built with React Native and Expo. Each visit is written to device storage before the app reports success. The sync destination is a durable local fake server.

## Run

Requires Node.js 22 LTS or newer and npm. From a fresh clone:

```sh
npm ci && npm start
```

Press `w` to open the web preview, `a` for a running Android emulator, or `i` for an iOS simulator on macOS. On a phone, use an Expo Go build compatible with Expo SDK 54. The web preview is also available via `npm run web` after installing dependencies.

## Try the offline flow

1. Turn on **Simulate offline** on the visits screen.
2. Tap **Log a visit**, enter a shop name, choose an outcome, and optionally add a note. Save the visit.
3. Verify that it appears under today's visits with a **Pending** badge.
4. Close and reopen the app (or refresh the web preview). The simulation setting and pending visit are both retained.
5. Restore connectivity and disable the simulation switch. The visit should sync automatically, changing to **Synced**. If a send fails, the queue retries automatically after backoff. The Retry button can initiate another attempt.

No account, API key, or external server is required.

## Tests

```sh
npm test
```

The tests cover durable offline storage across a store restart, retry backoff, idempotent replay after a lost acknowledgement, overlapping sync requests, and filtering visits using the local calendar day.

## Verification

- All three automated tests passed.
- A mobile-sized Chrome smoke test passed: required-field validation, save during simulated and browser network outages, refresh, reconnect, verify Synced, and refresh again to verify two persisted visits.
- Android API 35 emulator (Expo Go SDK 54): saved visits with simulated offline mode, force-stopped the app process, reopened it, verified the pending and previously synced visits survived, and restored connectivity to sync both visits.
- Expo production exports succeeded for web and Android. Standalone APK installation and iOS device testing were outside the verification performed.

## How it works

- `App.js` contains both screens, connectivity detection, and the foreground sync scheduler.
- `src/visits.js` contains the storage and sync logic independently of React Native.
- AsyncStorage holds all visits, including their stable IDs, sync timestamps, retry attempts and next attempt times. This lets the queue resume after restarts and sync older pending visits even though the list displays only today's visits.
- Writes are serialized so an acknowledgement cannot overwrite a visit being saved. A single sync worker processes outstanding visits. Successful acknowledgements are persisted before the Synced badge appears.
- The fake server accepts a visit ID exactly once and stores the receipt under a separate AsyncStorage key. Replaying after an interrupted acknowledgement is safe.
- Connectivity changes trigger sync immediately. The foreground scheduler checks every three seconds, respecting exponential backoff from two seconds up to one minute. Sync resumes when the app launches or comes back to the foreground.

## What I would change next

I would replace the local stub with a real authenticated API that supports idempotency keys, and use a transactional SQLite outbox for larger data sets. I'd also add native background sync and instrument retry failures so agents can recover even if the app is closed for extended periods. Formatting and local date handling are intentionally simple. The optional shop photo and screen recording are left out to focus on the core workflow and tests.
